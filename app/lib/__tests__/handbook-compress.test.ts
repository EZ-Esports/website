import { describe, it, expect, vi } from 'vitest';
import zlib from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream, PDFArray, type PDFRef } from 'pdf-lib';
import sharp from 'sharp';
import { PDFBool, PDFDict, PDFHexString, PDFNumber, PDFString } from 'pdf-lib';
import {
  WEB_JPEG_PASS,
  exceedsHandbookCap,
  inspectJpeg,
  MAX_JPEG_PIXELS,
  recompressPdfImages,
  unfilterPngRows,
  type EncodeOptions,
  type ImageIo,
} from '../handbook-compress';
import { prepareHandbookFile } from '../handbook-compress-browser';
import { HANDBOOK_MAX_BYTES, checkHandbookSelection, HANDBOOK_MAX_INPUT_BYTES } from '../handbook';

/** Node stand-in for the browser: real zlib, and a fake "JPEG" of a fixed small size. */
function fakeIo(jpegBytes = 4000): ImageIo & { encodeJpeg: ReturnType<typeof vi.fn> } {
  const encodeJpeg = vi.fn(async (_raw: Uint8Array, width: number, height: number) => ({
    bytes: new Uint8Array(jpegBytes).fill(7),
    width,
    height,
  }));
  return { inflate: async (d) => new Uint8Array(zlib.inflateSync(d)), encodeJpeg, reencodeJpeg: async () => { throw new Error('unused'); } };
}

/** Node stand-in for the browser's canvas JPEG path, using sharp (mozjpeg). */
const sharpIo: ImageIo = {
  inflate: async (d) => new Uint8Array(zlib.inflateSync(d)),
  encodeJpeg: async () => { throw new Error('unused'); },
  async reencodeJpeg(bytes, { quality, maxWidth }: EncodeOptions) {
    const gray = (await sharp(bytes).metadata()).channels === 1;
    const { data, info } = await sharp(bytes)
      .resize({ width: maxWidth, withoutEnlargement: true })
      .toColourspace(gray ? 'b-w' : 'srgb')
      .jpeg({ quality, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const { channels } = await sharp(data).metadata();
    return { bytes: new Uint8Array(data), width: info.width, height: info.height, channels: channels === 1 ? 1 : 3 };
  },
};

/** A photo-like image: smooth gradient plus noise, so JPEG compression has real work to do. */
async function photoJpeg(width: number, height: number, opts: { channels?: 1 | 3 | 4; quality?: number } = {}): Promise<Uint8Array> {
  const channels = opts.channels ?? 3;
  const raw = Buffer.alloc(width * height * 3);
  let seed = 99;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const v = ((x * (c + 1) + y * 2) % 256) + ((seed >> 16) % 48) - 24;
        raw[(y * width + x) * 3 + c] = Math.max(0, Math.min(255, v));
      }
    }
  }
  let img = sharp(raw, { raw: { width, height, channels: 3 } });
  if (channels === 1) img = img.toColourspace('b-w');
  if (channels === 4) img = img.toColourspace('cmyk');
  return new Uint8Array(await img.jpeg({ quality: opts.quality ?? 92 }).toBuffer());
}

interface PhotoPdfOptions {
  photos: Uint8Array[];
  text?: string;
  link?: string;
  tweak?: (doc: PDFDocument, imageIndex: number, dict: PDFDict, ref: PDFRef) => void;
}

async function buildPhotoPdf({ photos, text = 'Handbook text', link = 'https://example.com/rules', tweak }: PhotoPdfOptions) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont('Helvetica');
  const page = doc.addPage([612, 792]);
  page.drawText(text, { x: 40, y: 740, size: 14, font });
  for (let i = 0; i < photos.length; i++) {
    const image = await doc.embedJpg(photos[i]);
    page.drawImage(image, { x: 20, y: 20 + i * 5, width: 200, height: 130 });
    await image.embed();
    const imageDict = (doc.context.lookup(image.ref) as PDFRawStream).dict;
    tweak?.(doc, i, imageDict, image.ref);
  }
  const annot = doc.context.register(
    doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [40, 700, 200, 720],
      Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(link) },
    }),
  );
  page.node.set(PDFName.of('Annots'), doc.context.obj([annot]));
  return doc.save();
}

async function pageContents(bytes: Uint8Array): Promise<Uint8Array[]> {
  const doc = await PDFDocument.load(bytes);
  const out: Uint8Array[] = [];
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    const streams = contents instanceof PDFRawStream ? [contents] : [];
    for (const st of streams) out.push(st.contents);
  }
  return out;
}

async function linkUris(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const uris: string[] = [];
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const annot = annots!.lookup(i, PDFDict);
      const action = annot.lookup(PDFName.of('A'), PDFDict);
      const uri = action.get(PDFName.of('URI'));
      uris.push(uri instanceof PDFString || uri instanceof PDFHexString ? uri.decodeText() : '');
    }
  }
  return uris;
}

async function imageInfo(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const out: { filter: string; width: number; colorSpace: string }[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
      out.push({
        filter: obj.dict.get(PDFName.of('Filter'))?.toString() ?? '',
        width: Number(obj.dict.get(PDFName.of('Width'))?.toString()),
        colorSpace: obj.dict.get(PDFName.of('ColorSpace'))?.toString() ?? '',
      });
    }
  }
  return out;
}

function noise(length: number): Uint8Array {
  const out = new Uint8Array(length);
  let x = 12345;
  for (let i = 0; i < length; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = x >> 16;
  }
  return out;
}

interface ImageSpec {
  w: number;
  h: number;
  channels?: number;
  extra?: Record<string, unknown>;
  predictorRows?: boolean;
}

async function buildPdf(images: ImageSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const xobjects: Record<string, PDFRef> = {};
  images.forEach((spec, i) => {
    const channels = spec.channels ?? 3;
    const rowBytes = spec.w * channels;
    let raw = noise(rowBytes * spec.h);
    if (spec.predictorRows) {
      // PNG "None" filter rows: a leading 0 byte per row.
      const filtered = new Uint8Array((rowBytes + 1) * spec.h);
      for (let y = 0; y < spec.h; y++) filtered.set(raw.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
      raw = filtered;
    }
    const dict = doc.context.obj({
      Type: 'XObject',
      Subtype: 'Image',
      Width: spec.w,
      Height: spec.h,
      ColorSpace: channels === 3 ? 'DeviceRGB' : 'DeviceGray',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
      ...(spec.predictorRows ? { DecodeParms: { Predictor: 15, Colors: channels, Columns: spec.w } } : {}),
      ...spec.extra,
    });
    const stream = PDFRawStream.of(dict, zlib.deflateSync(raw, { level: 0 }));
    xobjects[`Im${i}`] = doc.context.register(stream);
  });
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: xobjects }));
  return doc.save();
}

async function imageFilters(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const out: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
      out.push(obj.dict.get(PDFName.of('Filter'))?.toString() ?? '');
    }
  }
  return out;
}

/** Forward PNG filter (the encoder side), so the test round-trips every filter type. */
function filterPngRows(img: Uint8Array, width: number, height: number, bpp: number, types: number[]): Uint8Array {
  const stride = width * bpp;
  const out = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const type = types[y % types.length];
    out[y * (stride + 1)] = type;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[y * stride + x - bpp] : 0;
      const b = y > 0 ? img[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? img[(y - 1) * stride + x - bpp] : 0;
      let predicted = 0;
      if (type === 1) predicted = a;
      else if (type === 2) predicted = b;
      else if (type === 3) predicted = (a + b) >> 1;
      else if (type === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * (stride + 1) + 1 + x] = (img[y * stride + x] - predicted) & 255;
    }
  }
  return out;
}

describe('unfilterPngRows', () => {
  it('round-trips None, Sub, Up, Average and Paeth filtered rows (RGB and gray)', () => {
    for (const bpp of [1, 3]) {
      const width = 9;
      const height = 10;
      const img = noise(width * height * bpp);
      const filtered = filterPngRows(img, width, height, bpp, [0, 1, 2, 3, 4]);
      expect(Array.from(unfilterPngRows(filtered, width, height, bpp))).toEqual(Array.from(img));
    }
  });

  it('rejects truncated data and unknown filter types', () => {
    expect(() => unfilterPngRows(new Uint8Array(3), 2, 2, 1)).toThrow();
    expect(() => unfilterPngRows(new Uint8Array([9, 1, 2]), 2, 1, 1)).toThrow();
  });
});

describe('recompressPdfImages', () => {
  it('re-encodes a large raw RGB image: smaller, still a valid PDF with the same page count', async () => {
    const original = await buildPdf([{ w: 300, h: 300 }]);
    const io = fakeIo();
    const { bytes, imagesProcessed } = await recompressPdfImages(original, { quality: 75, maxWidth: 1280 }, io);

    expect(imagesProcessed).toBe(1);
    expect(bytes.length).toBeLessThan(original.length / 10);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect(await imageFilters(bytes)).toEqual(['/DCTDecode']);
    // The encoder received the inflated pixels.
    expect(io.encodeJpeg.mock.calls[0][0].length).toBe(300 * 300 * 3);
  });

  it('unfilters PNG-predictor images before encoding and handles gray', async () => {
    const original = await buildPdf([
      { w: 400, h: 300, predictorRows: true },
      { w: 600, h: 300, channels: 1 },
    ]);
    const io = fakeIo();
    const { imagesProcessed } = await recompressPdfImages(original, { quality: 75, maxWidth: 1280 }, io);
    expect(imagesProcessed).toBe(2);
    const sizes = io.encodeJpeg.mock.calls.map((c) => c[0].length).sort((a, b) => a - b);
    expect(sizes).toEqual([600 * 300, 400 * 300 * 3]);
  });

  it('leaves small images, soft-masked images, Decode-remapped images and unknown encodings alone', async () => {
    const original = await buildPdf([
      { w: 20, h: 20 },
      { w: 300, h: 300, extra: { Decode: [1, 0, 1, 0, 1, 0] } },
      { w: 300, h: 300, extra: { BitsPerComponent: 16 } },
      { w: 300, h: 300, extra: { ColorSpace: 'DeviceCMYK' } },
    ]);
    const io = fakeIo();
    const { bytes, imagesProcessed } = await recompressPdfImages(original, { quality: 75, maxWidth: 1280 }, io);
    expect(imagesProcessed).toBe(0);
    expect(io.encodeJpeg).not.toHaveBeenCalled();
    expect(await imageFilters(bytes)).toEqual(['/FlateDecode', '/FlateDecode', '/FlateDecode', '/FlateDecode']);
  });

  it('keeps an image whose re-encoding would not be smaller, and survives an encoder failure', async () => {
    const original = await buildPdf([{ w: 300, h: 300 }]);
    const bigger = fakeIo(10_000_000);
    expect((await recompressPdfImages(original, { quality: 75, maxWidth: 1280 }, bigger)).imagesProcessed).toBe(0);

    const failing: ImageIo = { inflate: async (d) => new Uint8Array(zlib.inflateSync(d)), encodeJpeg: async () => { throw new Error('boom'); }, reencodeJpeg: async () => { throw new Error('unused'); } };
    const result = await recompressPdfImages(original, { quality: 75, maxWidth: 1280 }, failing);
    expect(result.imagesProcessed).toBe(0);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
  });

  it('handles ICCBased colour spaces by their component count', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    const profile = doc.context.register(PDFRawStream.of(doc.context.obj({ N: 3 }), new Uint8Array(10)));
    const raw = noise(300 * 300 * 3);
    const dict = doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: 300, Height: 300, BitsPerComponent: 8, Filter: 'FlateDecode' });
    dict.set(PDFName.of('ColorSpace'), PDFArray.withContext(doc.context));
    (dict.get(PDFName.of('ColorSpace')) as PDFArray).push(PDFName.of('ICCBased'));
    (dict.get(PDFName.of('ColorSpace')) as PDFArray).push(profile);
    const img = doc.context.register(PDFRawStream.of(dict, zlib.deflateSync(raw, { level: 0 })));
    page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Im0: img } }));
    const io = fakeIo();
    const { imagesProcessed } = await recompressPdfImages(await doc.save(), { quality: 75, maxWidth: 1280 }, io);
    expect(imagesProcessed).toBe(1);
  });
});

describe('thresholds and preparation', () => {
  it('only needs the cap passes for files over the server cap', () => {
    expect(exceedsHandbookCap(HANDBOOK_MAX_BYTES)).toBe(false);
    expect(exceedsHandbookCap(HANDBOOK_MAX_BYTES + 1)).toBe(true);
  });

  it('accepts big picks up to 50 MB and rejects non-PDFs and oversize input', () => {
    expect(checkHandbookSelection({ name: 'h.pdf', size: 20 * 1024 * 1024, type: 'application/pdf' })).toBeNull();
    expect(checkHandbookSelection({ name: 'h.pdf', size: HANDBOOK_MAX_INPUT_BYTES + 1, type: 'application/pdf' })).toMatch(/50 MB/);
    expect(checkHandbookSelection({ name: 'h.png', size: 10, type: 'image/png' })).toMatch(/PDF/);
  });

  it('passes small files through untouched and shrinks a big one, reporting status', async () => {
    const small = new File([new Uint8Array(1000)], 'a.pdf', { type: 'application/pdf' });
    expect((await prepareHandbookFile(small, () => {})).compressed).toBe(false);

    // Several incompressible images push the file over the 4 MB cap.
    const pdf = await buildPdf(Array.from({ length: 3 }, () => ({ w: 700, h: 700 })));
    expect(pdf.length).toBeGreaterThan(HANDBOOK_MAX_BYTES);
    const status: string[] = [];
    const out = await prepareHandbookFile(new File([pdf as BlobPart], 'big.pdf', { type: 'application/pdf' }), (m) => status.push(m), fakeIo());
    expect(out.compressed).toBe(true);
    expect(out.file.size).toBeLessThanOrEqual(HANDBOOK_MAX_BYTES);
    expect(out.file.name).toBe('big.pdf');
    expect(status[0]).toMatch(/^Compressing /);
    expect(status.at(-1)).toMatch(/^Compressed to .*uploading/);
  });

  it('tries a second pass, then errors with the reached size when still over the cap', async () => {
    const pdf = await buildPdf(Array.from({ length: 3 }, () => ({ w: 700, h: 700 })));
    const status: string[] = [];
    // Every "JPEG" is 2 MB, so three images stay over 4 MB in both passes.
    await expect(
      prepareHandbookFile(new File([pdf as BlobPart], 'big.pdf', { type: 'application/pdf' }), (m) => status.push(m), fakeIo(2_000_000)),
    ).rejects.toThrow(/still .* MB after compression/);
    expect(status.some((m) => m.startsWith('Still '))).toBe(true);
  });
});

describe('JPEG recompression (web pass)', () => {
  const opts = WEB_JPEG_PASS;

  it('uses quality 70 at 1100 px', () => {
    expect(opts).toEqual({ quality: 70, maxWidth: 1100 });
  });

  it('shrinks 1280 px photos, keeps page count, text and link annotations', async () => {
    const photos = [await photoJpeg(1280, 853), await photoJpeg(1280, 853)];
    const original = await buildPhotoPdf({ photos });
    const result = await recompressPdfImages(original, opts, sharpIo, { jpeg: true, flate: false });

    expect(result.imagesProcessed).toBe(2);
    expect(result.bytes.length).toBeLessThan(original.length * 0.9);
    const info = await imageInfo(result.bytes);
    expect(info.map((i) => i.filter)).toEqual(['/DCTDecode', '/DCTDecode']);
    expect(info.every((i) => i.width === 1100)).toBe(true);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
    expect(await linkUris(result.bytes)).toEqual(['https://example.com/rules']);
    // The page's drawing instructions (its text) are untouched.
    expect((await pageContents(result.bytes)).map((c) => Buffer.from(c).toString('latin1'))).toEqual(
      (await pageContents(original)).map((c) => Buffer.from(c).toString('latin1')),
    );
  });

  it('never enlarges an image narrower than maxWidth', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(900, 600)] });
    const { bytes } = await recompressPdfImages(original, opts, sharpIo, { jpeg: true, flate: false });
    expect((await imageInfo(bytes)).every((i) => i.width <= 900)).toBe(true);
  });

  it('leaves a PDF with only small images untouched', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(120, 80)] });
    const result = await recompressPdfImages(original, opts, sharpIo, { jpeg: true, flate: false });
    expect(result.imagesProcessed).toBe(0);
    expect((await imageInfo(result.bytes))[0].width).toBe(120);
  });

  it('does not touch JPEGs unless asked (existing callers keep their behaviour)', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853)] });
    expect((await recompressPdfImages(original, opts, sharpIo)).imagesProcessed).toBe(0);
  });

  it('skips CMYK, masked and Decode-remapped JPEGs', async () => {
    const cmyk = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853, { channels: 4 })] });
    expect((await imageInfo(cmyk))[0].colorSpace).toBe('/DeviceCMYK');
    expect((await recompressPdfImages(cmyk, opts, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);

    const photo = await photoJpeg(1280, 853);
    for (const key of ['SMask', 'Mask', 'Decode', 'ImageMask']) {
      const pdf = await buildPhotoPdf({
        photos: [photo],
        tweak: (doc, _i, dict) => {
          dict.set(PDFName.of(key), key === 'SMask' ? doc.context.register(doc.context.obj({})) : (key === 'ImageMask' ? PDFBool.True : doc.context.obj([1, 0, 1, 0, 1, 0])));
        },
      });
      expect((await recompressPdfImages(pdf, opts, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);
    }
  });

  it('leaves a gray JPEG alone (a canvas cannot write one, and it may be another image\'s soft mask)', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853, { channels: 1 })] });
    expect((await imageInfo(original))[0].colorSpace).toBe('/DeviceGray');
    const { bytes, imagesProcessed } = await recompressPdfImages(original, opts, sharpIo, { jpeg: true });
    expect(imagesProcessed).toBe(0);
    expect((await imageInfo(bytes))[0]).toMatchObject({ colorSpace: '/DeviceGray', width: 1280 });
  });

  it('discards a result whose channel count differs from the source', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853)] });
    const gray: ImageIo = { ...sharpIo, reencodeJpeg: async (b, o) => ({ ...(await sharpIo.reencodeJpeg(b, o)), channels: 1 }) };
    expect((await recompressPdfImages(original, opts, gray, { jpeg: true })).imagesProcessed).toBe(0);
  });

  it('never touches an image that another object uses as its SMask or Mask', async () => {
    const photos = [await photoJpeg(1280, 853), await photoJpeg(1280, 853)];
    for (const key of ['SMask', 'Mask']) {
      const original = await buildPhotoPdf({
        photos,
        tweak: (doc, i, _dict, ref) => {
          if (i !== 1) return;
          // A small image (below the size floor, so not itself a candidate) that points at image 1.
          const referrer = doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 });
          referrer.set(PDFName.of(key), ref);
          doc.context.register(PDFRawStream.of(referrer, new Uint8Array(1)));
        },
      });
      const { bytes, imagesProcessed } = await recompressPdfImages(original, opts, sharpIo, { jpeg: true });
      expect(imagesProcessed).toBe(1);
      const widths = (await imageInfo(bytes)).filter((i) => i.filter === '/DCTDecode').map((i) => i.width).sort();
      expect(widths).toEqual([1100, 1280]);
    }
  });

  it('drops DecodeParms from a re-encoded image but skips one that sets ColorTransform', async () => {
    const photo = await photoJpeg(1280, 853);
    const benign = await buildPhotoPdf({
      photos: [photo],
      tweak: (doc, _i, dict) => dict.set(PDFName.of('DecodeParms'), doc.context.obj({ Columns: 1 })),
    });
    const done = await recompressPdfImages(benign, opts, sharpIo, { jpeg: true });
    expect(done.imagesProcessed).toBe(1);
    const reloaded = await PDFDocument.load(done.bytes);
    for (const [, obj] of reloaded.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
        expect(obj.dict.has(PDFName.of('DecodeParms'))).toBe(false);
      }
    }

    const transformed = await buildPhotoPdf({
      photos: [photo],
      tweak: (doc, _i, dict) => dict.set(PDFName.of('DecodeParms'), doc.context.obj({ ColorTransform: 0 })),
    });
    expect((await recompressPdfImages(transformed, opts, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);
  });

  it('skips a JPEG whose component count does not match its colour space', async () => {
    // Four components (CMYK) declared as DeviceRGB.
    const mislabelled = await buildPhotoPdf({
      photos: [await photoJpeg(1280, 853, { channels: 4 })],
      tweak: (_doc, _i, dict) => dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB')),
    });
    expect((await recompressPdfImages(mislabelled, opts, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);
  });

  it('does not degrade an already-recompressed file again for a tiny gain', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853), await photoJpeg(1280, 853)] });
    const once = await recompressPdfImages(original, opts, sharpIo, { jpeg: true });
    expect(once.imagesProcessed).toBe(2);
    const twice = await recompressPdfImages(once.bytes, opts, sharpIo, { jpeg: true });
    expect(twice.imagesProcessed).toBe(0);
  });

  it('keeps an image when the re-encode saves less than 10 percent', async () => {
    const photo = await photoJpeg(1280, 853);
    const original = await buildPhotoPdf({ photos: [photo] });
    const barely: ImageIo = {
      ...sharpIo,
      reencodeJpeg: async () => ({ bytes: new Uint8Array(Math.floor(photo.length * 0.95)), width: 1100, height: 733, channels: 3 }),
    };
    expect((await recompressPdfImages(original, opts, barely, { jpeg: true })).imagesProcessed).toBe(0);
    const worthIt: ImageIo = { ...barely, reencodeJpeg: async () => ({ bytes: new Uint8Array(Math.floor(photo.length * 0.8)), width: 1100, height: 733, channels: 3 }) };
    expect((await recompressPdfImages(original, opts, worthIt, { jpeg: true })).imagesProcessed).toBe(1);
  });

  it('skips a JPEG whose declared size would be too many pixels to decode safely', async () => {
    const reencodeJpeg = vi.fn(sharpIo.reencodeJpeg);
    const original = await buildPhotoPdf({
      photos: [await photoJpeg(1280, 853)],
      tweak: (_doc, _i, dict) => {
        dict.set(PDFName.of('Width'), PDFNumber.of(8000));
        dict.set(PDFName.of('Height'), PDFNumber.of(Math.floor(MAX_JPEG_PIXELS / 8000) + 1));
      },
    });
    const result = await recompressPdfImages(original, opts, { ...sharpIo, reencodeJpeg }, { jpeg: true });
    expect(result.imagesProcessed).toBe(0);
    expect(reencodeJpeg).not.toHaveBeenCalled();
  });

  it('inspects the JPEG frame header and Adobe marker', async () => {
    expect(inspectJpeg(await photoJpeg(64, 48))).toMatchObject({ precision: 8, components: 3, adobeTransform: null });
    expect(inspectJpeg(await photoJpeg(64, 48, { channels: 1 }))?.components).toBe(1);
    expect(inspectJpeg(await photoJpeg(64, 48, { channels: 4 }))?.components).toBe(4);
    expect(inspectJpeg(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull();
    expect(inspectJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBeNull();
    // SOI, APP14 "Adobe" with transform 0, then a 3-component 8-bit frame header.
    const adobe = [0xff, 0xee, 0, 14, 0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 0];
    const sof = [0xff, 0xc0, 0, 17, 8, 0, 8, 0, 8, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0];
    expect(inspectJpeg(new Uint8Array([0xff, 0xd8, ...adobe, ...sof]))).toMatchObject({ components: 3, adobeTransform: 0 });
  });

  it('skips a JPEG with an Adobe colour transform other than YCbCr', async () => {
    const photo = await photoJpeg(1280, 853);
    // Splice an Adobe APP14 marker (transform 0 = stored as RGB) right after SOI.
    const adobe = new Uint8Array([0xff, 0xee, 0, 14, 0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 0]);
    const spliced = new Uint8Array(photo.length + adobe.length);
    spliced.set(photo.subarray(0, 2), 0);
    spliced.set(adobe, 2);
    spliced.set(photo.subarray(2), 2 + adobe.length);
    const original = await buildPhotoPdf({ photos: [spliced] });
    expect((await recompressPdfImages(original, opts, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);
  });

  it('keeps an image whose re-encoding is not smaller, and survives a decoder failure', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853, { quality: 40 })] });
    const hard: EncodeOptions = { quality: 100, maxWidth: 1280 };
    expect((await recompressPdfImages(original, hard, sharpIo, { jpeg: true })).imagesProcessed).toBe(0);

    const failing: ImageIo = { ...sharpIo, reencodeJpeg: async () => { throw new Error('decode failed'); } };
    const result = await recompressPdfImages(original, opts, failing, { jpeg: true });
    expect(result.imagesProcessed).toBe(0);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
  });

  it('prepareHandbookFile shrinks an under-cap photo PDF, and returns the original when nothing shrinks', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853), await photoJpeg(1280, 853)] });
    expect(original.length).toBeLessThan(HANDBOOK_MAX_BYTES);
    const status: string[] = [];
    const out = await prepareHandbookFile(new File([original as BlobPart], 'h.pdf', { type: 'application/pdf' }), (m) => status.push(m), sharpIo);
    expect(out.compressed).toBe(true);
    expect(out.file.size).toBeLessThan(original.length);
    expect(out.originalSize).toBe(original.length);
    expect(status.at(-1)).toMatch(/^Compressed to .* \(was .*\), uploading/);

    const smallPhotos = await buildPhotoPdf({ photos: [await photoJpeg(120, 80)] });
    const same = await prepareHandbookFile(new File([smallPhotos as BlobPart], 'h.pdf', { type: 'application/pdf' }), () => {}, sharpIo);
    expect(same.compressed).toBe(false);
    expect(same.file.size).toBe(smallPhotos.length);
  });

  it('still uploads the original when the optimiser throws on an under-cap file', async () => {
    const original = await buildPhotoPdf({ photos: [await photoJpeg(1280, 853)] });
    const failing: ImageIo = { ...sharpIo, reencodeJpeg: async () => { throw new Error('boom'); } };
    const out = await prepareHandbookFile(new File([original as BlobPart], 'h.pdf', { type: 'application/pdf' }), () => {}, failing);
    expect(out.compressed).toBe(false);
    expect(out.file.size).toBe(original.length);
  });
});
