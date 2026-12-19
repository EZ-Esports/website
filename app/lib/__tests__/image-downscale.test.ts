import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { ImageInputError, downscaleForDisplay, isAnimatedPng } from '@/app/lib/image-thumbnail';

async function noisy(width: number, height: number, format: 'jpeg' | 'png' | 'webp', channels: 3 | 4 = 4) {
  const raw = Buffer.alloc(width * height * channels);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  if (channels === 4) for (let i = 3; i < raw.length; i += 4) raw[i] = 200;
  const img = sharp(raw, { raw: { width, height, channels } });
  return format === 'jpeg' ? img.removeAlpha().jpeg().toBuffer() : format === 'png' ? img.png().toBuffer() : img.webp().toBuffer();
}

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  let c = ~0;
  for (const b of body) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(~c >>> 0);
  return Buffer.concat([len, body, crc]);
}

describe('downscaleForDisplay', () => {
  it.each([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
  ] as const)('shrinks a large %s and keeps its format', async (format, mime) => {
    const input = await noisy(1000, 500, format);
    const out = await downscaleForDisplay(input, { maxEdge: 320 });
    expect(out.changed).toBe(true);
    expect(out.mime).toBe(mime);
    expect(out.buffer.length).toBeLessThan(input.length);
    const meta = await sharp(out.buffer).metadata();
    expect(meta.format).toBe(format);
    expect([meta.width, meta.height]).toEqual([320, 160]);
    expect([out.width, out.height]).toEqual([320, 160]);
  });

  it('keeps PNG transparency', async () => {
    const out = await downscaleForDisplay(await noisy(800, 800, 'png'), { maxEdge: 320 });
    const { data, info } = await sharp(out.buffer).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    expect(data[3]).toBeLessThan(255);
  });

  it('returns the original bytes when the image is already within the max edge', async () => {
    const input = await noisy(320, 200, 'png');
    const out = await downscaleForDisplay(input, { maxEdge: 320 });
    expect(out.changed).toBe(false);
    expect(out.unchangedReason).toBe('within-max-edge');
    expect(out.buffer.equals(input)).toBe(true);
    expect([out.width, out.height]).toEqual([320, 200]);
  });

  it('never enlarges', async () => {
    const out = await downscaleForDisplay(await noisy(100, 100, 'jpeg', 3), { maxEdge: 320 });
    expect(out.changed).toBe(false);
  });

  it('returns a GIF untouched, even a large one', async () => {
    const gif = await sharp(await noisy(900, 900, 'jpeg', 3)).gif().toBuffer();
    const out = await downscaleForDisplay(gif, { maxEdge: 320 });
    expect(out.changed).toBe(false);
    expect(out.unchangedReason).toBe('animated');
    expect(out.mime).toBe('image/gif');
    expect(out.buffer.equals(gif)).toBe(true);
  });

  it('returns the original when re-encoding would not be smaller', async () => {
    // 256-colour noise as an 8-bit palette PNG is 1 byte/pixel; the resized truecolor
    // lossless re-encode blends colours and needs about 3, so it is always larger.
    const w = 400;
    const raw = Buffer.alloc(w * w * 3);
    for (let p = 0; p < w * w; p++) {
      const c = (p * 2654435761) >>> 24;
      raw[p * 3] = c;
      raw[p * 3 + 1] = (c * 7) & 255;
      raw[p * 3 + 2] = (c * 13) & 255;
    }
    const input = await sharp(raw, { raw: { width: w, height: w, channels: 3 } })
      .png({ palette: true, colours: 256, compressionLevel: 9, effort: 10 })
      .toBuffer();
    const out = await downscaleForDisplay(input, { maxEdge: 300 });
    expect(out.changed).toBe(false);
    expect(out.unchangedReason).toBe('not-smaller');
    expect(out.buffer.equals(input)).toBe(true);
  });

  it('returns an animated PNG (acTL before IDAT) untouched', async () => {
    const png = await noisy(900, 900, 'png');
    const acTL = Buffer.concat([chunk('acTL', Buffer.from([0, 0, 0, 2, 0, 0, 0, 0]))]);
    // Insert right after IHDR (8-byte signature + 25-byte IHDR chunk).
    const apng = Buffer.concat([png.subarray(0, 33), acTL, png.subarray(33)]);
    const out = await downscaleForDisplay(apng, { maxEdge: 320 });
    expect(out.changed).toBe(false);
    expect(out.unchangedReason).toBe('animated');
    expect(out.buffer.equals(apng)).toBe(true);
    expect(isAnimatedPng(png)).toBe(false);
  });

  it('tolerates a lightly truncated JPEG but still rejects undecodable input', async () => {
    const jpg = await noisy(900, 900, 'jpeg', 3);
    const lightly = jpg.subarray(0, jpg.length - 40);
    const out = await downscaleForDisplay(lightly, { maxEdge: 320 });
    expect(out.changed).toBe(true);
    // Header only: nothing to decode.
    await expect(downscaleForDisplay(jpg.subarray(0, 20), { maxEdge: 320 })).rejects.toThrow();
  });

  it('applies EXIF orientation so a rotated photo is not stored sideways', async () => {
    // 600x300 stored with orientation 6 displays as 300x600.
    const input = await sharp(await noisy(600, 300, 'jpeg', 3)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const out = await downscaleForDisplay(input, { maxEdge: 200 });
    expect(out.changed).toBe(true);
    const meta = await sharp(out.buffer).metadata();
    expect([meta.width, meta.height]).toEqual([100, 200]);
    expect(meta.orientation ?? 1).toBe(1);
  });

  it('rejects unsupported and non-image input with ImageInputError', async () => {
    await expect(downscaleForDisplay(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), { maxEdge: 320 })).rejects.toBeInstanceOf(
      ImageInputError,
    );
    await expect(downscaleForDisplay(Buffer.from('hello'), { maxEdge: 320 })).rejects.toBeInstanceOf(ImageInputError);
  });
});
