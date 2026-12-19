/**
 * Shrinks the large raster images inside a PDF so a designed handbook export
 * (tens of MB of raw RGB) fits the 4 MB upload cap. Runs in the browser, before
 * the upload, because the platform's request-body limit rejects big files before
 * any server code could compress them.
 *
 * This module is pure PDF surgery: the environment-specific parts (inflating
 * Flate data, JPEG encoding) are injected as an {@link ImageIo}, so it is unit
 * testable in Node. The browser implementation is in `handbook-compress-browser.ts`.
 *
 * Only images that are certain to be safe to re-encode are touched: Flate or
 * DCT (JPEG) compressed, 8-bit, plain RGB or gray (device or ICC), no soft mask,
 * no mask, no Decode remapping, and large. Everything else, including all text,
 * fonts and link annotations, is left byte-for-byte.
 */
import { HANDBOOK_MAX_BYTES } from './handbook';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, type PDFObject } from 'pdf-lib';

/** Images smaller than this are not worth re-encoding. */
export const MIN_IMAGE_BYTES = 100_000;

/**
 * A recompressed JPEG must save at least this share of the image's bytes to be kept. Re-uploading an
 * already-recompressed handbook would otherwise lose a little more quality each time for a tiny gain.
 */
export const MIN_JPEG_SAVING = 0.1;

/** Larger JPEGs are left alone: decoding one into a canvas could exhaust the tab's memory. */
export const MAX_JPEG_PIXELS = 40_000_000;

export interface EncodeOptions {
  quality: number; // 1-100
  maxWidth: number;
}

export interface ReencodedJpeg {
  bytes: Uint8Array;
  width: number;
  height: number;
  /** Components in the new JPEG; a result whose count differs from the source's is discarded. */
  channels: 1 | 3;
}

export interface ImageIo {
  /** zlib-inflate (what PDF's FlateDecode uses). */
  inflate(data: Uint8Array): Promise<Uint8Array>;
  /** Encode 8-bit interleaved raw pixels as a JPEG, scaled down to `maxWidth` if wider. */
  encodeJpeg(
    raw: Uint8Array,
    width: number,
    height: number,
    channels: 1 | 3,
    opts: EncodeOptions,
  ): Promise<{ bytes: Uint8Array; width: number; height: number }>;
  /**
   * Decode a JPEG (without applying EXIF rotation: a PDF image XObject is never rotated by EXIF)
   * and encode it again at `quality`, scaled down to `maxWidth` if wider, never enlarged.
   */
  reencodeJpeg(bytes: Uint8Array, opts: EncodeOptions): Promise<ReencodedJpeg>;
}

/**
 * The pass every handbook upload gets. The live handbook's photos are already 1280 px JPEGs, and
 * measured with mozjpeg: quality 80 at 1280 px saves nothing, quality 70 at 1100 px saves about 28%,
 * quality 55 at 1000 px about 48% (visibly softer). 70 / 1100 is the knee: photos in a two-page
 * spread are never shown wider than that on most screens.
 */
export const WEB_JPEG_PASS: EncodeOptions = { quality: 70, maxWidth: 1100 };

/** Progressively smaller settings; the second pass is only tried if the first is still over the cap. */
export const COMPRESSION_PASSES: readonly EncodeOptions[] = [
  { quality: 75, maxWidth: 1280 },
  { quality: 55, maxWidth: 1000 },
];

/** True when the file is over the server cap and the harsher Flate/JPEG passes are needed to fit it. */
export function exceedsHandbookCap(size: number): boolean {
  return size > HANDBOOK_MAX_BYTES;
}

/**
 * Reverses PNG row filtering (PDF Predictor 10-15). `data` is `height` rows of
 * one filter-type byte followed by `width * bytesPerPixel` filtered bytes.
 */
export function unfilterPngRows(data: Uint8Array, width: number, height: number, bytesPerPixel: number): Uint8Array {
  const stride = width * bytesPerPixel;
  if (data.length < (stride + 1) * height) throw new Error('Filtered image data is too short');
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outRow = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bytesPerPixel ? out[outRow + x - bytesPerPixel] : 0;
      const b = y > 0 ? out[outRow - stride + x] : 0;
      const c = x >= bytesPerPixel && y > 0 ? out[outRow - stride + x - bytesPerPixel] : 0;
      let v = data[rowStart + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) {
        throw new Error('Unknown PNG filter');
      }
      out[outRow + x] = v & 255;
    }
  }
  return out;
}

type Lookup = (obj: PDFObject | undefined) => PDFObject | undefined;

function numberOf(obj: PDFObject | undefined): number | null {
  return obj instanceof PDFNumber ? obj.asNumber() : null;
}

/** 3 for RGB, 1 for gray, null for anything else (CMYK, Indexed, Lab, ...). */
function channelsOf(colorSpace: PDFObject | undefined, lookup: Lookup): 1 | 3 | null {
  const cs = lookup(colorSpace);
  if (cs instanceof PDFName) {
    if (cs.toString() === '/DeviceRGB') return 3;
    if (cs.toString() === '/DeviceGray') return 1;
    return null;
  }
  if (cs instanceof PDFArray && lookup(cs.get(0))?.toString() === '/ICCBased') {
    const profile = lookup(cs.get(1));
    if (profile instanceof PDFRawStream) {
      const n = numberOf(lookup(profile.dict.get(PDFName.of('N'))));
      return n === 3 ? 3 : n === 1 ? 1 : null;
    }
  }
  return null;
}

export interface JpegInfo {
  precision: number;
  components: number;
  /** The Adobe APP14 colour transform byte, or null when the marker is absent. */
  adobeTransform: number | null;
}

/** Reads the frame header of a JPEG (and its Adobe marker) without decoding it; null if it is not a readable JPEG. */
export function inspectJpeg(bytes: Uint8Array): JpegInfo | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let adobeTransform: number | null = null;
  let pos = 2;
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return null;
    const marker = bytes[pos + 1];
    if (marker === 0xff) {
      pos++; // fill byte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      pos += 2; // standalone markers carry no length
      continue;
    }
    const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (length < 2 || pos + 2 + length > bytes.length) return null;
    const body = pos + 4;
    if (marker === 0xee && length >= 14 && String.fromCharCode(...bytes.subarray(body, body + 5)) === 'Adobe') {
      adobeTransform = bytes[body + 11];
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      if (length < 8) return null;
      return { precision: bytes[body], components: bytes[body + 5], adobeTransform };
    }
    if (marker === 0xda) return null; // image data before any frame header
    pos += 2 + length;
  }
  return null;
}

/** Refs that some other object uses as its /SMask or /Mask: re-encoding those would change what they mask. */
function maskRefs(doc: PDFDocument): Set<string> {
  const refs = new Set<string>();
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
    if (!dict) continue;
    for (const key of ['SMask', 'Mask']) {
      const value = dict.get(PDFName.of(key));
      if (value instanceof PDFRef) refs.add(value.toString());
    }
  }
  return refs;
}

export interface RecompressResult {
  bytes: Uint8Array;
  imagesProcessed: number;
}

/** Re-encodes eligible images as JPEG and saves a new PDF. Never mutates `pdfBytes`. */
export async function recompressPdfImages(
  pdfBytes: Uint8Array,
  opts: EncodeOptions,
  io: ImageIo,
  hooks: {
    minImageBytes?: number;
    yieldToUi?: () => Promise<void>;
    /** Re-encode raw (Flate) images. Default true. */
    flate?: boolean;
    /** Re-encode JPEG (DCT) images. Default false, so existing callers keep their behaviour. */
    jpeg?: boolean;
  } = {},
): Promise<RecompressResult> {
  const doFlate = hooks.flate ?? true;
  const doJpeg = hooks.jpeg ?? false;
  const minBytes = hooks.minImageBytes ?? MIN_IMAGE_BYTES;
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const lookup: Lookup = (obj) => (obj ? doc.context.lookup(obj) : undefined);
  let imagesProcessed = 0;
  const masks = doJpeg ? maskRefs(doc) : new Set<string>();

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    if (dict.get(PDFName.of('Subtype'))?.toString() !== '/Image') continue;
    const filter = dict.get(PDFName.of('Filter'))?.toString();
    const isJpeg = filter === '/DCTDecode';
    if (isJpeg ? !doJpeg : !(doFlate && filter === '/FlateDecode')) continue;
    if (dict.has(PDFName.of('SMask')) || dict.has(PDFName.of('Mask')) || dict.has(PDFName.of('Decode'))) continue;
    if (dict.has(PDFName.of('SMaskInData'))) continue;
    if (lookup(dict.get(PDFName.of('ImageMask')))?.toString() === 'true') continue;
    if (obj.contents.length < minBytes) continue;
    if (numberOf(lookup(dict.get(PDFName.of('BitsPerComponent')))) !== 8) continue;
    const width = numberOf(lookup(dict.get(PDFName.of('Width'))));
    const height = numberOf(lookup(dict.get(PDFName.of('Height'))));
    const channels = channelsOf(dict.get(PDFName.of('ColorSpace')), lookup);
    if (!width || !height || !channels) continue;

    if (isJpeg) {
      try {
        // A canvas writes 3-component JPEGs, so gray images stay as they are (a gray image may also be some
        // other image's soft mask, which must stay single-channel), as does anything used as a mask itself.
        if (channels !== 3 || masks.has(ref.toString())) continue;
        if (width * height > MAX_JPEG_PIXELS) continue;
        const info = inspectJpeg(obj.contents);
        if (!info || info.precision !== 8 || info.components !== 3) continue; // e.g. 4 components labelled as RGB
        // The PDF's own colour transform choice is invisible to a browser decoder: leave those alone.
        if (info.adobeTransform !== null && info.adobeTransform !== 1) continue;
        const parms = lookup(dict.get(PDFName.of('DecodeParms')));
        if (parms instanceof PDFDict && parms.has(PDFName.of('ColorTransform'))) continue;
        await hooks.yieldToUi?.();
        const jpeg = await io.reencodeJpeg(obj.contents, opts);
        if (jpeg.channels !== channels) continue;
        if (jpeg.bytes.length > obj.contents.length * (1 - MIN_JPEG_SAVING)) continue; // not worth the quality loss
        // Keep the image's own dictionary (ColorSpace incl. ICC profile, Interpolate, Intent, ...) and only
        // change what the new bytes change. DecodeParms described the old encoding.
        const newDict = dict.clone();
        newDict.set(PDFName.of('Width'), PDFNumber.of(jpeg.width));
        newDict.set(PDFName.of('Height'), PDFNumber.of(jpeg.height));
        newDict.set(PDFName.of('Length'), PDFNumber.of(jpeg.bytes.length));
        newDict.delete(PDFName.of('DecodeParms'));
        doc.context.assign(ref, PDFRawStream.of(newDict, jpeg.bytes));
        imagesProcessed++;
      } catch {
        // One undecodable image must not sink the whole file; it stays as it was.
      }
      continue;
    }

    const parms = lookup(dict.get(PDFName.of('DecodeParms')));
    const predictor = parms instanceof PDFDict ? (numberOf(lookup(parms.get(PDFName.of('Predictor')))) ?? 1) : 1;
    if (predictor !== 1 && predictor < 10) continue; // TIFF predictor 2 is not handled

    try {
      await hooks.yieldToUi?.();
      let raw = await io.inflate(obj.contents);
      if (predictor >= 10) raw = unfilterPngRows(raw, width, height, channels);
      if (raw.length !== width * height * channels) continue;
      const jpeg = await io.encodeJpeg(raw, width, height, channels, opts);
      if (jpeg.bytes.length >= obj.contents.length) continue; // never make a file bigger

      const newDict = doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: jpeg.width,
        Height: jpeg.height,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'DCTDecode',
        Length: jpeg.bytes.length,
      });
      doc.context.assign(ref, PDFRawStream.of(newDict, jpeg.bytes));
      imagesProcessed++;
    } catch {
      // One undecodable image must not sink the whole file; it stays as it was.
      continue;
    }
  }

  return { bytes: await doc.save({ useObjectStreams: true }), imagesProcessed };
}
