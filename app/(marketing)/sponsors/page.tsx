import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { FiArrowDown, FiArrowRight, FiMail } from 'react-icons/fi';
import { Eyebrow, SectionHeader } from '@/app/components/ui/SectionHeader';
import CutCTA from '@/app/components/ui/CutCTA';
import ScrollReveal from '@/app/components/ui/ScrollReveal';
import { getCachedSponsors } from '@/app/lib/db/queries';
import { ROUTES } from '@/app/lib/constants';
import SponsorMarquee from './SponsorMarquee';
import CountUp from './CountUp';
import GlideCTA from './GlideCTA';
import { PHOTOS } from './photos';
import SponsorPhotoImage from './SponsorPhotoImage';
import { getImpactStats } from './impact-stats';

export const metadata: Metadata = {
  title: 'Sponsors & Partners | EZ Esports',
  description:
    "Support EZ Esports, NYC's student-run high-school esports league. See who you reach, fund a broadcast, tournament or student staff, and compare sponsorship tiers.",
};

const EMAIL = 'info@ezesports.org';
const mailto = (subject: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;
const CONTACT_EMAIL = mailto('Sponsoring EZ Esports');

/** Glide targets sit under the fixed header (89px) and take focus on arrival. */
const GLIDE_TARGET = 'scroll-mt-[89px] focus:outline-none';

const TIER_FEATURES = [
  { label: 'Logo on website', platinum: true, gold: true, community: true },
  { label: 'Social media recognition', platinum: true, gold: true, community: true },
  { label: 'Brand presence at events', platinum: true, gold: true, community: false },
  { label: 'Broadcast overlay placement', platinum: true, gold: false, community: false },
  { label: 'Featured in all social posts', platinum: true, gold: false, community: false },
  { label: 'Tournament naming rights', platinum: true, gold: false, community: false },
];

/**
 * Outcome figures, as published on the About page's "By the Numbers"
 * section. Keep the two in step: this page must not quote a figure the
 * About page doesn't.
 */
const AUDIENCE_FACTS = [
  { value: '47%', label: 'first-generation college students' },
  { value: '71%', label: 'in Honors, IB or AP courses' },
  { value: '1/3', label: 'of student staff go to top-25 universities' },
  { value: '85%', label: 'student-run, with no paid staff' },
];

/**
 * Things a partner can pay for. No prices are published for these, so each
 * card names what the money does and the tier perk it pairs with, and opens
 * an email about that one thing.
 */
const OPPORTUNITIES = [
  {
    title: 'Power the broadcast',
    body: 'Gear and production for the matches we stream every season.',
    perk: 'Broadcast overlay placement',
    photo: PHOTOS.watchingRound,
  },
  {
    title: 'Host a tournament day',
    body: 'Venue, equipment and prizes for rival schools meeting face to face.',
    perk: 'Tournament naming rights',
    photo: PHOTOS.liuArena,
  },
  {
    title: 'Back the student staff',
    body: 'Tools and training for the students who run the league.',
    perk: 'Brand presence at events',
    photo: PHOTOS.teamRows,
  },
];

/**
 * The glyph is hidden and the state is read out as text. The wrapper is
 * `relative` so the absolutely positioned `sr-only` text stays inside the
 * table's horizontal scroller instead of widening the page on phones.
 */
function TierMark({ included }: { included: boolean }) {
  return (
    <span className="relative">
      <span className={included ? 'text-accent' : 'text-foreground-muted'} aria-hidden="true">
        {included ? '✓' : '—'}
      </span>
      <span className="sr-only">{included ? 'Included' : 'Not included'}</span>
    </span>
  );
}

export default async function SponsorsPage() {
  let sponsors: Awaited<ReturnType<typeof getCachedSponsors>> = [];
  try {
    sponsors = await getCachedSponsors();
  } catch (err) {
    console.error('Failed to load sponsors', err);
  }
  const stats = await getImpactStats();

  return (
    <>
      {/* 1. Landing: unchanged split hero with the sponsor marquee closing the first screen. */}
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
            <div className="flex flex-col justify-center pb-20 pl-8 pr-6 text-left sm:pb-24 sm:pl-12 sm:pr-10 md:pl-16 md:pr-12 lg:pl-24 lg:pr-16">
              <Eyebrow>Partner with EZ Esports</Eyebrow>
              <h1 className="mt-5 text-4xl font-black uppercase leading-[0.98] tracking-tight text-foreground sm:text-5xl md:text-6xl lg:text-7xl">
                Reach &amp; Inspire
                <br />
                <span className="text-accent drop-shadow-[0_4px_26px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]">
                  the Future
                </span>
              </h1>
              <p className="mt-8 max-w-lg text-lg leading-relaxed text-foreground-secondary sm:text-xl">
                EZ Esports is NYC&apos;s premier high-school esports league. Every match, broadcast, and
                tournament puts your brand in front of the students, families, and schools shaping the
                city&apos;s next generation of competitive gaming.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <GlideCTA target="tiers" className="group uppercase tracking-wider">
                  Become a sponsor
                  <FiArrowDown
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </GlideCTA>
                <GlideCTA target="impact" variant="outline" className="uppercase tracking-wider">
                  See your impact
                </GlideCTA>
              </div>
              {sponsors.length > 0 && (
                <p className="mt-8 text-sm font-extrabold uppercase tracking-widest text-foreground-muted sm:text-base">
                  Join others in supporting EZ Esports
                </p>
              )}
            </div>

            <div className="flex min-h-[160px] items-center justify-center px-6 pb-20 sm:min-h-[200px] sm:px-10 md:pb-24 lg:min-h-0 lg:px-16">
              <Image
                src="/images/logos/wordmark.png"
                alt="EZ Esports"
                width={747}
                height={228}
                className="h-auto w-full max-w-sm opacity-95 sm:max-w-md md:max-w-lg lg:max-w-xl xl:max-w-2xl"
              />
            </div>
          </div>
        </section>

        {sponsors.length > 0 ? (
          <SponsorMarquee
            sponsors={sponsors.map((s) => ({ id: s.id, name: s.name, logoUrl: s.logoUrl }))}
          />
        ) : (
          <div className="border-y border-line bg-surface-raised py-6 text-center">
            <p className="text-sm font-medium text-foreground-secondary">
              Partner announcements coming soon.
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              Interested in supporting NYC&apos;s high-school esports scene?{' '}
              <a href={CONTACT_EMAIL} className="text-accent hover:underline">
                Get in touch.
              </a>
            </p>
          </div>
        )}
      </div>

      {/* 2. Impact: live league reach, one row of numbers. */}
      <section
        id="impact"
        tabIndex={-1}
        aria-labelledby="impact-heading"
        className={`border-b border-line bg-surface-sunken ${GLIDE_TARGET}`}
      >
        <div className="container mx-auto max-w-6xl px-4 py-14 md:py-20">
          <ScrollReveal>
            <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <Eyebrow className="mb-3 block">The league today</Eyebrow>
                <h2 id="impact-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                  Your support lands <span className="text-accent">here</span>
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-foreground-secondary sm:text-base">
                Student-founded in 2021. Still student-run, in all five boroughs.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
              {stats.map((stat) => (
                <div key={stat.label} className="relative flex flex-col bg-surface-sunken p-5 sm:p-7">
                  <span className="absolute inset-x-0 top-0 h-[3px] bg-accent" aria-hidden="true" />
                  <dt className="order-2 mt-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    {stat.label}
                  </dt>
                  <dd className="order-1 text-4xl font-black text-accent sm:text-5xl">
                    <CountUp value={stat.value} suffix={stat.suffix} />
                  </dd>
                  <dd className="order-3 mt-1 text-sm leading-snug text-foreground-muted">{stat.detail}</dd>
                </div>
              ))}
            </dl>
          </ScrollReveal>
        </div>
      </section>

      {/* 3. Spotlight: the people the money reaches, told mostly in photos. */}
      <section id="students" aria-labelledby="students-heading" className="border-b border-line">
        <div className="container mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <ScrollReveal direction="right">
            <div className="relative">
              <div className="grid grid-cols-3 grid-rows-2 gap-3">
                <div className="col-span-2 row-span-2 overflow-hidden rounded-2xl border border-line">
                  <SponsorPhotoImage photo={PHOTOS.competing} width={1280} className="h-full w-full object-cover" />
                </div>
                <div className="overflow-hidden rounded-2xl border border-line">
                  <SponsorPhotoImage photo={PHOTOS.overShoulder} width={640} className="h-full w-full object-cover" />
                </div>
                <div className="overflow-hidden rounded-2xl border border-line">
                  <SponsorPhotoImage photo={PHOTOS.streetSelfie} width={640} className="h-full w-full object-cover" />
                </div>
              </div>
              {/* Below the photos on phones, where an overlay would hide too much; overlapping their corner from sm up. */}
              <div
                className="mt-3 flex items-center gap-3 rounded-xl border border-accent/40 bg-surface-raised px-4 py-3 sm:absolute sm:-bottom-5 sm:left-6 sm:mt-0 sm:block sm:max-w-[15rem] sm:px-5 sm:py-4 sm:shadow-2xl sm:shadow-black/50"
                aria-hidden="true"
              >
                <p className="text-2xl font-black text-accent sm:text-4xl">200+</p>
                <p className="text-xs font-bold uppercase tracking-wider text-foreground-secondary">
                  Sign-ups in week one, at one school
                </p>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal>
            <div className="sm:pt-6 lg:pt-0">
              <Eyebrow className="mb-3 block">Meet the students you&apos;re supporting</Eyebrow>
              <h2 id="students-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                Built by students who <span className="text-accent">wanted to play</span>
              </h2>
              <p className="mt-5 leading-relaxed text-foreground-secondary">
                In 2021 a Susan Wagner High School student wanted a league, so he started one. More than 200
                classmates signed up in week one.
              </p>
              <figure className="mt-8 border-l-4 border-accent pl-5">
                <blockquote className="text-xl font-black leading-snug text-foreground sm:text-2xl">
                  &ldquo;Shaping the leaders of tomorrow through their passion for esports today.&rdquo;
                </blockquote>
                <figcaption className="mt-3 text-xs font-bold uppercase tracking-[0.15em] text-foreground-muted">
                  EZ Esports mission
                </figcaption>
              </figure>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold">
                <Link href={ROUTES.leadership} className="group inline-flex min-h-[44px] items-center gap-1.5 text-accent hover:underline">
                  Meet the student leaders
                  <FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <Link href={ROUTES.about} className="group inline-flex min-h-[44px] items-center gap-1.5 text-accent hover:underline">
                  Read our story
                  <FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 4. Who you reach: the published outcome figures over a full-bleed crowd photo. */}
      <section id="reach" aria-labelledby="reach-heading" className="relative isolate overflow-hidden border-b border-line">
        <SponsorPhotoImage photo={PHOTOS.packedArena} width={1280} fill decorative className="-z-10 object-cover object-center" />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-r from-surface via-surface/85 to-surface/40"
          aria-hidden="true"
        />
        <div className="container mx-auto max-w-6xl px-4 py-20 md:py-28">
          <ScrollReveal>
            <Eyebrow className="mb-3 block">Who you reach</Eyebrow>
            <h2 id="reach-heading" className="max-w-xl text-3xl font-black tracking-tight text-foreground sm:text-5xl">
              Ambitious students, <span className="text-accent">before anyone else</span> meets them
            </h2>
          </ScrollReveal>
          <dl className="mt-12 grid max-w-4xl grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
            {AUDIENCE_FACTS.map((fact, i) => (
              <ScrollReveal key={fact.value} delay={i * 0.08}>
                <div className="flex flex-col border-l-2 border-accent pl-4">
                  <dt className="order-2 mt-1 text-sm leading-snug text-foreground-secondary">{fact.label}</dt>
                  <dd className="order-1 text-4xl font-black text-foreground sm:text-6xl">{fact.value}</dd>
                </div>
              </ScrollReveal>
            ))}
          </dl>
        </div>
      </section>

      {/* 5. Fund something specific: photo cards, each opening an email about that one thing. */}
      <section id="fund" aria-labelledby="fund-heading" className="border-b border-line">
        <div className="container mx-auto max-w-6xl px-4 py-16 md:py-24">
          <ScrollReveal>
            <div className="mb-12 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <Eyebrow className="mb-3 block">Where it goes</Eyebrow>
                <h2 id="fund-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                  Fund something <span className="text-accent">specific</span>
                </h2>
              </div>
              <p className="max-w-sm leading-relaxed text-foreground-secondary">
                The league runs on zero budget. Put your name on the part you care about.
              </p>
            </div>
          </ScrollReveal>
          <ul className="grid gap-6 md:grid-cols-3">
            {OPPORTUNITIES.map(({ title, body, perk, photo }, i) => (
              <li key={title}>
                <ScrollReveal delay={i * 0.1}>
                  <a
                    href={mailto(`Sponsoring EZ Esports: ${title}`)}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised transition duration-300 ease-out hover:-translate-y-1.5 hover:border-accent/60 hover:shadow-2xl hover:shadow-accent/10 focus:outline-none focus-visible:-translate-y-1.5 focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden">
                      <SponsorPhotoImage photo={photo} width={640} className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
                      <div className="absolute inset-0 bg-gradient-to-t from-surface-raised via-transparent" aria-hidden="true" />
                      <span className="absolute left-4 top-4 rounded-full bg-accent px-3 py-1 text-xs font-black text-on-accent" aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <h3 className="text-xl font-extrabold text-foreground">{title}</h3>
                      <p className="mt-2 flex-1 leading-relaxed text-foreground-secondary">{body}</p>
                      <p className="mt-5 text-xs font-bold uppercase tracking-wider text-foreground-muted">
                        Pairs with <span className="text-accent">{perk}</span>
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent">
                        Ask about this
                        <FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                      </span>
                    </div>
                  </a>
                </ScrollReveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6. Sponsorship tiers: where the hero's "Become a sponsor" lands. */}
      <section
        id="tiers"
        tabIndex={-1}
        aria-labelledby="tiers-heading"
        className={`border-b border-line bg-surface-raised py-16 md:py-24 ${GLIDE_TARGET}`}
      >
        <div className="container mx-auto max-w-6xl px-4">
          <SectionHeader
            id="tiers-heading"
            eyebrow="Sponsorship tiers"
            title="Become a Sponsor"
            lead="Compare what each tier includes, then tell us what you have in mind."
          />
          <div className="overflow-hidden rounded-2xl border border-line shadow-2xl shadow-black/20">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] table-fixed border-collapse bg-surface-raised/60 text-sm">
                <caption className="sr-only">What each sponsorship tier includes</caption>
                <colgroup>
                  <col className="w-[34%]" />
                  <col className="w-[22%]" />
                  <col className="w-[22%]" />
                  <col className="w-[22%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 bg-surface-raised px-4 py-6 text-left" scope="col">
                      <span className="sr-only">Feature</span>
                    </th>
                    <th className="border-l border-accent/20 bg-accent/10 px-4 py-6 text-center" scope="col">
                      <span className="inline-flex items-center justify-center gap-1.5 text-lg font-black text-accent">
                        <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 2L2 12l10 10 10-10L12 2z" />
                        </svg>
                        Platinum
                      </span>
                    </th>
                    <th className="px-4 py-6 text-center" scope="col">
                      <span className="inline-flex items-center justify-center gap-1.5 text-lg font-black text-warning">
                        <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="12" cy="12" r="10" />
                        </svg>
                        Gold
                      </span>
                    </th>
                    <th className="px-4 py-6 text-center" scope="col">
                      <span className="inline-flex items-center justify-center gap-1.5 text-lg font-black text-foreground-muted">
                        <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 3L2 21h20L12 3z" />
                        </svg>
                        Community
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {TIER_FEATURES.map((row) => (
                    <tr key={row.label} className="border-t border-line">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-surface-raised px-4 py-4 text-left font-semibold text-foreground-secondary"
                      >
                        {row.label}
                      </th>
                      <td className="border-l border-accent/20 bg-accent/10 px-4 py-4 text-center text-base font-black">
                        <TierMark included={row.platinum} />
                      </td>
                      <td className="px-4 py-4 text-center text-base font-black">
                        <TierMark included={row.gold} />
                      </td>
                      <td className="px-4 py-4 text-center text-base font-black">
                        <TierMark included={row.community} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-foreground-muted lg:hidden">← Swipe to compare tiers →</p>
          <div className="mt-10 flex justify-center">
            <CutCTA href={CONTACT_EMAIL} className="uppercase tracking-wider" icon={<FiMail className="h-4 w-4" aria-hidden="true" />}>
              Talk to us
            </CutCTA>
          </div>
        </div>
      </section>

      {/* 7. Closing call to action over a full-bleed photo. */}
      <section aria-labelledby="closing-heading" className="relative isolate overflow-hidden">
        <SponsorPhotoImage photo={PHOTOS.arenaGroup} width={1280} fill decorative className="sponsors-drift -z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-surface/80" aria-hidden="true" />
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              'radial-gradient(ellipse at 50% 110%, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 60%)',
          }}
          aria-hidden="true"
        />
        <div className="container mx-auto max-w-3xl px-4 py-24 text-center md:py-32">
          <ScrollReveal>
            <h2
              id="closing-heading"
              className="text-balance text-3xl font-black uppercase leading-tight tracking-tight text-foreground sm:text-5xl"
            >
              Keep the league free for <span className="text-accent">the next school</span>
            </h2>
            <p className="mx-auto mt-6 max-w-md leading-relaxed text-foreground-secondary sm:text-lg">
              Schools join at no cost. Partners make the next season happen.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <CutCTA href={CONTACT_EMAIL} className="uppercase tracking-wider">
                Email {EMAIL}
              </CutCTA>
              <CutCTA href={ROUTES.contact} variant="outline" className="uppercase tracking-wider">
                Other ways to reach us
              </CutCTA>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
