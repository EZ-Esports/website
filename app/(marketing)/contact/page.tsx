import type { Metadata } from 'next';
import Image from 'next/image';
import { FiArrowUpRight } from 'react-icons/fi';
import { SiDiscord, SiInstagram, SiLinkedin } from 'react-icons/si';
import { Eyebrow } from '@/app/components/ui/SectionHeader';
import ContactRouter from './ContactRouter';
import CopyEmailButton from './CopyEmailButton';
import PickTopicLink from './PickTopicLink';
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

// Stagger for the channel cards' rise-in, after the email block.
const CHANNEL_DELAYS = ['[--contact-delay:260ms]', '[--contact-delay:320ms]', '[--contact-delay:380ms]'];

export default function ContactPage() {
  return (
    <>
      {/*
        Landing: the same split hero as /sponsors (full height from lg up, the
        same padding, type scale and pink wash) so the two pages read as
        siblings. The right column holds the direct channels instead of the
        wordmark. Height is only enforced from lg up, so short phones scroll
        straight on to the picker.
      */}
      <div className="flex flex-col lg:min-h-screen">
        <section className="relative overflow-hidden border-b border-line lg:flex lg:flex-1 lg:flex-col">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 15% 10%, color-mix(in srgb, var(--color-accent) 9%, transparent), transparent 55%)',
            }}
            aria-hidden="true"
          />
          <div className="relative grid gap-10 pt-28 sm:pt-32 md:pt-36 lg:flex-1 lg:grid-cols-2 lg:gap-0">
            <div className="contact-rise flex flex-col justify-center pb-4 pl-8 pr-6 text-left sm:pl-12 sm:pr-10 md:pl-16 md:pr-12 lg:pb-20 lg:pl-24 lg:pr-10">
              <Eyebrow>Contact EZ Esports</Eyebrow>
              {/* One line at every width: the size tracks the viewport (half of it from lg, where the hero splits). */}
              <h1 className="mt-5 whitespace-nowrap text-[min(10.5vw,6rem)] font-black uppercase leading-[0.98] tracking-tight text-foreground lg:text-[min(4.6vw,7.5rem)]">
                Get in{' '}
                <span className="text-accent drop-shadow-[0_4px_26px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]">
                  Touch
                </span>
              </h1>
              <p className="mt-8 max-w-2xl text-lg leading-relaxed text-foreground-secondary sm:text-xl">
                Joining the league, volunteering, sponsoring or covering a story? Tell us what it&apos;s
                about and we&apos;ll point you to the page or email that handles it.
              </p>
              {/* Where /sponsors has its "Join others" line: the way into the topic picker. */}
              <PickTopicLink />
            </div>

            {/* Where /sponsors has only the wordmark: the wordmark, then the direct channels under it at the same width. */}
            <div className="flex items-center justify-center px-6 pb-16 sm:px-10 md:pb-20 lg:px-16 lg:pb-20">
              <div className="w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-xl xl:max-w-2xl">
                <Image
                  src="/images/logos/wordmark.png"
                  alt="EZ Esports"
                  width={747}
                  height={228}
                  priority
                  className="h-auto w-full opacity-95"
                />

                <div className="contact-rise mt-10 [--contact-delay:120ms]">
                  <h2
                    id="direct"
                    className="scroll-mt-28 text-sm font-extrabold uppercase tracking-widest text-foreground-muted sm:text-base"
                  >
                    Reach us directly at
                  </h2>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <a
                      href={`mailto:${CONTACT_EMAIL}`}
                      className="group inline-flex min-h-[44px] items-center rounded break-all text-2xl font-black text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-3xl xl:text-4xl"
                    >
                      {/* Underline draws in from the left on hover and keyboard focus. */}
                      <span className="relative after:absolute after:inset-x-0 after:-bottom-1 after:h-[3px] after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-out group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100">
                        {CONTACT_EMAIL}
                      </span>
                    </a>
                    <CopyEmailButton />
                  </div>
                </div>

                <ul className="mt-6 grid gap-3 sm:grid-cols-3">
                  {CHANNELS.map(({ name, detail, href, Icon }, i) => (
                    <li key={name} className={`contact-rise ${CHANNEL_DELAYS[i]}`}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative flex h-full min-h-[64px] items-center gap-4 overflow-hidden rounded-2xl border border-line/60 bg-surface-raised/60 px-4 py-3 transition-colors duration-300 hover:border-accent focus:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:flex-col sm:items-start sm:gap-3 sm:p-4"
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
                          className="relative h-4 w-4 shrink-0 text-foreground-muted transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-on-accent group-focus-visible:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:text-on-accent sm:absolute sm:right-4 sm:top-4"
                          aria-hidden
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/*
        The picker section is as tall as its content, so the footer follows
        straight after it. Its minimum height (one screen, less the 89px fixed
        header and the ~360px footer, rounded down) keeps the page long enough that a jump
        here can always scroll the dividing line flush under the header.
      */}
      <section
        id="topics"
        aria-labelledby="topics-title"
        className="relative scroll-mt-[89px] bg-surface lg:min-h-[calc(100svh-89px-22rem)] pb-10 pt-10 md:pb-12 md:pt-14"
      >
        <div className="container mx-auto max-w-6xl px-4">
          <div className="contact-rise mb-10 text-center md:mb-12">
            <h2 id="topics-title" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl md:text-5xl">
              Pick a topic
            </h2>
            <div className="mx-auto mt-4 h-0.5 w-12 bg-accent" aria-hidden="true" />
          </div>
          <div className="contact-rise [--contact-delay:80ms]">
            <ContactRouter />
          </div>
        </div>
      </section>
    </>
  );
}
