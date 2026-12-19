/**
 * Range access to the handbook PDF that does not depend on pdf.js's own detection.
 *
 * pdf.js only turns range requests on when it can read `Accept-Ranges: bytes` from the response, and
 * across origins a browser hides that header (and `Content-Range`) unless the server lists it in
 * `Access-Control-Expose-Headers`; Supabase Storage exposes only the CORS-safelisted headers plus
 * `Content-Length`. So against our public bucket pdf.js silently downloads the whole file. Here the
 * size comes from a HEAD request (Content-Length is visible) and the data comes from `Range` requests,
 * which a browser may send cross-origin without a preflight. Anything that suggests the server does
 * not honour Range makes {@link probeRangeSupport} return null and the caller downloads normally.
 */
import type { PDFDataRangeTransport } from 'pdfjs-dist';

/** First chunk fetched up front; pdf.js asks for the xref and page tree by range after that. */
export const RANGE_PROBE_BYTES = 64 * 1024;

/** Waits before the 2nd and 3rd attempts at a range; a failed third attempt is fatal. */
export const RANGE_RETRY_DELAYS_MS: readonly number[] = [250, 750];

export interface RangeProbe {
  /** Total file size in bytes. */
  length: number;
  /** Bytes 0 up to the first chunk, verified to be exactly what was asked for. */
  firstChunk: Uint8Array;
}

type FetchLike = typeof fetch;

export async function probeRangeSupport(
  url: string,
  opts: { fetchImpl?: FetchLike; signal?: AbortSignal } = {},
): Promise<RangeProbe | null> {
  const doFetch = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  try {
    const head = await doFetch(url, { method: 'HEAD', signal: opts.signal });
    const header = head.ok ? head.headers.get('content-length') : null;
    if (!header || !/^\d+$/.test(header)) return null;
    const length = Number(header);
    if (!Number.isSafeInteger(length) || length <= 0) return null;

    const expected = Math.min(RANGE_PROBE_BYTES, length);
    const controller = new AbortController();
    opts.signal?.addEventListener('abort', () => controller.abort(), { once: true });
    const res = await doFetch(url, { headers: { Range: `bytes=0-${expected - 1}` }, signal: controller.signal });
    if (res.status !== 206) {
      // A 200 means Range was ignored and the body is the whole file: stop reading it.
      controller.abort();
      return null;
    }
    const firstChunk = new Uint8Array(await res.arrayBuffer());
    return firstChunk.length === expected ? { length, firstChunk } : null;
  } catch {
    return null;
  }
}

export type HandbookRangeTransport = PDFDataRangeTransport & { close(): void };

/** A server answer that retrying will not change (Range ignored, not found, unsatisfiable). */
class PermanentRangeError extends Error {}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A pdf.js data transport that serves ranges with `fetch`. `requestDataRange`'s end is exclusive.
 * A range is retried with a short backoff; when it still fails, `onFatal` is called once so the owner
 * can fail whatever is waiting on the document (pdf.js has no error channel on a transport).
 */
export function createRangeTransport(
  pdfjs: { PDFDataRangeTransport: typeof PDFDataRangeTransport },
  url: string,
  probe: RangeProbe,
  opts: { onFatal(error: Error): void; fetchImpl?: FetchLike; retryDelaysMs?: readonly number[] },
): HandbookRangeTransport {
  const controller = new AbortController();
  const delays = opts.retryDelaysMs ?? RANGE_RETRY_DELAYS_MS;
  const inFlight = new Map<string, Promise<Uint8Array>>();
  let fatal = false;

  const fetchRange = async (begin: number, end: number): Promise<Uint8Array> => {
    const doFetch = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const last = Math.min(end, probe.length) - 1; // begin < length is guaranteed by the caller
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (attempt > 0) await sleep(delays[attempt - 1]);
      if (controller.signal.aborted) throw new Error('Handbook PDF was closed');
      try {
        const res = await doFetch(url, { headers: { Range: `bytes=${begin}-${last}` }, signal: controller.signal });
        if (res.status !== 206) {
          // A 200 here means the CDN stopped honouring Range and is sending the whole file: do not read it.
          void res.body?.cancel().catch(() => {});
          const message = `Range request answered ${res.status}`;
          if (res.status === 429 || res.status >= 500) throw new Error(message);
          throw new PermanentRangeError(message);
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length !== last - begin + 1) throw new Error('Range response had the wrong length');
        return bytes;
      } catch (err) {
        if (controller.signal.aborted || err instanceof PermanentRangeError) throw err;
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Range request failed');
  };

  class FetchRangeTransport extends pdfjs.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      if (begin >= probe.length || end <= begin) {
        // pdf.js never asks past the end; if it did, an empty answer is better than an invalid Range header.
        this.deliver(begin, new Uint8Array(0));
        return;
      }
      // Delivery is keyed by `begin` inside pdf.js, and a request is answered once per call, so sharing the
      // network request between identical begin-end pairs cannot cross-deliver.
      const key = `${begin}-${end}`;
      // pdf.js can ask for the same range twice at once; share the one network request.
      let request = inFlight.get(key);
      if (!request) {
        request = fetchRange(begin, end).finally(() => inFlight.delete(key));
        inFlight.set(key, request);
      }
      request.then(
        (bytes) => {
          if (!controller.signal.aborted) this.deliver(begin, bytes);
        },
        (err: unknown) => {
          if (controller.signal.aborted || fatal) return;
          fatal = true;
          opts.onFatal(err instanceof Error ? err : new Error('Handbook range request failed'));
        },
      );
    }
    /** pdf.js throws if the reader waiting for these bytes was cancelled meanwhile; that is not a failure. */
    private deliver(begin: number, bytes: Uint8Array) {
      try {
        this.onDataRange(begin, bytes);
      } catch (err) {
        console.debug('Handbook range arrived after its reader was cancelled', err);
      }
    }
    abort() {
      controller.abort();
    }
    close() {
      controller.abort();
    }
  }

  return new FetchRangeTransport(probe.length, probe.firstChunk, false) as HandbookRangeTransport;
}
