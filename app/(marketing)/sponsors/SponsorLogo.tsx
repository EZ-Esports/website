import Image from 'next/image';
import { resolveSponsorLogo } from '@/app/lib/sponsor-logos';
import { cx } from '@/app/lib/cx';

interface SponsorLogoProps {
  name: string;
  logoUrl: string | null;
  /** Base height in rem; bundled logos scale from it by their own `scale`. */
  height?: number;
  className?: string;
}

/**
 * One sponsor's logo: the uploaded image if there is one, else the bundled
 * single-colour logo drawn in the current text colour, else the name as text.
 * Each form carries the sponsor's name for assistive tech exactly once.
 */
export default function SponsorLogo({ name, logoUrl, height = 2, className }: SponsorLogoProps) {
  const logo = resolveSponsorLogo({ name, logoUrl });

  if (logo.kind === 'uploaded') {
    return (
      <Image
        src={logo.src}
        alt={`${name} logo`}
        width={130}
        height={40}
        sizes="130px"
        unoptimized
        className={cx('h-8 w-auto object-contain opacity-90', className)}
      />
    );
  }

  if (logo.kind === 'local') {
    const h = height * (logo.scale ?? 1);
    return (
      <span className={cx('inline-flex items-center gap-2.5', className)} role="img" aria-label={`${name} logo`}>
        <span
          aria-hidden="true"
          className="block shrink-0 bg-current"
          style={{
            height: `${h}rem`,
            width: `${h * logo.aspectRatio}rem`,
            maskImage: `url(${logo.src})`,
            WebkitMaskImage: `url(${logo.src})`,
            maskSize: 'contain',
            WebkitMaskSize: 'contain',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center',
            WebkitMaskPosition: 'center',
          }}
        />
        {logo.withName && (
          <span aria-hidden="true" className="whitespace-nowrap text-xl font-black tracking-tight">
            {name}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={cx('whitespace-nowrap text-base font-black uppercase tracking-wide', className)}>{name}</span>
  );
}
