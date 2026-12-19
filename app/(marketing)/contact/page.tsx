import type { Metadata } from 'next';
import { FiArrowUpRight } from 'react-icons/fi';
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
      <div className="container mx-auto max-w-6xl px-4 pb-16 pt-10 md:pt-16">
        <header className="contact-rise mb-8 md:mb-12">
          <Eyebrow>Contact</Eyebrow>
          <h1 className="mt-3 text-4xl font-black uppercase tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Get in <span className="text-accent">touch</span>
          </h1>
          <p className="mt-4 leading-relaxed text-foreground-secondary sm:text-lg md:whitespace-nowrap">
            Pick a topic and we&apos;ll point you to the right place. Or{' '}
            <a
              href="#direct"
              className="whitespace-nowrap rounded font-bold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              reach us directly
            </a>
            .
          </p>
        </header>

        <div className="contact-rise [--contact-delay:80ms]">
          <ContactRouter />
        </div>
      </div>

      <Section tone="raised" className="!py-12 md:!py-16 border-t border-line">
        <div className="contact-rise [--contact-delay:160ms]">
          <h2 id="direct" className="scroll-mt-24 text-2xl font-black tracking-tight text-foreground sm:text-3xl">
            Reach us directly
          </h2>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="group inline-flex min-h-[44px] items-center self-start rounded break-all text-xl font-black text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-3xl"
            >
              {/* Underline draws in from the left on hover and keyboard focus. */}
              <span className="relative after:absolute after:inset-x-0 after:-bottom-1 after:h-[3px] after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-out group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100">
                {CONTACT_EMAIL}
              </span>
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
                  className="group relative flex min-h-[72px] items-center gap-4 overflow-hidden rounded-2xl border border-line/60 bg-surface px-4 py-3 transition-colors duration-300 hover:border-accent focus:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  {/* Flat pink fill slides up on hover; text flips to dark for contrast on it. */}
                  <span
                    className="absolute inset-0 translate-y-[101%] bg-accent transition-transform duration-300 ease-out group-hover:translate-y-0 group-focus-visible:translate-y-0"
                    aria-hidden="true"
                  />
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent transition-colors duration-300 group-hover:bg-on-accent/10 group-hover:text-on-accent group-focus-visible:bg-on-accent/10 group-focus-visible:text-on-accent">
                    <Icon
                      className="h-5 w-5 transition-transform duration-300 ease-out group-hover:-rotate-12 group-hover:scale-110 group-focus-visible:-rotate-12 group-focus-visible:scale-110"
                      aria-hidden
                    />
                  </span>
                  <span className="relative min-w-0 flex-1">
                    <span className="block font-black text-foreground transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent">
                      {name}
                      <span className="sr-only"> (opens in new tab)</span>
                    </span>
                    <span className="block text-xs text-foreground-secondary transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent">
                      {detail}
                    </span>
                  </span>
                  <FiArrowUpRight
                    className="relative h-4 w-4 shrink-0 text-foreground-muted transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-on-accent group-focus-visible:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:text-on-accent"
                    aria-hidden
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </>
  );
}
