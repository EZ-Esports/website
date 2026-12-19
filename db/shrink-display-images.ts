/**
 * One-time shrink of existing school logos, leadership avatars and sponsor logos
 * to the display sizes /api/upload now enforces (DISPLAY_MAX_EDGE).
 *
 * Each object is shrunk IN PLACE: same Storage key, same format, same
 * cache header, so every URL stored in the database stays valid. THIS SCRIPT
 * NEVER MODIFIES THE DATABASE (it only reads schools, people and sponsors).
 *
 * DRY RUN BY DEFAULT. Without `--apply` it reads rows, downloads each original
 * to measure it, and prints a before/after table with totals. It writes nothing
 * to Storage or the database.
 *
 * `--apply` is refused unless ALL of these hold:
 *  - `--backup-dir=<dir>` is given and writable (use db/backups/<name>, which is
 *    gitignored);
 *  - the exact DB host is in SEED_ALLOW_REMOTE (db/seed-target.ts) and the exact
 *    Storage host is in DISPLAY_IMAGE_SHRINK_ALLOW;
 *  - `--bucket=admin-uploads` is typed out.
 * Those gates run before anything is created on disk. Per file, with --apply
 * (see applyShrink): the downloaded original must match the size Storage records
 * for the object; it is written to `<key>.partial`, renamed into place and read
 * back for full byte equality; only then are the shrunk bytes uploaded to the same
 * key (upsert, 1-year Cache-Control); then Storage's recorded size, a download that
 * bypasses the CDN, and a decode must all match what was sent. A failed backup or
 * size check skips that file. An existing backup with different bytes blocks the
 * overwrite. The first post-upload verification failure ABORTS the whole run
 * (exit code 1) and names the key and its backup. Re-running is safe: objects
 * already within the cap, or that would not get smaller, are skipped.
 *
 * The content type uploaded is that of the DECODED image, which is what the
 * upload route now stores too: bytes, key extension and content type always agree
 * even if an old object was labelled with the wrong type.
 *
 * Verification deliberately does not fetch the public URL: objects carry a 1-year
 * Cache-Control, so the public URL (and browsers) can legitimately serve the old
 * bytes for a while after an overwrite. Nothing here purges them.
 *
 * Only https objects in this project's admin-uploads bucket are touched; GIFs,
 * external URLs, other buckets and rows without a URL are skipped and reported.
 *
 * Run (PowerShell), from the repo root:
 *   $env:SEED_ALLOW_REMOTE = "<db host>"; $env:DISPLAY_IMAGE_SHRINK_ALLOW = "<project>.supabase.co"
 *   npm run db:shrink:display-images -- --bucket=admin-uploads                                       # dry run
 *   npm run db:shrink:display-images -- --bucket=admin-uploads --apply --backup-dir=db/backups/display-images-<date>
 *
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { isNull } from 'drizzle-orm';
import sharp from 'sharp';
import * as schema from '../app/lib/db/schema';
import { BUCKET, STORAGE_CACHE_CONTROL } from '../app/lib/storage-constants';
import { downscaleForDisplay, MAX_INPUT_PIXELS } from '../app/lib/image-thumbnail';
import { assertSeedTargetAllowed } from './seed-target';
import {
  ApplyError,
  applyShrink,
  assertBackupDirWritable,
  assertShrinkTargetAllowed,
  type ApplyDeps,
  formatItemRow,
  formatTotals,
  parseShrinkArgs,
  planShrink,
  summarizeShrink,
  type MeasuredItem,
  type ShrinkRow,
} from './display-image-shrink';

const TAG = '[shrink-display]';

async function main() {
  const args = parseShrinkArgs(process.argv.slice(2), BUCKET);
  assertSeedTargetAllowed();
  assertShrinkTargetAllowed(process.env.NEXT_PUBLIC_SUPABASE_URL);
  // After the env gates so a refused run creates nothing on disk.
  const backupRoot = args.apply ? assertBackupDirWritable(args.backupDir!) : null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabase = createClient(supabaseUrl!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
  const db = drizzle(sql, { schema });

  try {
    // Read-only. Soft-deleted rows are not displayed, so shrinking them saves nothing.
    const [schools, people, sponsors] = await Promise.all([
      db
        .select({ id: schema.schools.id, name: schema.schools.name, url: schema.schools.logoUrl })
        .from(schema.schools)
        .where(isNull(schema.schools.deletedAt)),
      db
        .select({ id: schema.people.id, name: schema.people.fullName, url: schema.people.avatarUrl })
        .from(schema.people)
        .where(isNull(schema.people.deletedAt)),
      db
        .select({ id: schema.sponsors.id, name: schema.sponsors.name, url: schema.sponsors.logoUrl })
        .from(schema.sponsors)
        .where(isNull(schema.sponsors.deletedAt)),
    ]);
    const rows: ShrinkRow[] = [
      ...schools.map((r) => ({ entity: 'school' as const, ...r })),
      ...people.map((r) => ({ entity: 'person' as const, ...r })),
      ...sponsors.map((r) => ({ entity: 'sponsor' as const, ...r })),
    ];

    const plan = planShrink(rows, supabaseUrl, args.bucket);
    const todo = args.limit ? plan.candidates.slice(0, args.limit) : plan.candidates;
    console.log(
      `${TAG} ${args.apply ? 'APPLY' : 'DRY RUN'}: ${rows.length} rows (${schools.length} schools, ${people.length} people, ${sponsors.length} sponsors), ` +
        `${todo.length} objects to measure, ${plan.skipped.length} rows skipped.`,
    );
    for (const s of plan.skipped) console.log(`  skip ${s.row.entity} "${s.row.name}" (${s.reason})`);

    async function download(key: string, fresh = false): Promise<Buffer> {
      // A random nonce makes the read bypass any cached copy of the object.
      const { data: blob, error } = await supabase.storage
        .from(args.bucket)
        .download(key, fresh ? { cacheNonce: `${Date.now()}-${Math.random().toString(36).slice(2)}` } : undefined);
      if (error || !blob) throw new Error(`download failed: ${error?.message ?? 'no data'}`);
      return Buffer.from(await blob.arrayBuffer());
    }

    const deps: ApplyDeps = {
      async statSize(key) {
        const { data, error } = await supabase.storage.from(args.bucket).info(key);
        if (error || !data || typeof data.size !== 'number') throw new Error(error?.message ?? 'no size in object info');
        return data.size;
      },
      downloadFresh: (key) => download(key, true),
      async upload(key, bytes, opts) {
        const { error } = await supabase.storage.from(args.bucket).upload(key, bytes, { ...opts, upsert: true });
        if (error) throw new Error(error.message);
      },
      async decodes(bytes) {
        try {
          const m = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
          return Boolean(m.width && m.height);
        } catch {
          return false;
        }
      },
      fs: {
        exists: existsSync,
        readFile: readFileSync,
        writeFile: (path, bytes) => writeFileSync(path, bytes),
        rename: renameSync,
        mkdir: (dir) => void mkdirSync(dir, { recursive: true }),
      },
      log: (m) => console.log(m),
    };

    const items: MeasuredItem[] = [];
    let applied = 0;
    let failed = 0;
    let aborted: string | null = null;

    for (const c of todo) {
      let item: MeasuredItem = { candidate: c, before: null, after: null, action: 'unreadable' };
      try {
        const original = await download(c.key);
        const out = await downscaleForDisplay(original, { maxEdge: c.maxEdge });
        const meta = await sharp(original, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
        const swapped = (meta.orientation ?? 1) >= 5;
        const before = {
          bytes: original.length,
          width: swapped ? (meta.height ?? 0) : (meta.width ?? 0),
          height: swapped ? (meta.width ?? 0) : (meta.height ?? 0),
        };
        if (!out.changed) {
          item = { candidate: c, before, after: null, action: out.unchangedReason ?? 'not-smaller' };
        } else {
          item = { candidate: c, before, after: { bytes: out.buffer.length, width: out.width, height: out.height }, action: 'shrink' };
          if (args.apply) {
            await applyShrink(deps, backupRoot!, c.key, original, out.buffer, out.mime, STORAGE_CACHE_CONTROL);
            applied += 1;
          }
        }
      } catch (err) {
        failed += 1;
        item = { ...item, action: 'failed' };
        console.error(`  FAILED ${c.entity} "${c.name}" ${c.key}: ${err instanceof Error ? err.message : String(err)}`);
        if (err instanceof ApplyError && err.stage === 'verify') {
          // The object may or may not hold the new bytes; stop touching anything else.
          aborted = `${c.key} (original saved under ${backupRoot})`;
        }
      }
      items.push(item);
      console.log(`  ${formatItemRow(item)}`);
      if (aborted) break;
    }

    const totals = summarizeShrink(items);
    console.log(`${TAG} Totals:`);
    for (const line of formatTotals(totals)) console.log(`  ${line}`);
    if (aborted) {
      console.error(`${TAG} ABORTED after a post-upload verification failure on ${aborted}. Check that object before re-running; later files were not touched.`);
    }
    if (args.apply) {
      console.log(`${TAG} Finished: ${applied} shrunk, ${failed} failed. Backups of the originals: ${backupRoot}`);
      console.log(`${TAG} Database untouched. Browsers/CDN may serve the old bytes briefly. Keep the backup dir until the owner is satisfied.`);
    } else {
      console.log(`${TAG} Dry run: nothing written. Re-run with --apply --backup-dir=<dir> (owner's go-ahead required) to write.`);
    }
    if (failed > 0 || aborted) process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(`${TAG} Fatal:`, err instanceof Error ? err.message : err);
  process.exit(1);
});
