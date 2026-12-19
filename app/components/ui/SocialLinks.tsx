import Link from 'next/link';
import { SiDiscord, SiInstagram, SiX, SiYoutube, SiTwitch, SiLinkedin } from 'react-icons/si';
import type { IconType } from 'react-icons';
import { SOCIAL_LINKS } from '@/app/lib/constants';
import type { SocialLink } from '@/app/types';

const PLATFORM_ICONS: Record<SocialLink['platform'], IconType> = {
  discord: SiDiscord,
  instagram: SiInstagram,
  twitter: SiX,
  youtube: SiYoutube,
  twitch: SiTwitch,
  linkedin: SiLinkedin,
};

interface SocialLinksProps {
  className?: string;
  iconClassName?: string;
}

export default function SocialLinks({ className, iconClassName }: SocialLinksProps) {
  const iconStyles =
    iconClassName ??
    'w-10 h-10 rounded-full bg-surface-raised border border-line/80 flex items-center justify-center text-foreground-secondary hover:text-on-accent hover:border-transparent hover:bg-accent hover:scale-110 hover:shadow-lg hover:shadow-accent/20 transition-all duration-300';

  return (
    <div className={className ?? 'flex flex-wrap justify-center items-center gap-2 sm:gap-4'}>
      {SOCIAL_LINKS.map((social) => {
        const Icon = PLATFORM_ICONS[social.platform];
        return (
          <Link
            key={social.platform}
            href={social.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${social.label} (opens in new tab)`}
            className="focus:outline-none focus:ring-2 focus:ring-accent/50 focus:ring-offset-2 focus:ring-offset-surface-sunken rounded-full"
          >
            <div className={iconStyles}>
              <Icon className="w-4.5 h-4.5" aria-hidden />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
