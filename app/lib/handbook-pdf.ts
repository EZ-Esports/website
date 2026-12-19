/**
 * Client-only bridge to pdf.js for the handbook viewer. pdfjs-dist is imported
 * dynamically so it never reaches the server bundle or the first load of any
 * other page; the worker is a same-origin asset (CSP `worker-src 'self'`).
 */
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { createRangeTransport, probeRangeSupport, type HandbookRangeTransport } from './handbook-range-transport';
import type { HandbookChapter, HandbookViewerPage } from './handbook-viewer-types';
import { LETTER_ASPECT, joinPdfTextItems, resolveHandbookLink, viewportRectToLink } from './handbook-viewer';

export interface LoadedHandbookPdf {
  /** One entry per page straight away; text, links and aspect are provisional until that page's details load. */
  pages: HandbookViewerPage[];
  chapters: HandbookChapter[];
  /**
   * Calls `listener` once if the document dies on its own (a range stayed unreadable): after that every read and
   * render rejects, and the owner should reopen or give up. Not called for `destroy()` or an aborted load. If the
   * document already died, the listener is called (asynchronously) right away. Returns an unsubscribe function.
   */
  onClosed(listener: (reason: Error) => void): () => void;
  /** Reads one page's links, text and shape (memoized, concurrent calls share one read). */
  loadPageDetails(index: number): Promise<HandbookPageDetails>;
  /** Details of every page, for features that need the whole document (text view, search). Memoized; a failure can be retried. */
  loadAllPageDetails(): Promise<HandbookPageDetails[]>;
  /** Paints page `index` into `canvas` at `cssWidth` CSS pixels wide (sharp on high-DPI screens). */
  renderPage(index: number, canvas: HTMLCanvasElement, cssWidth: number): { promise: Promise<void>; cancel(): void };
  destroy(): void;
}

type PdfModule = typeof import('pdfjs-dist');

let modulePromise: Promise<PdfModule> | null = null;

function loadPdfJs(): Promise<PdfModule> {
  modulePromise ??= import('pdfjs-dist').then((mod) => {
    mod.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    return mod;
  });
  return modulePromise;
}

async function resolveDestPage(pdf: PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const target = explicit[0];
    if (typeof target === 'number') return target;
    if (target && typeof target === 'object') return await pdf.getPageIndex(target as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
  } catch {
    // An unresolvable destination just means that link/chapter is not clickable.
  }
  return null;
}

async function readChapters(pdf: PDFDocumentProxy): Promise<HandbookChapter[]> {
  const outline = await pdf.getOutline().catch(() => null);
  if (!outline) return [];
  const chapters: HandbookChapter[] = [];
  const walk = async (items: typeof outline, depth: number) => {
    for (const item of items) {
      const page = await resolveDestPage(pdf, item.dest);
      if (page !== null && item.title.trim()) chapters.push({ label: item.title.trim(), page });
      if (depth < 1 && item.items?.length) await walk(item.items, depth + 1);
    }
  };
  await walk(outline, 0);
  return chapters.slice(0, 40);
}

/** What is only known once a page has been read: its link boxes, its text and its real shape. */
export interface HandbookPageDetails {
  links: HandbookViewerPage['links'];
  text: string;
  aspect: number;
}

async function readPageDetails(pdf: PDFDocumentProxy, index: number): Promise<HandbookPageDetails> {
  const page = await pdf.getPage(index + 1);
  const viewport = page.getViewport({ scale: 1 });
  const links: HandbookViewerPage['links'] = [];
  for (const annotation of await page.getAnnotations()) {
    if (annotation.subtype !== 'Link' || !annotation.rect) continue;
    const [x1, y1, x2, y2] = annotation.rect as [number, number, number, number];
    const [ax, ay] = viewport.convertToViewportPoint(x1, y1) as [number, number];
    const [bx, by] = viewport.convertToViewportPoint(x2, y2) as [number, number];
    const box = viewportRectToLink([ax, ay, bx, by], viewport.width, viewport.height);
    const label = annotation.contentsObj?.str || annotation.url || annotation.unsafeUrl || 'Link';
    if (annotation.url && resolveHandbookLink(annotation.url)) {
      links.push({ ...box, label, uri: annotation.url });
    } else if (annotation.dest) {
      const target = await resolveDestPage(pdf, annotation.dest);
      if (target !== null) links.push({ ...box, label: `Go to page ${target + 1}`, page: target });
    }
  }
  const content = await page.getTextContent();
  const text = joinPdfTextItems(content.items.filter((item) => 'str' in item));
  return { links, text, aspect: viewport.width / viewport.height || LETTER_ASPECT };
}

/**
 * Opens the PDF without downloading it. When the server honours `Range` (see handbook-range-transport.ts for
 * why this is probed by hand rather than left to pdf.js), the document is read through our own range transport
 * with `disableAutoFetch`, so opening costs the first chunk, the xref, the page tree and page 1, and every
 * other page is fetched only when it is shown or its details are asked for. Storage egress is billed per byte
 * served, so not downloading is the only saving a returning visitor's HTTP cache cannot already give.
 * Otherwise it falls back to a plain full download, as before.
 *
 * Pass `signal` to abandon a load that is still in flight: its network requests stop and the promise rejects.
 */
export async function loadHandbookPdf(url: string, opts: { signal?: AbortSignal } = {}): Promise<LoadedHandbookPdf> {
  const pdfjs = await loadPdfJs();

  // pdf.js has no error channel on a custom transport, so a range that stays unreadable fails this promise
  // instead, and everything that waits on the document races it (otherwise a reader would hang forever).
  let failWith!: (error: Error) => void;
  const failure = new Promise<never>((_, reject) => {
    failWith = reject;
  });
  failure.catch(() => {}); // only observed through guard()
  const guard = <T>(promise: Promise<T>): Promise<T> => Promise.race([promise, failure]);

  const probeController = new AbortController();
  opts.signal?.addEventListener('abort', () => probeController.abort(), { once: true });
  const probe = await probeRangeSupport(url, { signal: probeController.signal });
  if (opts.signal?.aborted) throw new Error('Handbook load was cancelled');

  let transport: HandbookRangeTransport | null = null;
  let loadingTask: ReturnType<PdfModule['getDocument']>;
  if (probe) {
    transport = createRangeTransport(pdfjs, url, probe, { onFatal: (err) => shutdown(err, true) });
    loadingTask = pdfjs.getDocument({ range: transport, disableAutoFetch: true, disableStream: true });
  } else {
    loadingTask = pdfjs.getDocument({ url });
  }

  let destroyed = false;
  let diedWith: Error | null = null;
  const closedListeners = new Set<(reason: Error) => void>();
  function shutdown(reason?: Error, died = false) {
    if (destroyed) return;
    destroyed = true;
    transport?.close();
    void loadingTask.destroy();
    if (reason) failWith(reason);
    if (died && reason) {
      diedWith = reason;
      for (const listener of [...closedListeners]) listener(reason);
      closedListeners.clear();
    }
  }
  const onAbort = () => shutdown(new Error('Handbook load was cancelled'));
  opts.signal?.addEventListener('abort', onAbort, { once: true });

  let pdf: PDFDocumentProxy;
  let provisionalAspect: number;
  try {
    pdf = await guard(loadingTask.promise);
    // Handbooks are uniform Letter pages, so page 1's shape stands in for every page until its own details load.
    // An unreadable first page rejects here, so the viewer falls back to the bundled pages as before.
    const firstViewport = (await guard(pdf.getPage(1))).getViewport({ scale: 1 });
    provisionalAspect = firstViewport.width / firstViewport.height || LETTER_ASPECT;
  } catch (err) {
    shutdown();
    throw err;
  }
  const pages: HandbookViewerPage[] = Array.from({ length: pdf.numPages }, () => ({
    text: '',
    links: [],
    aspect: provisionalAspect,
  }));

  const details = new Map<number, Promise<HandbookPageDetails>>();
  let allDetails: Promise<HandbookPageDetails[]> | null = null;

  function loadPageDetails(index: number): Promise<HandbookPageDetails> {
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
      return Promise.reject(new RangeError(`No handbook page ${index + 1}`));
    }
    let promise = details.get(index);
    if (!promise) {
      promise = (destroyed ? Promise.reject(new Error('Handbook PDF was closed')) : guard(readPageDetails(pdf, index))).catch(
        (err: unknown) => {
          details.delete(index); // a failed read can be retried
          throw err;
        },
      );
      details.set(index, promise);
    }
    return promise;
  }

  return {
    pages,
    chapters: await guard(readChapters(pdf)).catch((err) => {
      if (destroyed) throw err; // a dead document is a failed load; a bad outline only costs the contents list
      return [];
    }),
    loadPageDetails,
    onClosed(listener) {
      if (diedWith) {
        const reason = diedWith;
        queueMicrotask(() => listener(reason));
        return () => {};
      }
      closedListeners.add(listener);
      return () => closedListeners.delete(listener);
    },
    loadAllPageDetails() {
      allDetails ??= Promise.all(pages.map((_, i) => loadPageDetails(i))).catch((err: unknown) => {
        allDetails = null; // a retry must try again, not replay the failure
        throw err;
      });
      return allDetails;
    },
    renderPage(index, canvas, cssWidth) {
      let task: RenderTask | null = null;
      let cancelled = false;
      const promise = (async () => {
        const page = await guard(pdf.getPage(index + 1));
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: (cssWidth / base.width) * ratio });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        task = page.render({ canvas, viewport });
        await guard(task.promise);
      })().catch((err: unknown) => {
        // A superseded render is cancelled on purpose; anything else is a real failure.
        if (!(err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException')) throw err;
      });
      return {
        promise,
        cancel() {
          cancelled = true;
          task?.cancel();
        },
      };
    },
    destroy() {
      opts.signal?.removeEventListener('abort', onAbort);
      shutdown();
    },
  };
}
