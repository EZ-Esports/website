import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { FiArrowDown, FiArrowRight, FiCheck, FiMonitor, FiAward, FiUsers } from 'react-icons/fi';
import { Eyebrow, SectionHeader } from '@/app/components/ui/SectionHeader';
import CutCTA from '@/app/components/ui/CutCTA';
import { getCachedSponsors } from '@/app/lib/db/queries';
import { ROUTES } from '@/app/lib/constants';
import SponsorMarquee from './SponsorMarquee';
import CountUp from './CountUp';
import { getImpactStats } from './impact-stats';

export const metadata: Metadata = {
  title: 'Sponsors & Partners | EZ Esports',
  description:
    "Support EZ Esports, NYC's student-run high-school esports league. See who you reach, fund a broadcast, tournament or student staff, and compare sponsorship tiers.",
};

const CONTACT_EMAIL = 'mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports';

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
  { value: '47%', label: 'of our students are first-generation college students' },
  { value: '71%', label: 'take Honors, IB or AP courses' },
  { value: '1/3', label: 'of our student staff are accepted into top-25 universities' },
  { value: '85%', label: 'of operations are run by students, with no paid staff' },
];

const REACH_POINTS = [
  'Students, families and teachers at member high schools across all five boroughs',
  'Live-streamed matches every season, plus in-person tournament days',
  'Student casters, designers and producers who put your support on screen',
];

/**
 * Things a partner can pay for. No prices are published for these, so each
 * card names what the money does and the tier perk it pairs with instead.
 */
const OPPORTUNITIES = [
  {
    icon: FiMonitor,
    title: 'Power the broadcast',
    body: 'Streaming gear, overlays and production time for the matches we live-stream to students and families every season.',
    perk: 'Broadcast overlay placement',
  },
  {
    icon: FiAward,
    title: 'Host a tournament day',
    body: 'Venue, equipment and prizes for an in-person event where rival schools finally meet face to face.',
    perk: 'Tournament naming rights',
  },
  {
    icon: FiUsers,
    title: 'Back the student staff',
    body: 'Software, training and tools for the students who run the league as casters, designers, producers and admins.',
    perk: 'Brand presence at events',
  },
];

function TierMark({ included }: { included: boolean }) {
  return included ? (
    <>
      <span className="text-accent" aria-hidden="true">✓</span>
      <span className="sr-only">Included</span>
    </>
  ) : (
    <>
      <span className="text-foreground-muted" aria-hidden="true">—</span>
      <span className="sr-only">Not included</span>
    </>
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
                <CutCTA href={CONTACT_EMAIL} className="uppercase tracking-wider">
                  Become a partner
                </CutCTA>
                <CutCTA href="#support" variant="outline" className="group uppercase tracking-wider">
                  Ways to support
                  <FiArrowDown
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5"
                    aria-hidden="true"
                  />
                </CutCTA>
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
      <section id="impact" aria-labelledby="impact-heading" className="border-b border-line bg-surface-sunken">
        <div className="container mx-auto max-w-6xl px-4 py-14 md:py-20">
          <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <Eyebrow className="mb-3 block">The league today</Eyebrow>
              <h2 id="impact-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                Your support lands <span className="text-accent">here</span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-foreground-secondary sm:text-base">
              Student-founded in November 2021 and still run by students, for students, in every borough of New
              York City.
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-px max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 overflow-hidden rounded-2xl border border-line bg-line lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col bg-surface-sunken p-5 sm:p-7">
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
        </div>
      </section>

      {/* 3. Spotlight: the people the money reaches. */}
      <section id="students" aria-labelledby="students-heading" className="border-b border-line">
        <div className="container mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div className="relative">
            <div className="overflow-hidden rounded-2xl border border-line">
              <Image
                src="/images/gallery/gallery-9.png"
                alt="Rows of students competing side by side at an EZ Esports event"
                width={1280}
                height={933}
                sizes="(min-width: 1024px) 560px, 100vw"
                className="h-auto w-full object-cover"
              />
            </div>
            {/* Below the photo on phones, where an overlay would hide too much of it; overlapping its corner from sm up. */}
            <div
              className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-surface-raised px-4 py-3 sm:absolute sm:-bottom-4 sm:right-6 sm:mt-0 sm:block sm:max-w-[16rem] sm:bg-surface-raised/95 sm:px-5 sm:py-4 sm:shadow-2xl sm:shadow-black/40"
              aria-hidden="true"
            >
              <p className="text-2xl font-black text-accent sm:text-3xl">200+</p>
              <p className="text-xs font-bold uppercase tracking-wider text-foreground-secondary">
                Sign-ups in the first week, at one school
              </p>
            </div>
          </div>

          <div className="pt-6 lg:pt-0">
            <Eyebrow className="mb-3 block">Meet the students you&apos;re supporting</Eyebrow>
            <h2 id="students-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              A league built by the students who wanted to play in it
            </h2>
            <p className="mt-5 leading-relaxed text-foreground-secondary">
              In November 2021, Edison Zhong at Susan Wagner High School wanted to play esports against other
              schools. There was no league for it, so he started one. More than 200 students signed up in the
              first week at his school alone.
            </p>
            <p className="mt-4 leading-relaxed text-foreground-secondary">
              Club leaders from other schools joined in, and EZ Esports grew into a five-borough league. Students
              still run it: they schedule the seasons, cast the matches and produce the streams.
            </p>
            <figure className="mt-8 border-l-2 border-accent pl-5">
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
        </div>
      </section>

      {/* 4. Who you reach: the audience, as published outcome figures plus a short list. */}
      <section id="reach" aria-labelledby="reach-heading" className="border-b border-line bg-surface-raised">
        <div className="container mx-auto grid max-w-6xl gap-12 px-4 py-16 md:py-24 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div>
            <Eyebrow className="mb-3 block">Who you reach</Eyebrow>
            <h2 id="reach-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              Ambitious students, before anyone else meets them
            </h2>
            <p className="mt-5 leading-relaxed text-foreground-secondary">
              Our players and staff are the kind of students colleges and employers go looking for. Partnering puts
              your name beside the thing they care about most right now.
            </p>
            <ul className="mt-8 space-y-4">
              {REACH_POINTS.map((point) => (
                <li key={point} className="flex gap-3 text-foreground-secondary">
                  <FiCheck className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
          <dl className="grid self-center gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
            {AUDIENCE_FACTS.map((fact) => (
              <div key={fact.value} className="flex flex-col bg-surface p-6 sm:p-8">
                <dt className="order-2 mt-2 text-sm leading-snug text-foreground-secondary">{fact.label}</dt>
                <dd className="order-1 text-4xl font-black text-foreground sm:text-5xl">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 5. Fund something specific. */}
      <section id="support" aria-labelledby="support-heading" className="scroll-mt-[89px] border-b border-line">
        <div className="container mx-auto max-w-6xl px-4 py-16 md:py-24">
          <div className="mb-12 max-w-2xl">
            <Eyebrow className="mb-3 block">Ways to support</Eyebrow>
            <h2 id="support-heading" className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              Fund something specific
            </h2>
            <p className="mt-4 leading-relaxed text-foreground-secondary sm:text-lg">
              The league runs with no operating budget. Pick the part of it you want your name on and tell us; we&apos;ll
              work out the details with you.
            </p>
          </div>
          <ul className="grid gap-5 md:grid-cols-3">
            {OPPORTUNITIES.map(({ icon: Icon, title, body, perk }, i) => (
              <li
                key={title}
                className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised p-7"
              >
                {/* Static, not a hover effect: the cards aren't links, so they shouldn't react like one. */}
                <span className="absolute inset-x-0 top-0 h-[3px] bg-accent/70" aria-hidden="true" />
                <div className="flex items-start justify-between">
                  <span className="inline-flex rounded-xl border border-accent/20 bg-accent/10 p-3 text-accent">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-black text-foreground-muted" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-6 text-xl font-extrabold text-foreground">{title}</h3>
                <p className="mt-2 flex-1 leading-relaxed text-foreground-secondary">{body}</p>
                <p className="mt-6 border-t border-line pt-4 text-xs font-bold uppercase tracking-wider text-foreground-muted">
                  Pairs with <span className="text-accent">{perk}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6. Sponsorship tiers. */}
      <section id="tiers" className="border-b border-line bg-surface-raised py-16 md:py-24">
        <div className="container mx-auto max-w-6xl px-4">
          <SectionHeader
            eyebrow="Sponsorship tiers"
            title="Become a Sponsor"
            lead="Prefer a standing partnership? Compare what each tier includes, then tell us what you have in mind."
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
        </div>
      </section>

      {/* 7. Closing call to action. */}
      <section aria-labelledby="closing-heading" className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 120%, color-mix(in srgb, var(--color-accent) 14%, transparent), transparent 60%)',
          }}
          aria-hidden="true"
        />
        <div className="container relative mx-auto max-w-3xl px-4 py-20 text-center md:py-28">
          <h2
            id="closing-heading"
            className="text-balance text-3xl font-black uppercase leading-tight tracking-tight text-foreground sm:text-5xl"
          >
            Keep the league free for <span className="text-accent">the next school</span>
          </h2>
          <p className="mx-auto mt-6 max-w-xl leading-relaxed text-foreground-secondary sm:text-lg">
            Schools join EZ Esports at no cost. Partners are how the next club gets its first season, its first
            broadcast and its first championship.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <CutCTA href={CONTACT_EMAIL} className="uppercase tracking-wider">
              Email info@ezesports.org
            </CutCTA>
            <CutCTA href={ROUTES.contact} variant="outline" className="uppercase tracking-wider">
              Other ways to reach us
            </CutCTA>
          </div>
        </div>
      </section>
    </>
  );
}
