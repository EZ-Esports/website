import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import Card from '@/app/components/ui/Card';
import { getArchiveSeasons, getGameTournaments } from '@/app/lib/db/queries';
import { getGameSeasonList, type GameSeason } from '@/app/lib/db/season-pages';
import ArchiveCommandDeck from '@/app/components/sections/ArchiveCommandDeck';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { rethrowUnlessBuild } from '@/app/lib/build-phase';
import ArchiveRoll from './_broadcast/ArchiveRoll';
import { seasonPath } from '@/app/lib/season-routes';
import { seasonListTag, seasonTag, tagPage } from '@/app/lib/season-tags';

/** One game's archive. It aggregates that game's seasons, so it carries each of their tags. */
export async function renderArchives(game: GameSlug) {
  let lists: GameSeason[][] = GAME_SLUGS.map(() => []);
  let seasons: Awaited<ReturnType<typeof getArchiveSeasons<GameSeason>>> = [];

  /** Where each season's bracket is, for a tournament game; a season without one has no entry. */
  const brackets = new Map<string, string>();

  // At runtime a failed query escapes, so it is never cached as an empty archive.
  try {
    // The switcher counts every game's seasons.
    await tagPage(...GAME_SLUGS.map(seasonListTag));
    lists = await Promise.all(GAME_SLUGS.map(getGameSeasonList));
    const own = lists[GAME_SLUGS.indexOf(game)];
    await tagPage(...own.map((s) => seasonTag(s.id)));
    seasons = await getArchiveSeasons(own);
    if (GAMES[game].competitionModel === 'tournament') {
      const tournaments = await getGameTournaments(game);
      const current = tournaments.find((t) => t.isSeasonActive) ?? tournaments[0];
      for (const t of tournaments) {
        if (t.seasonId && !brackets.has(t.seasonId)) {
          brackets.set(t.seasonId, seasonPath(game, 'bracket', t.id === current.id ? null : t.slug));
        }
      }
    }
  } catch (error) {
    rethrowUnlessBuild(error);
  }

  const gameConfig = GAMES[game];

  if (usesBroadcast(game)) {
    return <ArchiveRoll game={game} seasons={seasons.map((s) => ({ ...s, bracketHref: brackets.get(s.id) }))} />;
  }

  return (
    <main className="min-h-[60vh]">
      <Section>
        <SectionHeader
          as="h1"
          eyebrow="League History"
          title="Archives"
          lead="Every season at a glance: matches played, champion schools, and a shape of the league's history across every game."
        />

        {lists.every((list) => list.length === 0) ? (
          <Card className="max-w-2xl mx-auto text-center py-12">
            <p className="text-foreground-secondary text-base sm:text-lg font-medium">
              Seasonal archives are currently being processed. Check back soon!
            </p>
          </Card>
        ) : (
          <ArchiveCommandDeck
            games={GAME_SLUGS.map((slug, i) => ({
              slug,
              displayName: GAMES[slug].displayName,
              accent: GAMES[slug].accent,
              seasonCount: lists[i].length,
            }))}
            game={{
              slug: game,
              displayName: gameConfig.displayName,
              accent: gameConfig.accent,
              // The deck is a client component: send it only the fields it shows.
              seasons: seasons.map(({ championSlug: _slug, championLogoUrl: _logo, ...s }) => ({
                ...s,
                gameSlug: game,
                bracketHref: brackets.get(s.id),
              })),
            }}
          />
        )}
      </Section>
    </main>
  );
}
