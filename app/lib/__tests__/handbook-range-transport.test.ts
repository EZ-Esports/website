import { describe, it, expect, vi } from 'vitest';
import { RANGE_PROBE_BYTES, createRangeTransport, probeRangeSupport } from '../handbook-range-transport';

const URL_ = 'https://x.supabase.co/storage/v1/object/public/admin-uploads/handbook/1.pdf';

function range(header: string | null): [number, number] | null {
  const m = header?.match(/^bytes=(\d+)-(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** A server that honours Range over `size` bytes of 0..255 pattern data. */
function fakeServer(size: number, overrides: Partial<{ head: () => Response; get: (r: [number, number]) => Response }> = {}) {
  const calls: { method: string; range: string | null; signal?: AbortSignal | null }[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const header = (init?.headers as Record<string, string> | undefined)?.Range ?? null;
    calls.push({ method, range: header, signal: init?.signal });
    if (method === 'HEAD') return overrides.head?.() ?? new Response(null, { status: 200, headers: { 'content-length': String(size) } });
    const r = range(header)!;
    if (overrides.get) return overrides.get(r);
    const body = new Uint8Array(r[1] - r[0] + 1).map((_, i) => (r[0] + i) % 256);
    return new Response(body, { status: 206 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls, mock: fetchImpl };
}

describe('probeRangeSupport', () => {
  it('returns the length and verified first chunk when the server honours Range', async () => {
    const server = fakeServer(200_000);
    const probe = await probeRangeSupport(URL_, { fetchImpl: server.fetchImpl });
    expect(probe?.length).toBe(200_000);
    expect(probe?.firstChunk.length).toBe(RANGE_PROBE_BYTES);
    expect(server.calls.map((c) => [c.method, c.range])).toEqual([
      ['HEAD', null],
      ['GET', 'bytes=0-65535'],
    ]);
  });

  it('asks for the whole file when it is smaller than one chunk', async () => {
    const server = fakeServer(1000);
    const probe = await probeRangeSupport(URL_, { fetchImpl: server.fetchImpl });
    expect(probe?.firstChunk.length).toBe(1000);
    expect(server.calls[1].range).toBe('bytes=0-999');
  });

  it.each([
    ['the HEAD request fails', { head: () => { throw new Error('network'); } }],
    ['the HEAD is not ok', { head: () => new Response(null, { status: 403 }) }],
    ['Content-Length is missing', { head: () => new Response(null, { status: 200 }) }],
    ['Content-Length is not an integer', { head: () => new Response(null, { status: 200, headers: { 'content-length': '12.5' } }) }],
    ['Content-Length is zero', { head: () => new Response(null, { status: 200, headers: { 'content-length': '0' } }) }],
    ['the range answer is a 200 (Range ignored)', { get: () => new Response(new Uint8Array(200_000), { status: 200 }) }],
    ['the range answer has the wrong length', { get: () => new Response(new Uint8Array(100), { status: 206 }) }],
    ['the range request throws', { get: () => { throw new Error('boom'); } }],
  ])('returns null when %s', async (_name, overrides) => {
    const server = fakeServer(200_000, overrides);
    expect(await probeRangeSupport(URL_, { fetchImpl: server.fetchImpl })).toBeNull();
  });

  it('cancels the body of a 200 answer instead of reading it', async () => {
    const server = fakeServer(200_000, { get: () => new Response(new Uint8Array(200_000), { status: 200 }) });
    await probeRangeSupport(URL_, { fetchImpl: server.fetchImpl });
    expect(server.calls[1].signal?.aborted).toBe(true);
  });
});

class FakeBase {
  onDataRange = vi.fn();
  constructor(
    public length: number,
    public initialData: Uint8Array | null,
    public progressiveDone = false,
  ) {}
}

function makeTransport(server: ReturnType<typeof fakeServer>, length: number, extra: { retryDelaysMs?: number[] } = {}) {
  const onFatal = vi.fn();
  const transport = createRangeTransport(
    { PDFDataRangeTransport: FakeBase as never },
    URL_,
    { length, firstChunk: new Uint8Array(RANGE_PROBE_BYTES) },
    { onFatal, fetchImpl: server.fetchImpl, retryDelaysMs: extra.retryDelaysMs ?? [0, 0] },
  );
  const t = transport as unknown as FakeBase & { requestDataRange(b: number, e: number): void; abort(): void; close(): void };
  /** Waits until the transport has answered `count` times (bytes delivered or fatal), however long retries take. */
  const answered = async (count: number) => {
    await vi.waitFor(() => expect(t.onDataRange.mock.calls.length + onFatal.mock.calls.length).toBeGreaterThanOrEqual(count), WAIT);
    await flush();
  };
  return { transport: t, onFatal, answered };
}

/** Well inside the test timeout; a passing test returns as soon as its condition holds. */
const WAIT = { timeout: 10_000, interval: 1 };

/** Runs after every queued microtask. It does not wait for the retry timers: use `answered` for those. */
const flush = () => new Promise((r) => setImmediate(r));

describe('createRangeTransport', () => {
  it('hands pdf.js the length and the first chunk', () => {
    const { transport } = makeTransport(fakeServer(500_000), 500_000);
    expect(transport.length).toBe(500_000);
    expect(transport.initialData?.length).toBe(RANGE_PROBE_BYTES);
    expect(transport.progressiveDone).toBe(false);
  });

  it('maps requestDataRange(begin, exclusive end) to an inclusive Range header and delivers the bytes at begin', async () => {
    const server = fakeServer(500_000);
    const { transport, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(65_536, 131_072);
    await answered(1);
    expect(server.calls.at(-1)?.range).toBe('bytes=65536-131071');
    expect(transport.onDataRange).toHaveBeenCalledTimes(1);
    const [begin, bytes] = transport.onDataRange.mock.calls[0];
    expect(begin).toBe(65_536);
    expect(bytes.length).toBe(65_536);
    expect(bytes[0]).toBe(65_536 % 256);
  });

  it('clamps a request that runs past the end of the file', async () => {
    const server = fakeServer(100_000);
    const { transport, answered } = makeTransport(server, 100_000);
    transport.requestDataRange(65_536, 131_072);
    await answered(1);
    expect(server.calls.at(-1)?.range).toBe('bytes=65536-99999');
    expect(transport.onDataRange.mock.calls[0][1].length).toBe(34_464);
  });

  it('shares one network request between identical in-flight ranges but answers both', async () => {
    const server = fakeServer(500_000);
    const { transport, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(100_000, 165_536);
    transport.requestDataRange(100_000, 165_536);
    await answered(2);
    expect(server.calls.filter((c) => c.method === 'GET')).toHaveLength(1);
    expect(transport.onDataRange).toHaveBeenCalledTimes(2);
  });

  it('retries a failed range and succeeds without raising a fatal error', async () => {
    let attempts = 0;
    const server = fakeServer(500_000, {
      get: (r) => {
        if (++attempts < 3) return new Response(null, { status: 503 });
        return new Response(new Uint8Array(r[1] - r[0] + 1), { status: 206 });
      },
    });
    const { transport, onFatal, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    await answered(1);
    expect(attempts).toBe(3);
    expect(transport.onDataRange).toHaveBeenCalledTimes(1);
    expect(onFatal).not.toHaveBeenCalled();
  });

  it('reports one fatal error after the retries are used up, and delivers nothing', async () => {
    const server = fakeServer(500_000, { get: () => new Response(null, { status: 500 }) });
    const { transport, onFatal } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    transport.requestDataRange(2000, 3000);
    await vi.waitFor(() => expect(server.calls.filter((c) => c.method === 'GET')).toHaveLength(6), WAIT); // 2 ranges x 3 attempts
    await flush();
    expect(onFatal).toHaveBeenCalledTimes(1);
    expect(onFatal.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(transport.onDataRange).not.toHaveBeenCalled();
  });

  it('treats a 200 or a short body as a failure', async () => {
    const server = fakeServer(500_000, { get: () => new Response(new Uint8Array(10), { status: 206 }) });
    const { transport, onFatal, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    await answered(1);
    expect(onFatal).toHaveBeenCalledTimes(1);
  });

  it('aborts in-flight requests on close and neither delivers nor reports fatal', async () => {
    let seenSignal: AbortSignal | null | undefined;
    const server = fakeServer(500_000, {});
    const slow = vi.fn(async (_u: unknown, init?: RequestInit) => {
      seenSignal = init?.signal;
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    });
    void server;
    const onFatal = vi.fn();
    const t = createRangeTransport(
      { PDFDataRangeTransport: FakeBase as never },
      URL_,
      { length: 500_000, firstChunk: new Uint8Array(RANGE_PROBE_BYTES) },
      { onFatal, fetchImpl: slow as unknown as typeof fetch, retryDelaysMs: [0, 0] },
    ) as unknown as FakeBase & { requestDataRange(b: number, e: number): void; abort(): void };
    t.requestDataRange(0, 1000);
    await flush();
    expect(seenSignal?.aborted).toBe(false);
    t.abort();
    await flush();
    expect(seenSignal?.aborted).toBe(true);
    expect(t.onDataRange).not.toHaveBeenCalled();
    expect(onFatal).not.toHaveBeenCalled();
  });

  it('mid-session, a 200 answer is cancelled unread, not retried, and fails the document once', async () => {
    const cancel = vi.fn();
    let gets = 0;
    const server = fakeServer(500_000, {
      get: (r) => {
        if (++gets === 1) return new Response(new Uint8Array(r[1] - r[0] + 1), { status: 206 });
        const body = new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(1024)), cancel });
        return new Response(body, { status: 200 });
      },
    });
    const { transport, onFatal, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    await answered(1);
    expect(transport.onDataRange).toHaveBeenCalledTimes(1);
    transport.requestDataRange(2000, 3000);
    await answered(2);
    expect(gets).toBe(2); // the 200 was not retried
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onFatal).toHaveBeenCalledTimes(1);
  });

  it.each([404, 416])('does not retry a %i answer', async (status) => {
    const server = fakeServer(500_000, { get: () => new Response(null, { status }) });
    const { transport, onFatal, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    await answered(1);
    expect(server.calls.filter((c) => c.method === 'GET')).toHaveLength(1);
    expect(onFatal).toHaveBeenCalledTimes(1);
  });

  it('retries a 429', async () => {
    let n = 0;
    const server = fakeServer(500_000, { get: (r) => (++n === 1 ? new Response(null, { status: 429 }) : new Response(new Uint8Array(r[1] - r[0] + 1), { status: 206 })) });
    const { transport, onFatal, answered } = makeTransport(server, 500_000);
    transport.requestDataRange(0, 1000);
    await answered(1);
    expect(n).toBe(2);
    expect(onFatal).not.toHaveBeenCalled();
  });

  it('ignores pdf.js refusing bytes for a reader that was cancelled meanwhile (no unhandled rejection)', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
      const server = fakeServer(500_000);
      const { transport, onFatal, answered } = makeTransport(server, 500_000);
      transport.onDataRange.mockImplementation(() => {
        throw new Error('no range reader found');
      });
      transport.requestDataRange(0, 1000);
      await answered(1);
      expect(transport.onDataRange).toHaveBeenCalledTimes(1);
      expect(onFatal).not.toHaveBeenCalled();
      expect(unhandled).not.toHaveBeenCalled();
      expect(debug).toHaveBeenCalled();
      debug.mockRestore();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('never sends an invalid Range header for a request at or past the end', async () => {
    const server = fakeServer(100_000);
    const { transport } = makeTransport(server, 100_000);
    transport.requestDataRange(100_000, 165_536);
    transport.requestDataRange(5, 5);
    await flush();
    expect(server.calls.filter((c) => c.method === 'GET')).toHaveLength(0);
    expect(transport.onDataRange).toHaveBeenCalledTimes(2);
    expect(transport.onDataRange.mock.calls[0][1].length).toBe(0);
  });
});
