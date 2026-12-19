/**
 * Browser half of handbook PDF compression: Flate inflation via
 * DecompressionStream and JPEG encoding via canvas, plus the orchestration the
 * uploader calls. Loaded with a dynamic import when staff pick a file, so
 * pdf-lib never reaches the admin page's first load.
 */
import { formatBytes } from '@/app/lib/staff-resume';
import { HANDBOOK_MAX_BYTES } from '@/app/lib/handbook';
import {
  COMPRESSION_PASSES,
  WEB_JPEG_PASS,
  exceedsHandbookCap,
  recompressPdfImages,
  type EncodeOptions,
  type ImageIo,
} from '@/app/lib/handbook-compress';

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('JPEG encoding failed'))), 'image/jpeg', quality / 100),
  );
}

export const browserImageIo: ImageIo = {
  async inflate(data) {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  },

  async encodeJpeg(raw, width, height, channels, { quality, maxWidth }: EncodeOptions) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0, p = 0, q = 0; i < width * height; i++) {
      if (channels === 3) {
        rgba[q++] = raw[p++];
        rgba[q++] = raw[p++];
        rgba[q++] = raw[p++];
      } else {
        const g = raw[p++];
        rgba[q++] = g;
        rgba[q++] = g;
        rgba[q++] = g;
      }
      rgba[q++] = 255;
    }
    const source = makeCanvas(width, height);
    source.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);

    const outWidth = Math.min(width, maxWidth);
    const outHeight = Math.max(1, Math.round((height * outWidth) / width));
    const target = outWidth === width ? source : makeCanvas(outWidth, outHeight);
    if (target !== source) {
      const ctx = target.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, outWidth, outHeight);
    }
    const blob = await toJpegBlob(target, quality);
    // Release the big pixel buffers promptly; a handbook can hold several 20 MB bitmaps.
    source.width = source.height = 0;
    target.width = target.height = 0;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: outWidth, height: outHeight };
  },

  async reencodeJpeg(bytes, { quality, maxWidth }: EncodeOptions) {
    // imageOrientation 'none': a PDF image is never rotated by EXIF, so honouring it would turn the photo in the page.
    // colorSpaceConversion 'none': keep the raw sample values, because the PDF keeps the image's own colour space.
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/jpeg' }), {
      imageOrientation: 'none',
      colorSpaceConversion: 'none',
    });
    try {
      const outWidth = Math.min(bitmap.width, maxWidth);
      const outHeight = Math.max(1, Math.round((bitmap.height * outWidth) / bitmap.width));
      const canvas = makeCanvas(outWidth, outHeight);
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, outWidth, outHeight);
      const blob = await toJpegBlob(canvas, quality);
      canvas.width = canvas.height = 0;
      // A canvas always writes a 3-component JPEG, even from a gray source.
      return { bytes: new Uint8Array(await blob.arrayBuffer()), width: outWidth, height: outHeight, channels: 3 as const };
    } finally {
      bitmap.close();
    }
  },
};

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface PreparedHandbook {
  file: File;
  compressed: boolean;
  /** Size of the picked file, for a before/after message. */
  originalSize: number;
}

/**
 * Returns the file to upload. Every PDF gets the web JPEG pass (photos only);
 * a file over the server cap instead gets the Flate/JPEG passes, a second and
 * harsher one if needed. The result replaces the original only when it is
 * smaller (and fits the cap); otherwise the original bytes go up untouched.
 * Compression failing never blocks an upload that would have fit; otherwise the
 * error says what size it reached.
 */
export async function prepareHandbookFile(
  file: File,
  onStatus: (message: string) => void,
  io: ImageIo = browserImageIo,
): Promise<PreparedHandbook> {
  const overCap = exceedsHandbookCap(file.size);
  // Under the cap only the photos are touched; over it the raw-image passes run too, as they always have.
  const passes = overCap ? COMPRESSION_PASSES : [WEB_JPEG_PASS];

  const original = new Uint8Array(await file.arrayBuffer());
  let best: Uint8Array | null = null;

  for (let pass = 0; pass < passes.length; pass++) {
    onStatus(
      pass === 0
        ? `Compressing ${formatBytes(file.size)}…`
        : `Still ${formatBytes(best?.length ?? file.size)}, trying smaller images…`,
    );
    await nextTick();
    try {
      const { bytes, imagesProcessed } = await recompressPdfImages(original, passes[pass], io, {
        yieldToUi: nextTick,
        flate: overCap,
        jpeg: true,
      });
      // A re-saved file with no image changed is not worth swapping in when the original already fits.
      if (!overCap && imagesProcessed === 0) break;
      if (!best || bytes.length < best.length) best = bytes;
    } catch (err) {
      console.error('Handbook PDF compression failed', err);
      break;
    }
    if (!overCap || best.length <= HANDBOOK_MAX_BYTES) break;
  }

  if (best && best.length <= HANDBOOK_MAX_BYTES && best.length < file.size) {
    onStatus(`Compressed to ${formatBytes(best.length)} (was ${formatBytes(file.size)}), uploading…`);
    return {
      file: new File([best as BlobPart], file.name, { type: 'application/pdf' }),
      compressed: true,
      originalSize: file.size,
    };
  }
  if (file.size <= HANDBOOK_MAX_BYTES) return { file, compressed: false, originalSize: file.size };

  throw new Error(
    best
      ? `That PDF is still ${formatBytes(best.length)} after compression (limit ${formatBytes(HANDBOOK_MAX_BYTES)}). Re-export it with smaller or fewer images.`
      : `That PDF could not be compressed and is ${formatBytes(file.size)} (limit ${formatBytes(HANDBOOK_MAX_BYTES)}). Re-export it with smaller images.`,
  );
}
