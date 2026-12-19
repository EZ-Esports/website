import { describe, it, expect, vi } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts } from 'pdf-lib';

// pdf.js calls Promise.withResolvers, which Node 20 (the CI runtime) does not have; browsers that run the viewer do.
const promiseCtor = Promise as unknown as { withResolvers?: unknown };
if (typeof promiseCtor.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value() {
      let resolve!: (value: unknown) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}

// The real pdf.js (its Node-friendly build, with the fake in-process worker), but the loader's browser-only
// worker URL assignment is pointed at a throwaway object.
vi.mock('pdfjs-dist', async () => {
  const mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return { ...mod, GlobalWorkerOptions: {} };
});

const PAGES = 8;
const IMAGE_BYTES = 160_000;

/** Eight pages, each with its own text, a link and a 160 KB image in its resources. */
async function buildPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < PAGES; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Chapter page ${i + 1} marker`, { x: 50, y: 700, size: 14, font });
    const noise = new Uint8Array(IMAGE_BYTES).map((_, k) => (k * 7919 + i * 31) % 251);
    const image = doc.context.register(
      PDFRawStream.of(
        doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: 400, Height: 400, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }),
        noise,
      ),
    );
    page.node.Resources()!.set(PDFName.of('XObject'), doc.context.obj({ Im0: image }));
    const link = doc.context.register(
      doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [50, 690, 200, 720], Border: [0, 0, 0], A: { S: 'URI', URI: PDFString.of('https://example.com/rules') } }),
    );
    page.node.set(PDFName.of('Annots'), doc.context.obj([link]));
  }
  return doc.save();
}

describe('loadHandbookPdf against the real pdf.js and a Range-honouring fake server', () => {
  it('opens and reads page 1 while fetching only a minority of the file', async () => {
    const bytes = await buildPdf();
    expect(bytes.length).toBeGreaterThan(PAGES * IMAGE_BYTES);

    let served = 0;
    const requests: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-length': String(bytes.length) } });
        const range = (init?.headers as Record<string, string>).Range;
        requests.push(range);
        const m = range.match(/^bytes=(\d+)-(\d+)$/)!;
        const slice = bytes.slice(Number(m[1]), Number(m[2]) + 1);
        served += slice.length;
        return new Response(slice, { status: 206 });
      }),
    );

    try {
      const { loadHandbookPdf } = await import('../handbook-pdf');
      const pdf = await loadHandbookPdf('https://x.supabase.co/handbook.pdf');
      expect(pdf.pages).toHaveLength(PAGES);
      const first = await pdf.loadPageDetails(0);
      expect(first.text).toContain('Chapter page 1 marker');
      expect(first.links).toEqual([expect.objectContaining({ uri: 'https://example.com/rules' })]);

      expect(requests[0]).toBe('bytes=0-65535');
      // Page 1's own image is never needed for its text and links, and the other seven pages' images never are.
      expect(served).toBeLessThan(bytes.length * 0.5);

      const afterFirst = served;
      const last = await pdf.loadPageDetails(PAGES - 1);
      expect(last.text).toContain(`Chapter page ${PAGES} marker`);
      expect(served).toBeLessThan(bytes.length);
      expect(served).toBeGreaterThanOrEqual(afterFirst);
      pdf.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
