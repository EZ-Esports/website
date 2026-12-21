import Image from 'next/image';
import { photoSrc, type SponsorPhoto } from './photos';
import type { PhotoWidth } from './photo-files';

interface SponsorPhotoImageProps {
  photo: SponsorPhoto;
  /** Which pre-sized file to load: 640 for tiles and cards, 1280 for large or full-bleed slots. */
  width: PhotoWidth;
  /** Fill the positioned parent (full-bleed backgrounds) instead of sizing from the photo. */
  fill?: boolean;
  /** Decorative backgrounds pass true and get empty alt text. */
  decorative?: boolean;
  className?: string;
}

/**
 * A /sponsors photo, always `unoptimized`: the file is already the right
 * size, so it is served as is and never becomes a Vercel image
 * transformation (see `photos.ts`). Lazy by default, as every photo on the
 * page is below the first screen.
 */
export default function SponsorPhotoImage({ photo, width, fill, decorative, className }: SponsorPhotoImageProps) {
  const src = photoSrc(photo, width);
  const alt = decorative ? '' : photo.alt;
  if (fill) {
    return <Image src={src} alt={alt} fill unoptimized loading="lazy" decoding="async" className={className} />;
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={Math.round(width / photo.aspectRatio)}
      unoptimized
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}
