import type { IconType } from 'react-icons';
import { SiDiscord, SiInstagram, SiLinkedin } from 'react-icons/si';
import { ROUTES, SOCIAL_LINKS } from '@/app/lib/constants';
import type { SocialLink } from '@/app/types';

export const CONTACT_EMAIL = 'info@ezesports.org';

export const socialUrl = (platform: SocialLink['platform']): string =>
  SOCIAL_LINKS.find((link) => link.platform === platform)!.url;

export interface ContactLink {
  label: string;
  href: string;
  external?: boolean;
  /** Brand icon shown before the label. */
  icon?: IconType;
}

export interface ContactTopic {
  id: string;
  /** Picker tile text. */
  label: string;
  hint: string;
  title: string;
  description: string;
  /** The page that handles this topic; its pink button. Without one, a pre-filled email is the pink button. */
  primary?: ContactLink;
  links: ContactLink[];
  /** Email subject, for a topic whose pink button is the email. */
  subject?: string;
  /** Prompts pre-filled into the email body, one per line. */
  prompts?: string[];
}

export const CONTACT_TOPICS: ContactTopic[] = [
  {
    id: 'play',
    label: 'Join the league',
    hint: 'Schools and players',
    title: 'Bring your school into the league',
    description:
      'A student who leads your school’s esports club applies for the school through Apply to Play. To compete, join your school’s club. Students with questions can open a ticket in our Discord (#open-a-ticket).',
    primary: { label: 'Apply to Play', href: ROUTES.apply },
    links: [
      { label: 'Open our Discord', href: socialUrl('discord'), external: true },
      { label: 'League Rules', href: ROUTES.rules },
      { label: 'Student Handbook', href: ROUTES.handbook },
    ],
  },
  {
    id: 'staff',
    label: 'Join the staff',
    hint: 'Volunteer with us',
    title: 'Help run the league',
    description: 'See which roles are open on the Careers page and apply to the one that fits you.',
    primary: { label: 'See open roles', href: ROUTES.careers },
    links: [],
  },
  {
    id: 'sponsor',
    label: 'Sponsorships',
    hint: 'Partners and supporters',
    title: 'Support high-school esports',
    description: 'Our Support EZE page lays out the sponsorship tiers and how to start a partnership with us.',
    primary: { label: 'Learn how to support us', href: ROUTES.sponsors },
    links: [],
  },
  {
    id: 'press',
    label: 'Press & media',
    hint: 'Stories and interviews',
    title: 'Cover the league',
    description:
      'Start with the league’s story and photos. For interviews or media requests, use the email address at the top of this page.',
    primary: { label: 'About the league', href: ROUTES.about },
    links: [{ label: 'Photo gallery', href: ROUTES.gallery }],
  },
  {
    id: 'general',
    label: 'Something else',
    hint: 'General questions',
    title: 'Ask us anything',
    description: 'Send us an email, or find us on Discord, Instagram or LinkedIn.',
    links: [
      { label: 'Discord', href: socialUrl('discord'), external: true, icon: SiDiscord },
      { label: 'Instagram', href: socialUrl('instagram'), external: true, icon: SiInstagram },
      { label: 'LinkedIn', href: socialUrl('linkedin'), external: true, icon: SiLinkedin },
    ],
    subject: 'Question for EZ Esports',
    prompts: ['My name', 'My question'],
  },
];

/** `encodeURIComponent`, not `URLSearchParams`: mail clients show its `+` literally. */
export function mailtoHref({ subject = '', prompts = [] }: Pick<ContactTopic, 'subject' | 'prompts'>): string {
  const body = ['Hi EZ Esports,', '', ...prompts.map((prompt) => `${prompt}: `)].join('\r\n');
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}


/** The topic id in a `#topic-<id>` hash, if it names a real topic. */
export function topicFromHash(hash: string): string | undefined {
  const id = hash.startsWith('#topic-') ? hash.slice('#topic-'.length) : '';
  return CONTACT_TOPICS.some((topic) => topic.id === id) ? id : undefined;
}
