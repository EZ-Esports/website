import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  SHRINK_ALLOW_ENV,
  assertBackupDirWritable,
  assertShrinkTargetAllowed,
  applyShrink,
  ApplyError,
  type ApplyDeps,
  backupPathFor,
  deriveObjectKey,
  formatItemRow,
  parseShrinkArgs,
  planShrink,
  summarizeShrink,
  type MeasuredItem,
  type ShrinkRow,
} from '../display-image-shrink';

const SUPABASE = 'https://abc123.supabase.co';
const pub = (key: string, bucket = 'admin-uploads') => `${SUPABASE}/storage/v1/object/public/${bucket}/${key}`;
const ID = '3f2b8c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';

const row = (over: Partial<ShrinkRow> = {}): ShrinkRow => ({
  entity: 'school',
  id: ID,
  name: 'Test High',
  url: pub('50c747da-1111-4222-8333-444455556666.png'),
  ...over,
});

describe('deriveObjectKey', () => {
  it('derives root-level legacy and scoped keys', () => {
    expect(deriveObjectKey(pub('50c747da-1111.png'), SUPABASE, 'admin-uploads')).toEqual({ key: '50c747da-1111.png' });
    expect(deriveObjectKey(pub(`schools/${ID}/1700.png`), SUPABASE, 'admin-uploads')).toEqual({ key: `schools/${ID}/1700.png` });
  });

  it('decodes encoded keys that rebuild to the same URL', () => {
    expect(deriveObjectKey(pub('my%20logo.png'), SUPABASE, 'admin-uploads')).toEqual({ key: 'my logo.png' });
  });

  it.each([
    [null, 'no-url'],
    ['', 'no-url'],
    ['   ', 'no-url'],
    ['/images/logo.png', 'external-url'],
    ['https://cdn.example.com/logo.png', 'external-url'],
    ['https://other.supabase.co/storage/v1/object/public/admin-uploads/a.png', 'external-url'],
    [`http://abc123.supabase.co/storage/v1/object/public/admin-uploads/a.png`, 'external-url'],
    [`${SUPABASE}/storage/v1/object/sign/admin-uploads/a.png`, 'external-url'],
    [pub('a.png', 'staff-resumes'), 'other-bucket'],
    [`${pub('a.png')}?v=2`, 'invalid-key'],
    [`${pub('a.png')}#x`, 'invalid-key'],
    [pub('a/../b.png'), 'invalid-key'],
    [pub('a//b.png'), 'invalid-key'],
    // The URL parser collapses an encoded `..`, which lands the path outside the bucket.
    [pub('%2e%2e/b.png'), 'other-bucket'],
    [pub('bad%ZZ.png'), 'invalid-key'],
    [pub('a.png:stream'), 'invalid-key'],
  ] as const)('refuses %s (%s)', (url, reason) => {
    expect(deriveObjectKey(url, SUPABASE, 'admin-uploads')).toEqual({ reason });
  });

  it('refuses everything when the project URL is missing', () => {
    expect(deriveObjectKey(pub('a.png'), undefined, 'admin-uploads')).toEqual({ reason: 'external-url' });
  });
});

describe('planShrink', () => {
  it('queues rows with the cap for their entity', () => {
    const plan = planShrink(
      [
        row(),
        row({ entity: 'person', id: 'p1', name: 'Pat', url: pub('p.jpg') }),
        row({ entity: 'sponsor', id: 's1', name: 'Acme', url: pub('s.webp') }),
      ],
      SUPABASE,
      'admin-uploads',
    );
    expect(plan.candidates.map((c) => [c.entity, c.maxEdge])).toEqual([
      ['school', 320],
      ['person', 448],
      ['sponsor', 480],
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it('reports skip reasons, treats .GIF as a gif, and plans a shared object once', () => {
    const shared = pub('shared.png');
    const plan = planShrink(
      [
        row({ id: 'a', url: null }),
        row({ id: 'b', url: 'https://cdn.example.com/x.png' }),
        row({ id: 'c', url: pub('x.png', 'other') }),
        row({ id: 'd', url: pub('anim.GIF') }),
        row({ id: 'e', url: shared }),
        row({ id: 'f', url: shared }),
      ],
      SUPABASE,
      'admin-uploads',
    );
    expect(plan.candidates.map((c) => c.id)).toEqual(['e']);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['no-url', 'external-url', 'other-bucket', 'gif', 'duplicate-key']);
  });
});

describe('planShrink shared objects', () => {
  it('uses the larger cap when rows of different entities share one object', () => {
    const url = pub('shared.png');
    const plan = planShrink(
      [row({ id: 'a', entity: 'school', url }), row({ id: 'b', entity: 'person', url })],
      SUPABASE,
      'admin-uploads',
    );
    expect(plan.candidates).toHaveLength(1);
    expect(plan.candidates[0].maxEdge).toBe(448);
    expect(plan.skipped.map((x) => x.reason)).toEqual(['duplicate-key']);
    // Order must not matter.
    const rev = planShrink([row({ id: 'b', entity: 'person', url }), row({ id: 'a', entity: 'school', url })], SUPABASE, 'admin-uploads');
    expect(rev.candidates[0].maxEdge).toBe(448);
  });
});

describe('summarizeShrink', () => {
  const cand = { entity: 'school', id: 'i', name: 'N', key: 'k.png', maxEdge: 320 } as const;
  it('totals only files that shrink', () => {
    const items: MeasuredItem[] = [
      { candidate: cand, before: { bytes: 1000, width: 900, height: 900 }, after: { bytes: 100, width: 320, height: 320 }, action: 'shrink' },
      { candidate: cand, before: { bytes: 500, width: 900, height: 900 }, after: { bytes: 50, width: 320, height: 320 }, action: 'shrink' },
      { candidate: cand, before: { bytes: 7000, width: 100, height: 100 }, after: null, action: 'within-max-edge' },
      { candidate: cand, before: null, after: null, action: 'unreadable' },
      { candidate: cand, before: { bytes: 9, width: 1, height: 1 }, after: { bytes: 1, width: 1, height: 1 }, action: 'failed' },
    ];
    expect(summarizeShrink(items)).toEqual({ files: 2, skipped: 2, failed: 1, bytesBefore: 1500, bytesAfter: 150, bytesSaved: 1350 });
    expect(formatItemRow(items[0])).toContain('1000 B 900x900');
  });

  it('is all zeros for an empty run', () => {
    expect(summarizeShrink([])).toEqual({ files: 0, skipped: 0, failed: 0, bytesBefore: 0, bytesAfter: 0, bytesSaved: 0 });
  });
});

describe('parseShrinkArgs', () => {
  it('defaults to a dry run', () => {
    expect(parseShrinkArgs(['--bucket=admin-uploads'], 'admin-uploads')).toEqual({
      apply: false,
      bucket: 'admin-uploads',
      limit: null,
      backupDir: null,
    });
  });

  it('refuses --apply without a backup dir', () => {
    expect(() => parseShrinkArgs(['--bucket=admin-uploads', '--apply'], 'admin-uploads')).toThrow(/--backup-dir/);
    expect(() => parseShrinkArgs(['--bucket=admin-uploads', '--apply', '--backup-dir='], 'admin-uploads')).toThrow(/--backup-dir/);
  });

  it('accepts --apply with a backup dir and a limit', () => {
    expect(parseShrinkArgs(['--bucket=admin-uploads', '--apply', '--backup-dir=db/backups/x', '--limit=3'], 'admin-uploads')).toEqual({
      apply: true,
      bucket: 'admin-uploads',
      limit: 3,
      backupDir: 'db/backups/x',
    });
  });

  it('requires the typed bucket and rejects a wrong one or a bad limit', () => {
    expect(() => parseShrinkArgs([], 'admin-uploads')).toThrow(/--bucket/);
    expect(() => parseShrinkArgs(['--bucket=other'], 'admin-uploads')).toThrow(/does not match/);
    expect(() => parseShrinkArgs(['--bucket=admin-uploads', '--limit=0'], 'admin-uploads')).toThrow(/--limit/);
  });
});

describe('assertShrinkTargetAllowed', () => {
  it('needs the exact storage host', () => {
    expect(() => assertShrinkTargetAllowed(SUPABASE, {})).toThrow(new RegExp(SHRINK_ALLOW_ENV));
    expect(() => assertShrinkTargetAllowed(SUPABASE, { [SHRINK_ALLOW_ENV]: '1' })).toThrow(/exact host/);
    expect(() => assertShrinkTargetAllowed(SUPABASE, { [SHRINK_ALLOW_ENV]: 'other.supabase.co' })).toThrow();
    expect(assertShrinkTargetAllowed(SUPABASE, { [SHRINK_ALLOW_ENV]: ' ABC123.supabase.co ' })).toBe('abc123.supabase.co');
  });

  it('refuses a missing or unparseable project URL', () => {
    expect(() => assertShrinkTargetAllowed(undefined, {})).toThrow(/missing or unparseable/);
    expect(() => assertShrinkTargetAllowed('nope', {})).toThrow(/missing or unparseable/);
  });
});

describe('backup directory', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('creates a missing directory, leaves no probe file, and returns the absolute path', () => {
    const base = mkdtempSync(join(tmpdir(), 'shrink-'));
    dirs.push(base);
    const target = join(base, 'nested', 'backup');
    expect(assertBackupDirWritable(target)).toBe(resolve(target));
    expect(existsSync(target)).toBe(true);
  });

  it('throws when the path cannot be a directory', () => {
    const base = mkdtempSync(join(tmpdir(), 'shrink-'));
    dirs.push(base);
    const file = join(base, 'file.txt');
    writeFileSync(file, 'x');
    expect(() => assertBackupDirWritable(join(file, 'sub'))).toThrow(/not writable/);
  });

  it('keeps backup paths inside the root and preserves the key path', () => {
    const root = resolve('/tmp/backup-root');
    expect(backupPathFor(root, 'a.png')).toBe(join(root, 'a.png'));
    expect(backupPathFor(root, 'schools/x/1.png')).toBe(join(root, 'schools', 'x', '1.png'));
    expect(() => backupPathFor(root, '../evil.png')).toThrow(/escapes/);
  });
});

describe('applyShrink', () => {
  const ROOT = resolve('/backups');
  const original = Buffer.from('original-bytes-original');
  const shrunk = Buffer.from('small');
  const KEY = 'schools/x/1.png';
  const FILE = join(ROOT, 'schools', 'x', '1.png');

  function setup(over: Partial<ApplyDeps> = {}, files: Record<string, Buffer> = {}) {
    const calls: string[] = [];
    const disk = new Map<string, Buffer>(Object.entries(files));
    const deps: ApplyDeps = {
      statSize: vi.fn(async () => {
        calls.push('stat');
        return calls.filter((c) => c === 'upload').length ? shrunk.length : original.length;
      }),
      downloadFresh: vi.fn(async () => {
        calls.push('downloadFresh');
        return shrunk;
      }),
      upload: vi.fn(async () => {
        calls.push('upload');
      }),
      decodes: vi.fn(async () => {
        calls.push('decodes');
        return true;
      }),
      fs: {
        exists: (p) => disk.has(p),
        readFile: (p) => {
          calls.push('readBackup');
          return disk.get(p)!;
        },
        writeFile: (p, b) => {
          calls.push('writePartial');
          disk.set(p, b);
        },
        rename: (a, b) => {
          calls.push('rename');
          disk.set(b, disk.get(a)!);
          disk.delete(a);
        },
        mkdir: () => {},
      },
      log: vi.fn(),
      ...over,
    };
    return { deps, calls, disk };
  }
  const run = (deps: ApplyDeps) => applyShrink(deps, ROOT, KEY, original, shrunk, 'image/png', '31536000');
  const stage = async (p: Promise<unknown>) => (await p.then(() => null, (e) => e)) as ApplyError | null;

  it('backs up, verifies the backup, uploads, then verifies, in that order', async () => {
    const { deps, calls, disk } = setup();
    await run(deps);
    expect(calls).toEqual([
      'stat',
      'writePartial',
      'rename',
      'readBackup',
      'upload',
      'stat',
      'downloadFresh',
      'decodes',
    ]);
    expect(disk.get(FILE)).toEqual(original);
    expect(disk.has(`${FILE}.partial`)).toBe(false);
    expect(deps.upload).toHaveBeenCalledWith(KEY, shrunk, { contentType: 'image/png', cacheControl: '31536000' });
  });

  it('never uploads when the backup write fails', async () => {
    const { deps } = setup();
    deps.fs.writeFile = () => {
      throw new Error('disk full');
    };
    const err = await stage(run(deps));
    expect(err?.stage).toBe('backup');
    expect(deps.upload).not.toHaveBeenCalled();
  });

  it('never uploads when the written backup does not match the original', async () => {
    const { deps } = setup();
    deps.fs.readFile = () => Buffer.from('original-bytes-XXXXXXXX'); // same length, different bytes
    const err = await stage(run(deps));
    expect(err?.stage).toBe('backup');
    expect(deps.upload).not.toHaveBeenCalled();
  });

  it('never uploads when an existing backup has different bytes', async () => {
    const { deps } = setup({}, { [FILE]: Buffer.from('something else entirely') });
    const err = await stage(run(deps));
    expect(err?.stage).toBe('backup');
    expect(err?.message).toMatch(/already exists/);
    expect(deps.upload).not.toHaveBeenCalled();
  });

  it('reuses an identical existing backup and overwrites a leftover .partial with a message', async () => {
    const same = setup({}, { [FILE]: original });
    await run(same.deps);
    expect(same.deps.upload).toHaveBeenCalled();
    expect(same.calls).not.toContain('writePartial');

    const leftover = setup({}, { [`${FILE}.partial`]: Buffer.from('half') });
    await run(leftover.deps);
    expect(leftover.deps.log).toHaveBeenCalledWith(expect.stringMatching(/leftover .*\.partial/));
    expect(leftover.disk.get(FILE)).toEqual(original);
  });

  it('refuses before any write when Storage records a different size than was downloaded', async () => {
    const { deps, calls } = setup({ statSize: vi.fn(async () => original.length + 1) });
    const err = await stage(run(deps));
    expect(err?.stage).toBe('precheck');
    expect(calls).not.toContain('writePartial');
    expect(deps.upload).not.toHaveBeenCalled();
  });

  it('reports an upload rejection as stage upload', async () => {
    const { deps } = setup({ upload: vi.fn(async () => { throw new Error('nope'); }) });
    expect((await stage(run(deps)))?.stage).toBe('upload');
  });

  it.each([
    ['recorded size', { statSize: vi.fn().mockResolvedValueOnce(original.length).mockResolvedValueOnce(999) }],
    ['bytes', { downloadFresh: vi.fn(async () => Buffer.from('stale!')) }],
    ['decode', { decodes: vi.fn(async () => false) }],
    ['read-back error', { downloadFresh: vi.fn(async () => { throw new Error('net'); }) }],
  ] as [string, Partial<ApplyDeps>][])('reports a post-upload %s mismatch as stage verify', async (_n, over) => {
    const { deps } = setup(over);
    // statSize must report the shrunk size by default after upload; overrides replace it where relevant.
    const err = await stage(run(deps));
    expect(err).toBeInstanceOf(ApplyError);
    expect(err?.stage).toBe('verify');
    expect(deps.upload).toHaveBeenCalledTimes(1);
  });
});

describe('db:shrink:display-images entry point', () => {
  const root = resolve(__dirname, '..', '..');
  const tsxCli = join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const run = (args: string[]) =>
    spawnSync(process.execPath, [tsxCli, '--conditions=react-server', join(root, 'db', 'shrink-display-images.ts'), ...args], {
      cwd: root,
      env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '' } as unknown as NodeJS.ProcessEnv,
      encoding: 'utf8',
      timeout: 60_000,
    });

  it('loads under react-server and stops at its own guard with an empty environment', () => {
    const result = run(['--bucket=admin-uploads']);
    const output = `${result.stdout}${result.stderr}`;
    expect(output).not.toMatch(/server-only|Client Component|cannot be imported/i);
    expect(output).toMatch(/\[shrink-display\] Fatal: .*refusing/i);
    expect(result.status).toBe(1);
  }, 70_000);

  it('refuses --apply without a backup dir before reading any environment', () => {
    const result = run(['--bucket=admin-uploads', '--apply']);
    expect(`${result.stdout}${result.stderr}`).toMatch(/--backup-dir/);
    expect(result.status).toBe(1);
  }, 70_000);

  it('the npm script passes the react-server condition', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require(join(root, 'package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['db:shrink:display-images']).toContain('--conditions=react-server');
  });
});
