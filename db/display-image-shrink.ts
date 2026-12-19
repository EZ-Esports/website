/**
 * Pure planning and guard logic for the one-time display-image shrink
 * (db/shrink-display-images.ts). The only I/O here is the backup-directory
 * probe; every decision about which production objects get touched is
 * unit-testable offline.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { DISPLAY_MAX_EDGE, buildPublicObjectUrl } from '../app/lib/storage-constants';
import { storageHost } from './gallery-thumbnails';

export const SHRINK_ALLOW_ENV = 'DISPLAY_IMAGE_SHRINK_ALLOW';

export type ShrinkEntity = 'school' | 'person' | 'sponsor';

/** Which per-section cap each entity's image is held to (the same one /api/upload applies). */
export const ENTITY_MAX_EDGE: Record<ShrinkEntity, number> = {
  school: DISPLAY_MAX_EDGE.schools,
  person: DISPLAY_MAX_EDGE.leadership,
  sponsor: DISPLAY_MAX_EDGE.sponsors,
};

export interface ShrinkRow {
  entity: ShrinkEntity;
  id: string;
  name: string;
  /** schools.logo_url, people.avatar_url or sponsors.logo_url */
  url: string | null;
}

export type PlanSkipReason = 'no-url' | 'external-url' | 'other-bucket' | 'invalid-key' | 'gif' | 'duplicate-key';

/** Skip reasons that can only be found after downloading and measuring the object. */
export type MeasuredSkipReason = 'within-max-edge' | 'not-smaller' | 'animated' | 'unreadable';

export interface ShrinkCandidate {
  entity: ShrinkEntity;
  id: string;
  name: string;
  key: string;
  maxEdge: number;
}

export interface ShrinkPlan {
  candidates: ShrinkCandidate[];
  skipped: { row: ShrinkRow; reason: PlanSkipReason }[];
}

/**
 * Object key for a public URL, or the reason there is none. Only an https object
 * in this project's own bucket qualifies, and the key must rebuild to exactly the
 * stored URL: that proves the URL names this object and nothing else (no query,
 * fragment, traversal or odd encoding), so the same key can safely be overwritten.
 */
export function deriveObjectKey(
  url: string | null | undefined,
  supabaseUrl: string | undefined,
  bucket: string,
): { key: string } | { reason: Exclude<PlanSkipReason, 'gif' | 'duplicate-key'> } {
  const raw = url?.trim();
  if (!raw) return { reason: 'no-url' };

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { reason: 'external-url' };
  }
  const host = storageHost(supabaseUrl);
  if (parsed.protocol !== 'https:' || !host || parsed.hostname.toLowerCase() !== host) {
    return { reason: 'external-url' };
  }

  const objectPrefix = '/storage/v1/object/public/';
  if (!parsed.pathname.startsWith(objectPrefix)) return { reason: 'external-url' };
  if (!parsed.pathname.startsWith(`${objectPrefix}${bucket}/`)) return { reason: 'other-bucket' };

  let key: string;
  try {
    key = decodeURIComponent(parsed.pathname.slice(`${objectPrefix}${bucket}/`.length));
  } catch {
    return { reason: 'invalid-key' };
  }
  const segments = key.split('/');
  const safe =
    key !== '' &&
    !key.includes('\\') &&
    !key.includes('\0') &&
    // `:` would address an NTFS alternate data stream when the key becomes a backup path on Windows.
    !key.includes(':') &&
    segments.every((s) => s !== '' && s !== '.' && s !== '..');
  if (!safe || buildPublicObjectUrl(supabaseUrl, bucket, key) !== raw) return { reason: 'invalid-key' };
  return { key };
}

/**
 * Which rows could be shrunk and which object each one points at. Rows that cannot
 * be (no URL, another host or bucket, an odd URL, a GIF by extension) are reported
 * with the reason. Two rows pointing at one object plan it once. Whether an
 * object is actually worth shrinking is only known after downloading it.
 */
export function planShrink(rows: readonly ShrinkRow[], supabaseUrl: string | undefined, bucket: string): ShrinkPlan {
  const plan: ShrinkPlan = { candidates: [], skipped: [] };
  const seen = new Set<string>();
  for (const row of rows) {
    const derived = deriveObjectKey(row.url, supabaseUrl, bucket);
    if ('reason' in derived) {
      plan.skipped.push({ row, reason: derived.reason });
    } else if (/\.gif$/i.test(derived.key)) {
      plan.skipped.push({ row, reason: 'gif' });
    } else if (seen.has(derived.key)) {
      // One object, one resize: keep the larger cap so no row's display size is under-served.
      const first = plan.candidates.find((c) => c.key === derived.key)!;
      first.maxEdge = Math.max(first.maxEdge, ENTITY_MAX_EDGE[row.entity]);
      plan.skipped.push({ row, reason: 'duplicate-key' });
    } else {
      seen.add(derived.key);
      plan.candidates.push({ entity: row.entity, id: row.id, name: row.name, key: derived.key, maxEdge: ENTITY_MAX_EDGE[row.entity] });
    }
  }
  return plan;
}

export interface MeasuredItem {
  candidate: ShrinkCandidate;
  before: { bytes: number; width: number; height: number } | null;
  after: { bytes: number; width: number; height: number } | null;
  /** 'shrink' when the object would (or did) get smaller; otherwise why it is left alone. */
  action: 'shrink' | 'failed' | MeasuredSkipReason;
}

export interface ShrinkTotals {
  files: number;
  skipped: number;
  failed: number;
  bytesBefore: number;
  bytesAfter: number;
  bytesSaved: number;
}

/** Totals over the files that would shrink (or were shrunk). Skipped objects count only in `skipped`. */
export function summarizeShrink(items: readonly MeasuredItem[]): ShrinkTotals {
  const shrunk = items.filter((i) => i.action === 'shrink' && i.before && i.after);
  const bytesBefore = shrunk.reduce((n, i) => n + i.before!.bytes, 0);
  const bytesAfter = shrunk.reduce((n, i) => n + i.after!.bytes, 0);
  return {
    files: shrunk.length,
    skipped: items.filter((i) => i.action !== 'shrink' && i.action !== 'failed').length,
    failed: items.filter((i) => i.action === 'failed').length,
    bytesBefore,
    bytesAfter,
    bytesSaved: bytesBefore - bytesAfter,
  };
}

const dims = (d: { width: number; height: number } | null) => (d ? `${d.width}x${d.height}` : '-');

/** One row of the dry-run table. */
export function formatItemRow(i: MeasuredItem): string {
  const b = i.before;
  const a = i.after;
  return [
    i.candidate.entity.padEnd(7),
    i.candidate.name.slice(0, 28).padEnd(28),
    i.candidate.key.slice(0, 52).padEnd(52),
    `${b ? b.bytes : '-'} B ${dims(b)}`.padEnd(22),
    `${a ? a.bytes : '-'} B ${dims(a)}`.padEnd(22),
    i.action,
  ].join('  ');
}

export function formatTotals(t: ShrinkTotals): string[] {
  const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
  return [
    `files to shrink: ${t.files} (left alone: ${t.skipped}, failed: ${t.failed})`,
    `bytes before:    ${t.bytesBefore} (${kb(t.bytesBefore)})`,
    `bytes after:     ${t.bytesAfter} (${kb(t.bytesAfter)})`,
    `bytes saved:     ${t.bytesSaved} (${kb(t.bytesSaved)})`,
  ];
}

/**
 * Accident brake, not permission: same shape as the gallery backfill's check
 * (db/gallery-thumbnails.ts). The script overwrites live Storage objects, so it
 * refuses unless the exact storage host is named in DISPLAY_IMAGE_SHRINK_ALLOW;
 * a blanket value such as `1` is rejected. Passing this does not mean the run
 * has been approved; the owner must say so before `--apply`.
 */
export function assertShrinkTargetAllowed(
  supabaseUrl: string | undefined,
  env: Record<string, string | undefined> = process.env,
): string {
  const host = storageHost(supabaseUrl);
  if (!host) throw new Error('NEXT_PUBLIC_SUPABASE_URL is missing or unparseable; refusing to run.');
  const allowed = env[SHRINK_ALLOW_ENV]?.trim().toLowerCase();
  if (allowed !== host) {
    throw new Error(
      `Storage host is ${host}. Set ${SHRINK_ALLOW_ENV}=${host} to run against it ` +
        `(currently ${allowed ? JSON.stringify(allowed) : 'unset'}). The value must be the exact host.`,
    );
  }
  return host;
}

export interface ShrinkArgs {
  apply: boolean;
  bucket: string;
  limit: number | null;
  backupDir: string | null;
}

/**
 * Parses `--apply`, `--bucket=<name>`, `--backup-dir=<path>`, `--limit=<n>`.
 * Dry run unless `--apply`; `--apply` without a backup directory is an error so
 * nothing can be overwritten without a place to put the original first.
 */
export function parseShrinkArgs(argv: readonly string[], expectedBucket: string): ShrinkArgs {
  const value = (name: string) => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : null;
  };

  const bucket = value('bucket');
  if (!bucket) throw new Error(`--bucket=<name> is required (expected ${expectedBucket}).`);
  if (bucket !== expectedBucket) throw new Error(`--bucket=${bucket} does not match the bucket ${expectedBucket}.`);

  const rawLimit = value('limit');
  let limit: number | null = null;
  if (rawLimit !== null) {
    limit = Number(rawLimit);
    if (!Number.isInteger(limit) || limit <= 0) throw new Error('--limit must be a positive integer.');
  }

  const apply = argv.includes('--apply');
  const backupDir = value('backup-dir')?.trim() || null;
  if (apply && !backupDir) {
    throw new Error('--apply requires --backup-dir=<dir>: originals are saved there before any object is overwritten.');
  }
  return { apply, bucket, limit, backupDir };
}

/** Creates the backup directory if needed and proves it is writable. Throws if not. */
export function assertBackupDirWritable(dir: string): string {
  const root = resolve(dir);
  try {
    mkdirSync(root, { recursive: true });
    const probe = join(root, `.write-probe-${process.pid}`);
    writeFileSync(probe, 'ok');
    rmSync(probe);
  } catch (err) {
    throw new Error(`Backup directory ${root} is not writable: ${err instanceof Error ? err.message : String(err)}`);
  }
  return root;
}

/**
 * Local path for a key's backup, preserving the key's path under the backup root.
 * Re-checks containment after resolving so a key can never write outside it.
 */
export function backupPathFor(backupRoot: string, key: string): string {
  const root = resolve(backupRoot);
  const file = resolve(join(root, ...key.split('/')));
  if (!file.startsWith(root + sep)) throw new Error(`Backup path for key ${JSON.stringify(key)} escapes ${root}`);
  return file;
}

export type ApplyStage = 'precheck' | 'backup' | 'upload' | 'verify';

/**
 * A failed overwrite step. `precheck` and `backup` failures happen before the
 * object is touched, `upload` means the write was rejected, and `verify` means the
 * write may have happened but could not be confirmed: the caller must stop the
 * whole run on that one.
 */
export class ApplyError extends Error {
  constructor(
    readonly stage: ApplyStage,
    message: string,
  ) {
    super(message);
    this.name = 'ApplyError';
  }
}

/** Everything applyShrink does to the outside world, injected so the order and guards are testable. */
export interface ApplyDeps {
  /** Size in bytes Storage records for the object (authenticated metadata, never the public CDN). */
  statSize(key: string): Promise<number>;
  /** Bytes straight from the authenticated endpoint with any CDN copy bypassed. */
  downloadFresh(key: string): Promise<Buffer>;
  /** Upserts the object; throws on failure. */
  upload(key: string, bytes: Buffer, opts: { contentType: string; cacheControl: string }): Promise<void>;
  /** True when the bytes decode as an image. */
  decodes(bytes: Buffer): Promise<boolean>;
  fs: {
    exists(path: string): boolean;
    readFile(path: string): Buffer;
    writeFile(path: string, bytes: Buffer): void;
    rename(from: string, to: string): void;
    mkdir(dir: string): void;
  };
  log(message: string): void;
}

/**
 * Backup, then overwrite, then verify, one object. The order is the safety property:
 *  1. the downloaded original must be the size Storage records (else it is not the object);
 *  2. the original is written to `<file>.partial`, renamed into place (so a final-named
 *     backup is always complete) and read back for full byte equality;
 *  3. only then is the shrunk object uploaded to the same key;
 *  4. Storage's recorded size, a cache-bypassing download and a decode must all agree
 *     with what was sent. The public URL is deliberately not used: it has a 1-year
 *     Cache-Control and may legitimately serve the old bytes for a while.
 * An existing backup of that key with different bytes blocks the overwrite.
 */
export async function applyShrink(
  deps: ApplyDeps,
  backupRoot: string,
  key: string,
  original: Buffer,
  shrunk: Buffer,
  mime: string,
  cacheControl: string,
): Promise<{ backupFile: string }> {
  const fail = (stage: ApplyStage, message: string): never => {
    throw new ApplyError(stage, message);
  };

  let recorded: number;
  try {
    recorded = await deps.statSize(key);
  } catch (err) {
    return fail('precheck', `could not read object size: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (recorded !== original.length) {
    fail('precheck', `downloaded ${original.length} B but Storage records ${recorded} B; not touching it`);
  }

  const backupFile = backupPathFor(backupRoot, key);
  try {
    if (deps.fs.exists(backupFile)) {
      // An earlier run saved this key; it is only reusable if it is the same bytes.
      if (!deps.fs.readFile(backupFile).equals(original)) {
        fail('backup', `backup ${backupFile} already exists with different content; not overwriting the object`);
      }
    } else {
      const partial = `${backupFile}.partial`;
      if (deps.fs.exists(partial)) deps.log(`  leftover ${partial} from an interrupted run; overwriting it`);
      deps.fs.mkdir(dirname(backupFile));
      deps.fs.writeFile(partial, original);
      deps.fs.rename(partial, backupFile);
    }
    if (!deps.fs.readFile(backupFile).equals(original)) {
      fail('backup', 'backup does not match the downloaded original; object not overwritten');
    }
  } catch (err) {
    if (err instanceof ApplyError) throw err;
    return fail('backup', `backup write failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    await deps.upload(key, shrunk, { contentType: mime, cacheControl });
  } catch (err) {
    return fail('upload', `upload failed (original is backed up and unchanged in Storage): ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    const size = await deps.statSize(key);
    if (size !== shrunk.length) fail('verify', `Storage records ${size} B after upload, expected ${shrunk.length} B`);
    const stored = await deps.downloadFresh(key);
    if (!stored.equals(shrunk)) fail('verify', 'object read back after upload differs from what was sent');
    if (!(await deps.decodes(stored))) fail('verify', 'object read back after upload does not decode');
  } catch (err) {
    if (err instanceof ApplyError) throw err;
    return fail('verify', `could not verify after upload: ${err instanceof Error ? err.message : String(err)}`);
  }
  return { backupFile };
}
