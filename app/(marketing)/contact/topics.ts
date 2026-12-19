import { ROUTES, SOCIAL_LINKS } from '@/app/lib/constants';
import type { SocialLink } from '@/app/types';

export const CONTACT_EMAIL = 'info@ezesports.org';

export const socialUrl = (platform: SocialLink['platform']): string =>
  SOCIAL_LINKS.find((link) => link.platform === platform)!.url;

export interface ContactLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface ContactTopic {
  id: string;
  /** Picker tile text. */
  label: string;
  hint: string;
  title: string;
  description: string;
  /** The page or channel that handles this topic. Without one, email is the primary action. */
  primary?: ContactLink;
  links: ContactLink[];
  subject: string;
  /** Prompts pre-filled into the email body, one per line. */
  prompts: string[];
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
    subject: 'Joining the league',
    prompts: ['My name', 'My school', 'I am a (student / teacher / advisor)', 'My question'],
  },
  {
    id: 'staff',
    label: 'Join the staff',
    hint: 'Volunteer with us',
    title: 'Help run the league',
    description:
      'Open roles are listed on the Careers page. If none of them fits, send an open application and tell us how you want to contribute.',
    primary: { label: 'See open roles', href: ROUTES.careers },
    links: [{ label: 'Open application', href: `${ROUTES.careers}/apply/general` }],
    subject: 'Volunteering with EZ Esports',
    prompts: ['My name', 'The role or area I am interested in', 'My question'],
  },
  {
    id: 'sponsor',
    label: 'Sponsorship',
    hint: 'Partners and supporters',
    title: 'Support high-school esports',
    description: 'Compare the sponsorship tiers, then email us about the partnership you have in mind.',
    links: [{ label: 'See sponsor tiers', href: ROUTES.sponsors }],
    subject: 'Sponsorship inquiry',
    prompts: ['My name', 'Organization', 'What we have in mind'],
  },
  {
    id: 'press',
    label: 'Press & media',
    hint: 'Stories and interviews',
    title: 'Cover the league',
    description: 'Email us about interviews, stories and media requests.',
    links: [
      { label: 'About the league', href: ROUTES.about },
      { label: 'Photo gallery', href: ROUTES.gallery },
    ],
    subject: 'Press inquiry',
    prompts: ['My name', 'Outlet', 'Story or request', 'Deadline'],
  },
  {
    id: 'general',
    label: 'Something else',
    hint: 'General questions',
    title: 'Ask us anything',
    description: 'Send us an email, or find us in Discord.',
    links: [{ label: 'Open our Discord', href: socialUrl('discord'), external: true }],
    subject: 'Question for EZ Esports',
    prompts: ['My name', 'My question'],
  },
];

/** `encodeURIComponent`, not `URLSearchParams`: mail clients show its `+` literally. */
export function mailtoHref({ subject, prompts }: Pick<ContactTopic, 'subject' | 'prompts'>): string {
  const body = ['Hi EZ Esports,', '', ...prompts.map((prompt) => `${prompt}: `)].join('\r\n');
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
