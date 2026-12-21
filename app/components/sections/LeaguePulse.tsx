import Link from 'next/link';
import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import Card from '@/app/components/ui/Card';
import Badge from '@/app/components/ui/Badge';
import { getCachedRecentResults } from '@/app/lib/db/queries';
import { canonicalGameSlug, GAMES } from '@/app/lib/constants';
import { seasonPath } from '@/app/lib/season-routes';
import type { GameSlug } from '@/app/types';
import { rethrowUnlessBuild } from '@/app/lib/build-phase';

/**
 * Homepage entry point into league data: the latest recorded results across
 * all games, with jump-offs to schedules, standings, and the archive.
 * Renders nothing if no results exist yet (fresh database).
 *
 * This section is embedded in a composite page (`app/(marketing)/page.tsx`)
 * alongside several independent sections, none of which are wrapped in their
 * own boundary. An uncaught error here would bubble to the route's
 * `error.tsx` and blank the entire homepage over one section's DB hiccup.
 * At runtime a failure still escapes, so ISR keeps the last good homepage. A
 * build has none to keep and shows a distinct notice, rather than returning
 * `null`, which reads like a genuinely empty database.
 */
export default async function LeaguePulse() {
  let results: Awaited<ReturnType<typeof getCachedRecentResults>>;
  try {
    results = await getCachedRecentResults();
  } catch (error) {
    rethrowUnlessBuild(error);
    console.error('Failed to load recent results for League Pulse', error);
    return (
      <Section>
        <SectionHeader eyebrow="League Pulse" title="Latest Results" />
        <Card
          variant="tinted"
          padding="sm"
          className="flex flex-col sm:flex-row sm:items-center gap-3 bg-warning/5 border-warning/20"
        >
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="warning" size="sm" className="font-black">
              Unable to Load
            </Badge>
          </div>
          <p className="text-xs text-foreground-secondary font-semibold leading-relaxed">
            We couldn&rsquo;t load the latest results right now. Refresh the page to try again.
          </p>
        </Card>
      </Section>
    );
  }

  if (results.length === 0) return null;

  const games = Array.from(
    new Map(results.map((match) => {
      const slug = canonicalGameSlug(match.gameSlug);
      const label =
        match.gameShortName === 'TETR'
          ? 'TETR.IO'
          : match.gameShortName;
      return [slug, { slug, label }];
    })).values()
  );

  return (
    <Section>
      <SectionHeader eyebrow="League Pulse" title="Latest Results" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {results.map((match) => {
          const gameSlug = canonicalGameSlug(match.gameSlug);
          const gameConfig = GAMES[gameSlug as GameSlug];
          const isTournament = gameConfig?.competitionModel === 'tournament';
          const season = match.isCurrentSeason ? null : match.seasonKey;
          const matchHref = isTournament
            ? seasonPath(gameSlug, 'bracket', season)
            : `${seasonPath(gameSlug, 'schedule', season)}?division=${encodeURIComponent(match.division)}`;

          return (
            <Link
              key={match.id}
              href={matchHref}
              className="block h-full"
            >
              <Card accent interactive className="group h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Badge size="sm" className="shrink-0">
                      {match.gameShortName === 'VAL'
                        ? 'Valorant'
                        : match.gameShortName === 'LoL'
                        ? 'League of Legends'
                        : match.gameShortName === 'TFT'
                        ? 'Teamfight Tactics'
                        : match.gameShortName === 'TETR'
                        ? 'TETR.IO'
                        : match.gameShortName} · {match.division === 'JV' ? 'Junior Varsity' : match.division}
                    </Badge>
                  <span className="text-xs font-bold text-foreground-muted shrink-0">
                    {new Date(match.scheduledAt).toLocaleDateString('en-US', {
                      timeZone: 'America/New_York',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <div
                  className="text-sm font-bold text-foreground group-hover:text-accent transition-colors leading-snug line-clamp-2"
                  title={`${match.homeTeam} vs ${match.awayTeam}`}
                >
                  {match.homeTeam}
                  <span className="text-foreground-muted font-medium px-1.5">vs</span>
                  {match.awayTeam}
                </div>
              </div>
              <div className="mt-3 text-lg font-black text-foreground-secondary flex items-center gap-2">
                {match.homeScore} - {match.awayScore}
                {match.status === 'forfeit' && <Badge variant="warning" size="sm">Forfeit</Badge>}
              </div>
            </Card>
          </Link>
        );
      })}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-4 text-sm font-bold">
        {games.map((game) => {
          const gameConfig = GAMES[game.slug as GameSlug];
          const isTournament = gameConfig?.competitionModel === 'tournament';
          const linkHref = isTournament ? `/${game.slug}/bracket` : `/${game.slug}/schedule`;
          const linkText = isTournament ? `${game.label} Bracket →` : `${game.label} Schedule →`;
          return (
            <Link key={`${game.slug}-comp`} href={linkHref} className="text-foreground-secondary hover:text-accent transition-colors">
              {linkText}
            </Link>
          );
        })}
        {games.map((game) => (
          <Link key={`${game.slug}-standings`} href={`/${game.slug}/standings`} className="text-foreground-secondary hover:text-accent transition-colors">
            {game.label} Standings →
          </Link>
        ))}
        <Link href="/archives" className="text-foreground-secondary hover:text-accent transition-colors">
          Season Archives →
        </Link>
      </div>
    </Section>
  );
}
