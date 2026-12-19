import type { Metadata } from 'next';
import { SiDiscord, SiInstagram, SiLinkedin } from 'react-icons/si';
import { Eyebrow } from '@/app/components/ui/SectionHeader';
import Section from '@/app/components/ui/Section';
import ContactRouter from './ContactRouter';
import CopyEmailButton from './CopyEmailButton';
import { CONTACT_EMAIL, socialUrl } from './topics';

// Layout appends the site name, so the title is just the page name.
export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Contact EZ Esports, NYC’s high-school esports league: join with your school, volunteer, sponsor, or ask a question.',
};

const CHANNELS = [
  { name: 'Discord', detail: 'Matches and community events', href: socialUrl('discord'), Icon: SiDiscord },
  { name: 'Instagram', detail: 'Updates and announcements', href: socialUrl('instagram'), Icon: SiInstagram },
  { name: 'LinkedIn', detail: 'The organization behind the league', href: socialUrl('linkedin'), Icon: SiLinkedin },
];

export default function ContactPage() {
  return (
    <>
      {/* No photo hero: visitors come here to act, so the picker sits on the first screen. */}
      <div className="relative">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 15% 0%, color-mix(in srgb, var(--color-accent) 9%, transparent), transparent 55%)',
          }}
          aria-hidden="true"
        />
        <div className="container relative mx-auto max-w-6xl px-4 pb-16 pt-10 md:pt-16">
          <header className="mb-8 md:mb-12">
            <Eyebrow>Contact</Eyebrow>
            <h1 className="mt-3 text-4xl font-black uppercase tracking-tight text-foreground sm:text-5xl md:text-6xl">
              Get in <span className="text-accent">touch</span>
            </h1>
            <p className="mt-4 max-w-xl leading-relaxed text-foreground-secondary sm:text-lg">
              Pick a topic and we&apos;ll point you to the right place.
            </p>
          </header>

          <ContactRouter />
        </div>
      </div>

      <Section tone="raised" className="!py-12 md:!py-16 border-t border-line">
        <h2 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">Reach us directly</h2>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="inline-flex min-h-[44px] items-center self-start rounded break-all text-xl font-black text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-3xl"
          >
            {CONTACT_EMAIL}
          </a>
          <CopyEmailButton />
        </div>

        <ul className="mt-8 grid gap-3 sm:grid-cols-3">
          {CHANNELS.map(({ name, detail, href, Icon }) => (
            <li key={name}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[72px] items-center gap-4 rounded-lg border border-line bg-surface px-4 py-3 transition-colors hover:border-accent/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon className="h-6 w-6 shrink-0 text-accent" aria-hidden />
                <span>
                  <span className="block font-black text-foreground group-hover:text-accent">
                    {name}
                    <span className="sr-only"> (opens in new tab)</span>
                  </span>
                  <span className="block text-xs text-foreground-secondary">{detail}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
