// @vitest-environment jsdom
import { StrictMode } from 'react';
import { describe, it, expect, afterEach, beforeEach, vi, type Mock } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HandbookPageDetails, LoadedHandbookPdf } from '@/app/lib/handbook-pdf';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const PAGE_COUNT = 5;
const detailsFor = (i: number): HandbookPageDetails => ({ text: `Unique words for page ${i + 1} zebra${i}.`, links: [], aspect: 612 / 792 });

const h = vi.hoisted(() => ({
  loadHandbookPdf: vi.fn(),
  docs: [] as unknown[],
}));

vi.mock('@/app/lib/handbook-pdf', () => ({ loadHandbookPdf: h.loadHandbookPdf }));

interface FakeDoc {
  pages: LoadedHandbookPdf['pages'];
  loadPageDetails: Mock<(i: number) => Promise<HandbookPageDetails>>;
  loadAllPageDetails: Mock<() => Promise<HandbookPageDetails[]>>;
  destroy: Mock<() => void>;
  onClosed: Mock<(l: (r: Error) => void) => () => void>;
  /** Simulates the document dying on its own (a range stayed unreadable). */
  die(reason?: Error): void;
}

function makeDoc(): FakeDoc {
  const doc = {
    pages: Array.from({ length: PAGE_COUNT }, () => ({ text: '', links: [], aspect: 612 / 792 })),
    loadPageDetails: vi.fn(async (i: number) => detailsFor(i)),
    loadAllPageDetails: vi.fn(async () => Array.from({ length: PAGE_COUNT }, (_, i) => detailsFor(i))),
    renderPage: vi.fn(() => ({ promise: Promise.resolve(), cancel: () => {} })),
    destroy: vi.fn(),
    chapters: [],
    listeners: [] as ((r: Error) => void)[],
    onClosed: vi.fn((l: (r: Error) => void) => {
      doc.listeners.push(l);
      return () => {};
    }),
    die(reason = new Error('range failed')) {
      doc.listeners.forEach((l) => l(reason));
    },
  };
  h.docs.push(doc);
  return doc as unknown as FakeDoc;
}

const lastDoc = () => h.docs.at(-1) as FakeDoc;
const pageArgs = (doc: FakeDoc) => doc.loadPageDetails.mock.calls.map((c) => c[0]);

async function renderViewer(strict = false) {
  const { default: HandbookViewer } = await import('../HandbookViewer');
  const ui = (
    <HandbookViewer
      pdfUrl="https://x.supabase.co/handbook.pdf"
      downloadUrl="https://x.supabase.co/handbook.pdf?download=x"
      docsUrl="https://docs.google.com/x"
      edition="2026-27"
      lastModified="Oct 2026"
    />
  );
  const view = render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  await screen.findByRole('group', { name: 'Choose a page' });
  return view;
}

beforeEach(() => {
  h.docs.length = 0;
  h.loadHandbookPdf.mockReset();
  h.loadHandbookPdf.mockImplementation(async () => makeDoc());
  window.history.replaceState(null, '', '/handbook');
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('HandbookViewer on-demand loading', () => {
  it('reads only the first page when it opens, and not every page', async () => {
    await renderViewer();
    const doc = lastDoc();
    await waitFor(() => expect(pageArgs(doc)).toEqual([0]));
    expect(doc.loadAllPageDetails).not.toHaveBeenCalled();
  });

  it('reads the next page only when the reader goes there', async () => {
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    await waitFor(() => expect(pageArgs(doc)).toEqual([0]));
    await user.click(screen.getAllByRole('button', { name: /Next/ })[0]);
    await waitFor(() => expect(pageArgs(doc)).toEqual([0, 1]));
    expect(doc.loadAllPageDetails).not.toHaveBeenCalled();
  });

  it('reads both pages of a spread when the next spread is shown (and no further)', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1200 });
    // jsdom has no stylesheet, so padding would parse as NaN and keep the viewer in one-page mode.
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      const style = realStyle(el);
      return new Proxy(style, {
        get(target, prop) {
          if (typeof prop === 'string' && /^padding(Left|Right|Top|Bottom)$/.test(prop)) return '0px';
          const value = Reflect.get(target, prop, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    await waitFor(() => expect(pageArgs(doc)).toEqual([0])); // the cover is shown alone
    await user.click(screen.getAllByRole('button', { name: /Next/ })[0]);
    await waitFor(() => expect(pageArgs(doc)).toEqual([0, 1, 2]));
  });

  it('retries a failed page read once, and again when the reader comes back to the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    await waitFor(() => expect(pageArgs(doc)).toEqual([0]));
    // The first two reads of page 2 fail (the original and the automatic retry); later ones succeed.
    let failures = 2;
    doc.loadPageDetails.mockImplementation(async (i: number) => {
      if (i === 1 && failures-- > 0) throw new Error('range failed');
      return detailsFor(i);
    });
    await user.click(screen.getAllByRole('button', { name: /Next/ })[0]);
    await waitFor(() => expect(pageArgs(doc).filter((i) => i === 1)).toHaveLength(2), { timeout: 4000 }); // one automatic retry
    await new Promise((r) => setTimeout(r, 1800));
    expect(pageArgs(doc).filter((i) => i === 1)).toHaveLength(2); // and no more than one
    expect(screen.getByRole('group', { name: 'Choose a page' })).toBeInTheDocument(); // the viewer is still up

    await user.click(screen.getAllByRole('button', { name: /Previous/ })[0]);
    await user.click(screen.getAllByRole('button', { name: /Next/ })[0]);
    await waitFor(() => expect(pageArgs(doc).filter((i) => i === 1)).toHaveLength(3));
  });

  it('reads the whole document once for Read as text, with a loading state', async () => {
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    const all = deferred<HandbookPageDetails[]>();
    doc.loadAllPageDetails.mockReturnValue(all.promise);

    await user.click(screen.getByRole('button', { name: 'Read as text' }));
    expect(await screen.findByText('Loading text…')).toBeInTheDocument();
    expect(doc.loadAllPageDetails).toHaveBeenCalledTimes(1);

    await act(async () => all.resolve(Array.from({ length: PAGE_COUNT }, (_, i) => detailsFor(i))));
    expect(await screen.findByText(/Unique words for page 3 zebra2/)).toBeInTheDocument();
    expect(screen.queryByText('Loading text…')).toBeNull();

    // Toggling again does not read the document a second time.
    await user.click(screen.getByRole('button', { name: 'Read as text' }));
    await user.click(screen.getByRole('button', { name: 'Read as text' }));
    expect(doc.loadAllPageDetails).toHaveBeenCalledTimes(1);
  });

  it('handles a failed full read and recovers on Retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    doc.loadAllPageDetails.mockRejectedValueOnce(new Error('offline'));

    await user.click(screen.getByRole('button', { name: 'Read as text' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/);
    expect(screen.getByRole('article')).toBeInTheDocument(); // not a blank crash

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/Unique words for page 2 zebra1/)).toBeInTheDocument();
    expect(doc.loadAllPageDetails).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reads the whole document once when a search is submitted, then shows hits', async () => {
    const user = userEvent.setup();
    await renderViewer();
    const doc = lastDoc();
    expect(doc.loadAllPageDetails).not.toHaveBeenCalled();

    await user.type(screen.getByRole('searchbox', { name: 'Search the handbook' }), 'zebra3');
    expect(doc.loadAllPageDetails).not.toHaveBeenCalled(); // typing alone is free
    await user.click(screen.getByRole('button', { name: 'Find' }));
    await user.click(screen.getByRole('button', { name: 'Find' }));

    expect(await screen.findByRole('button', { name: /Page 4 · .*zebra3/ })).toBeInTheDocument();
    expect(doc.loadAllPageDetails).toHaveBeenCalledTimes(1);
  });

  it('ignores a full read that finishes after unmount, and destroys the document', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    const view = await renderViewer();
    const doc = lastDoc();
    const all = deferred<HandbookPageDetails[]>();
    doc.loadAllPageDetails.mockReturnValue(all.promise);
    await user.click(screen.getByRole('button', { name: 'Read as text' }));
    await screen.findByText('Loading text…');

    view.unmount();
    expect(doc.destroy).toHaveBeenCalledTimes(1);
    await act(async () => all.resolve(Array.from({ length: PAGE_COUNT }, (_, i) => detailsFor(i))));
    expect(error).not.toHaveBeenCalled();
  });

  it('destroys a document that finishes loading after unmount', async () => {
    const opened = deferred<FakeDoc>();
    h.loadHandbookPdf.mockImplementation(() => opened.promise);
    const { default: HandbookViewer } = await import('../HandbookViewer');
    const view = render(
      <HandbookViewer pdfUrl="https://x/h.pdf" downloadUrl="https://x/h.pdf?d" docsUrl="https://d" edition="e" lastModified="m" />,
    );
    await waitFor(() => expect(h.loadHandbookPdf).toHaveBeenCalledTimes(1));
    const signal = h.loadHandbookPdf.mock.calls[0][1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    view.unmount();
    expect(signal.aborted).toBe(true); // the load still in flight is told to stop
    const doc = makeDoc();
    await act(async () => opened.resolve(doc));
    expect(doc.destroy).toHaveBeenCalledTimes(1);
    expect(doc.loadPageDetails).not.toHaveBeenCalled();
  });

  it('opens the file once under React StrictMode', async () => {
    await renderViewer(true);
    expect(h.loadHandbookPdf).toHaveBeenCalledTimes(1);
    const doc = lastDoc();
    await waitFor(() => expect(new Set(pageArgs(doc))).toEqual(new Set([0])));
    expect(doc.destroy).not.toHaveBeenCalled();
  });

  it('falls back to the bundled pages, with no document, when the PDF fails to open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.loadHandbookPdf.mockRejectedValue(new Error('bad pdf'));
    const { default: HandbookViewer } = await import('../HandbookViewer');
    render(<HandbookViewer pdfUrl="https://x/h.pdf" downloadUrl="https://x/h.pdf?d" docsUrl="https://d" edition="2026-27" lastModified="m" />);
    expect(await screen.findByText(/could not load the uploaded handbook/)).toBeInTheDocument();
    expect(h.docs).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Open PDF' })).toBeInTheDocument();
  });

  describe('when the document dies while reading', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('reopens it once and carries on at the same page', async () => {
      const user = userEvent.setup();
      await renderViewer();
      const first = lastDoc();
      await user.click(screen.getAllByRole('button', { name: /Next/ })[0]);
      await waitFor(() => expect(pageArgs(first)).toEqual([0, 1]));
      expect(screen.getByText('Page 2 / 5')).toBeInTheDocument();

      act(() => first.die());
      await waitFor(() => expect(h.loadHandbookPdf).toHaveBeenCalledTimes(2));
      const second = lastDoc();
      expect(second).not.toBe(first);
      await waitFor(() => expect(pageArgs(second)).toEqual([1])); // the page on screen is read again, nothing else
      expect(screen.getByText('Page 2 / 5')).toBeInTheDocument();
      expect(screen.queryByText(/connection to the uploaded handbook was lost/)).toBeNull();
      expect(screen.getByRole('link', { name: 'Open PDF' })).toBeInTheDocument();
    });

    it('does not read every page again after a reopen if they were already loaded', async () => {
      const user = userEvent.setup();
      await renderViewer();
      const first = lastDoc();
      await user.click(screen.getByRole('button', { name: 'Read as text' }));
      await screen.findByText(/Unique words for page 2 zebra1/);
      act(() => first.die());
      await waitFor(() => expect(h.loadHandbookPdf).toHaveBeenCalledTimes(2));
      await screen.findByText(/Unique words for page 2 zebra1/);
      expect(lastDoc().loadAllPageDetails).not.toHaveBeenCalled();
    });

    it('falls back to the bundled pages if the second document dies too, without reopening again', async () => {
      await renderViewer();
      act(() => lastDoc().die());
      await waitFor(() => expect(h.loadHandbookPdf).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(h.docs).toHaveLength(2));
      act(() => lastDoc().die(new Error('again')));
      expect(await screen.findByText(/connection to the uploaded handbook was lost/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open PDF' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Download PDF' })).toBeInTheDocument();
      await new Promise((r) => setTimeout(r, 50));
      expect(h.loadHandbookPdf).toHaveBeenCalledTimes(2);
    });

    it('falls back to the bundled pages if the reopen itself fails', async () => {
      await renderViewer();
      h.loadHandbookPdf.mockRejectedValueOnce(new Error('still offline'));
      act(() => lastDoc().die());
      expect(await screen.findByText(/connection to the uploaded handbook was lost/)).toBeInTheDocument();
      expect(h.loadHandbookPdf).toHaveBeenCalledTimes(2);
    });
  });
});
