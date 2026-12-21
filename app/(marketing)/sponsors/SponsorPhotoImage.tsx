'use client';

import Image, { type ImageLoader } from 'next/image';
import { PHOTO_DIR, type SponsorPhoto } from './photos';
import { PHOTO_FILES } from './photo-files';

interface SponsorPhotoImageProps {
  photo: SponsorPhoto;
  /** How wide the slot is shown, as for any `sizes` attribute; `next/image` builds the srcset from it. */
  sizes: string;
  /** Fill the positioned parent (full-bleed backgrounds) instead of sizing from the photo. */
  fill?: boolean;
  /** Decorative backgrounds get empty alt text. */
  decorative?: boolean;
  className?: string;
}

/**
 * Maps each width `next/image` asks for onto one of the two pre-sized files,
 * so the srcset is built in but every URL is a plain static file: no
 * Next image-optimizer URL, so no Vercel transformation (see `photos.ts`).
 */
const pickPreSized: ImageLoader = ({ src, width }) => `${src}-${width <= 640 ? 640 : 1280}.webp`;

/** A /sponsors photo, lazy by default: every photo on the page is below the first screen. */
export default function SponsorPhotoImage({ photo, sizes, fill, decorative, className }: SponsorPhotoImageProps) {
  const base = `${PHOTO_DIR}/${photo.slug}`;
  const alt = decorative ? '' : photo.alt;
  if (fill) {
    return <Image loader={pickPreSized} src={base} alt={alt} fill sizes={sizes} className={className} />;
  }
  // Intrinsic size of the large file (a source narrower than 1280 px was never enlarged).
  const source = PHOTO_FILES.find((f) => f.slug === photo.slug);
  const width = Math.min(1280, source?.width ?? 1280);
  return (
    <Image
      loader={pickPreSized}
      src={base}
      alt={alt}
      width={width}
      height={Math.round(width / photo.aspectRatio)}
      sizes={sizes}
      className={className}
    />
  );
}
