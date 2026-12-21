import Image from 'next/image';
import { photoSrc, type SponsorPhoto } from './photos';
import { PHOTO_FILES, PHOTO_WIDTHS, type PhotoWidth } from './photo-files';

interface SponsorPhotoImageProps {
  photo: SponsorPhoto;
  /**
   * Which pre-sized file to load: 640 for tiles and cards. Omit it for large
   * or full-bleed slots and pass `sizes` instead: the browser then picks the
   * 640 or 1280 file itself, so phones get the small one.
   */
  width?: PhotoWidth;
  /** With no `width`: how wide the slot is shown, as for any `sizes` attribute. */
  sizes?: string;
  /** Fill the positioned parent (full-bleed backgrounds) instead of sizing from the photo. */
  fill?: boolean;
  /** Decorative uses (backgrounds, a card whose link text says it all) get empty alt text. */
  decorative?: boolean;
  className?: string;
}

/** Real pixel width of a derivative: a source narrower than 1280 was never enlarged. */
function derivativeWidth(photo: SponsorPhoto, width: PhotoWidth): number {
  const source = PHOTO_FILES.find((f) => f.slug === photo.slug);
  return Math.min(width, source?.width ?? width);
}

/**
 * A /sponsors photo. Never a Vercel image transformation (see `photos.ts`):
 * a fixed-width slot is a `next/image` with `unoptimized`, and a responsive
 * slot is a plain `<img srcset>` over the same pre-sized files, which
 * `next/image` can't express without its optimizer. Lazy by default, as
 * every photo on the page is below the first screen.
 */
export default function SponsorPhotoImage({ photo, width, sizes, fill, decorative, className }: SponsorPhotoImageProps) {
  const alt = decorative ? '' : photo.alt;

  if (!width) {
    const srcSet = PHOTO_WIDTHS.map((w) => `${photoSrc(photo, w)} ${derivativeWidth(photo, w)}w`).join(', ');
    const large = derivativeWidth(photo, 1280);
    return (
      // eslint-disable-next-line @next/next/no-img-element -- next/image can only do srcset through /_next/image, which this page must not use (incident 19); these files are already pre-sized.
      <img
        src={photoSrc(photo, 1280)}
        srcSet={srcSet}
        sizes={sizes ?? '100vw'}
        alt={alt}
        width={large}
        height={Math.round(large / photo.aspectRatio)}
        loading="lazy"
        decoding="async"
        className={fill ? `absolute inset-0 h-full w-full ${className ?? ''}` : className}
      />
    );
  }

  const src = photoSrc(photo, width);
  if (fill) {
    return <Image src={src} alt={alt} fill unoptimized loading="lazy" decoding="async" className={className} />;
  }
  const w = derivativeWidth(photo, width);
  return (
    <Image
      src={src}
      alt={alt}
      width={w}
      height={Math.round(w / photo.aspectRatio)}
      unoptimized
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}
