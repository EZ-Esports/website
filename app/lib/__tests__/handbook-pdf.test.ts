import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const getPage = vi.fn();
const getOutline = vi.fn();
const destroy = vi.fn();
const getDocument = vi.fn();

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  PDFDataRangeTransport: class {
    constructor(
      public length: number,
      public initialData: Uint8Array | null,
    ) {}
    onDataRange() {}
    abort() {}
  },
  getDocument: (...args: unknown[]) => getDocument(...args),
}));

const URL_ = 'https://x.supabase.co/handbook.pdf';
const FILE_SIZE = 300_000;

function fakePage(n: number, size: [number, number] = [612, 792]) {
  return {
    getViewport: () => ({ width: size[0], height: size[1], convertToViewportPoint: (x: number, y: number) => [x, size[1] - y] }),
    getAnnotations: vi.fn(async () => [{ subtype: 'Link', rect: [10, 10, 110, 30], url: `https://example.com/p${n}` }]),
    getTextContent: vi.fn(async () => ({ items: [{ str: `text of page ${n}`, hasEOL: false }] })),
    render: vi.fn(),
  };
}

let pages: ReturnType<typeof fakePage>[];
let fetchCalls: { method: string; range: string | null; signal?: AbortSignal | null }[];
let server: { head: () => Response; get: (begin: number, end: number) => Response };
const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  pages = Array.from({ length: 7 }, (_, i) => fakePage(i + 1));
  getPage.mockImplementation(async (n: number) => pages[n - 1]);
  getOutline.mockResolvedValue(null);
  getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 7, getPage, getOutline, destroy }),
    destroy,
  });
  fetchCalls = [];
  server = {
    head: () => new Response(null, { status: 200, headers: { 'content-length': String(FILE_SIZE) } }),
    get: (b, e) => new Response(new Uint8Array(e - b + 1), { status: 206 }),
  };
  fetchMock.mockImplementation(async (_u: unknown, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const range = (init?.headers as Record<string, string> | undefined)?.Range ?? null;
    fetchCalls.push({ method, range, signal: init?.signal });
    if (method === 'HEAD') return server.head();
    const m = range!.match(/^bytes=(\d+)-(\d+)$/)!;
    return server.get(Number(m[1]), Number(m[2]));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(opts?: { signal?: AbortSignal }) {
  const { loadHandbookPdf } = await import('../handbook-pdf');
  return loadHandbookPdf(URL_, opts);
}

describe('loadHandbookPdf (on-demand loading)', () => {
  it('opens through our own range transport and reads just the first page', async () => {
    const pdf = await open();
    expect(fetchCalls.map((c) => [c.method, c.range])).toEqual([
      ['HEAD', null],
      ['GET', 'bytes=0-65535'],
    ]);
    expect(getDocument).toHaveBeenCalledTimes(1);
    const params = getDocument.mock.calls[0][0];
    expect(params).toEqual(expect.objectContaining({ disableAutoFetch: true, disableStream: true }));
    expect(params.url).toBeUndefined();
    expect(params.range.length).toBe(FILE_SIZE);
    expect(params.range.initialData).toHaveLength(65_536);
    expect(getPage).toHaveBeenCalledTimes(1);
    expect(getPage).toHaveBeenCalledWith(1);
    expect(pages.every((p) => p.getAnnotations.mock.calls.length === 0 && p.getTextContent.mock.calls.length === 0)).toBe(true);
    expect(pdf.pages).toHaveLength(7);
    expect(pdf.pages[3]).toEqual({ text: '', links: [], aspect: 612 / 792 });
  });

  describe('falls back to a plain full download', () => {
    const cases: [string, () => void][] = [
      ['the HEAD request fails', () => (server.head = () => { throw new Error('offline'); })],
      ['Content-Length is missing', () => (server.head = () => new Response(null, { status: 200 }))],
      ['the first range is not a 206', () => (server.get = (b, e) => new Response(new Uint8Array(e - b + 1), { status: 200 }))],
      ['the first range has the wrong length', () => (server.get = () => new Response(new Uint8Array(5), { status: 206 }))],
    ];
    it.each(cases)('when %s', async (_name, arrange) => {
      arrange();
      const pdf = await open();
      expect(getDocument).toHaveBeenCalledTimes(1);
      expect(getDocument).toHaveBeenCalledWith({ url: URL_ });
      expect(pdf.pages).toHaveLength(7);
    });
  });

  it('uses the first page shape as the provisional aspect for every page', async () => {
    pages[0] = fakePage(1, [800, 600]);
    const pdf = await open();
    expect(pdf.pages.every((p) => p.aspect === 800 / 600)).toBe(true);
  });

  it('reads one page on demand, memoized and shared between concurrent callers', async () => {
    const pdf = await open();
    const [a, b] = await Promise.all([pdf.loadPageDetails(2), pdf.loadPageDetails(2)]);
    expect(a).toBe(b);
    expect(a.text).toBe('text of page 3');
    expect(a.links).toEqual([expect.objectContaining({ uri: 'https://example.com/p3', label: 'https://example.com/p3' })]);
    expect(await pdf.loadPageDetails(2)).toBe(a);
    expect(pages[2].getTextContent).toHaveBeenCalledTimes(1);
    expect(pages[3].getTextContent).not.toHaveBeenCalled();
  });

  it('retries a page whose read failed', async () => {
    const pdf = await open();
    pages[1].getTextContent.mockRejectedValueOnce(new Error('network'));
    await expect(pdf.loadPageDetails(1)).rejects.toThrow('network');
    expect((await pdf.loadPageDetails(1)).text).toBe('text of page 2');
  });

  it('loads every page once for text features, and can be retried after a failure', async () => {
    const pdf = await open();
    pages[4].getTextContent.mockRejectedValueOnce(new Error('offline'));
    await expect(pdf.loadAllPageDetails()).rejects.toThrow('offline');
    const [all, again] = await Promise.all([pdf.loadAllPageDetails(), pdf.loadAllPageDetails()]);
    expect(all).toBe(again);
    expect(all.map((d) => d.text)).toEqual(pages.map((_, i) => `text of page ${i + 1}`));
    expect(await pdf.loadAllPageDetails()).toBe(all);
  });

  it('rejects out-of-range pages, and aborts in-flight range requests on destroy', async () => {
    const pdf = await open();
    await expect(pdf.loadPageDetails(7)).rejects.toThrow(RangeError);
    const transport = getDocument.mock.calls[0][0].range as { requestDataRange(b: number, e: number): void };
    let seen: AbortSignal | null | undefined;
    fetchMock.mockImplementation(async (_u: unknown, init?: RequestInit) => {
      seen = init?.signal;
      return new Promise<Response>(() => {}); // never answers
    });
    transport.requestDataRange(65_536, 131_072);
    await new Promise((r) => setTimeout(r, 10));
    expect(seen?.aborted).toBe(false);
    pdf.destroy();
    expect(seen?.aborted).toBe(true);
    expect(destroy).toHaveBeenCalledTimes(1);
    await expect(pdf.loadPageDetails(0)).rejects.toThrow(/closed/);
  });

  it('builds chapters from the outline', async () => {
    getOutline.mockResolvedValue([{ title: 'Rules', dest: [4, { name: 'XYZ' }], items: [] }]);
    const pdf = await open();
    expect(pdf.chapters).toEqual([{ label: 'Rules', page: 4 }]);
  });

  it('fails waiting reads and renders (instead of hanging) when a range stays unreadable', async () => {
    vi.useFakeTimers();
    const pdf = await open();
    getPage.mockImplementation(() => new Promise(() => {})); // pdf.js is waiting on data that never comes
    const details = pdf.loadPageDetails(3);
    const render = pdf.renderPage(3, {} as HTMLCanvasElement, 400).promise;
    const outcomes = Promise.allSettled([details, render]);

    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    const transport = getDocument.mock.calls[0][0].range as { requestDataRange(b: number, e: number): void };
    transport.requestDataRange(131_072, 196_608);
    await vi.advanceTimersByTimeAsync(5_000);

    const [d, r] = await outcomes;
    expect(d.status).toBe('rejected');
    expect(r.status).toBe('rejected');
    expect(destroy).toHaveBeenCalledTimes(1);
    // Later reads fail fast too.
    await expect(pdf.loadPageDetails(5)).rejects.toThrow();
  });

  it('rejects the load when a range fails while opening', async () => {
    vi.useFakeTimers();
    getDocument.mockImplementation((params: { range: { requestDataRange(b: number, e: number): void } }) => {
      setTimeout(() => params.range.requestDataRange(100_000, 165_536), 100);
      return { promise: new Promise(() => {}), destroy };
    });
    const { loadHandbookPdf } = await import('../handbook-pdf');
    const opening = loadHandbookPdf(URL_);
    const outcome = opening.then(() => 'opened', (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(0); // lets the probe and getDocument run; the range is requested at 100 ms
    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await outcome).toMatch(/Range request answered 500/);
    expect(destroy).toHaveBeenCalled();
  });

  it('abandons a load that is still in flight when its signal aborts', async () => {
    getDocument.mockReturnValue({ promise: new Promise(() => {}), destroy });
    const controller = new AbortController();
    const outcome = open({ signal: controller.signal }).then(() => 'opened', (e: Error) => e.message);
    await new Promise((r) => setTimeout(r, 20));
    controller.abort();
    expect(await outcome).toMatch(/cancelled/);
    expect(destroy).toHaveBeenCalled();
    expect(fetchCalls.at(-1)?.signal?.aborted).toBe(true);
  });

  it('tells its owner once when the document dies on its own, also a late subscriber, but not on destroy', async () => {
    vi.useFakeTimers();
    const pdf = await open();
    const early = vi.fn();
    pdf.onClosed(early);
    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    const transport = getDocument.mock.calls[0][0].range as { requestDataRange(b: number, e: number): void };
    transport.requestDataRange(131_072, 196_608);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(early).toHaveBeenCalledTimes(1);
    expect(early.mock.calls[0][0]).toBeInstanceOf(Error);
    const late = vi.fn();
    pdf.onClosed(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledTimes(1);
    pdf.destroy();
    expect(early).toHaveBeenCalledTimes(1);
  });

  it('does not report a closed document for a deliberate destroy', async () => {
    const pdf = await open();
    const listener = vi.fn();
    pdf.onClosed(listener);
    pdf.destroy();
    await new Promise((r) => setTimeout(r, 10));
    expect(listener).not.toHaveBeenCalled();
  });
});
