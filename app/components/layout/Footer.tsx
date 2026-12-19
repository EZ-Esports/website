import Image from 'next/image';
import Link from 'next/link';
import { FOOTER_COLUMNS, FOOTER_LEGAL_LINKS, SITE_CONFIG } from '@/app/lib/constants';
import SocialLinks from '@/app/components/ui/SocialLinks';

const LINK_CLASS =
  'inline-flex items-center hover:text-accent transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50';

export default function Footer() {
  return (
    <footer className="bg-surface-sunken text-foreground-secondary">
      <div className="h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" aria-hidden="true" />
      <div className="container mx-auto max-w-6xl px-6 pt-10 pb-6">
        <div className="flex flex-col gap-8 lg:flex-row lg:justify-between lg:gap-16">
          {/* Brand and socials */}
          <div className="flex flex-col items-center gap-4 lg:items-start">
            <Image
              src="/images/logos/wordmark.png"
              alt={SITE_CONFIG.company}
              width={160}
              height={48}
              className="h-10 w-auto select-none"
              draggable={false}
            />
            <SocialLinks
              className="flex flex-wrap justify-center gap-2"
              iconClassName="w-10 h-10 rounded-full bg-surface-raised border border-line/80 flex items-center justify-center text-foreground-secondary hover:text-on-accent hover:border-transparent hover:bg-accent transition-colors duration-300"
            />
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-6 gap-y-6 sm:flex sm:justify-between lg:flex-1 lg:max-w-2xl"
          >
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h2 className="mb-2 text-xs font-bold uppercase tracking-widest text-accent">{column.title}</h2>
                <ul>
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className={`${LINK_CLASS} min-h-[44px] md:min-h-8 text-sm`}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-8 flex flex-col items-center gap-2 border-t border-line/60 pt-4 text-xs sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} EZ Esports. All rights reserved.</p>
          <ul className="flex gap-5">
            {FOOTER_LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={`${LINK_CLASS} min-h-[44px] md:min-h-8`}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* IP & Trademark disclaimer */}
        <p className="mt-2 text-center text-[11px] leading-relaxed text-foreground-muted text-balance sm:text-left">
          EZ Esports is a student-run, non-profit high-school league and is not
          affiliated with, endorsed by, or sponsored by any game publisher. All
          game titles, logos, artwork, and associated trademarks are property of
          their respective owners.
        </p>
      </div>
    </footer>
  );
}
