import { notFound, redirect } from 'next/navigation';
import { GAMES, GAME_SLUGS } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import { getGameTournaments, getTournamentMatches } from '@/app/lib/db/queries';
import { buildTournamentStructure } from '@/app/lib/bracket';
import TournamentBracketView from '@/app/components/tournament/TournamentBracketView';
import SeasonSelect from '@/app/components/ui/SeasonSelect';
import { decodeSegment, seasonPath } from '@/app/lib/season-routes';
import { seasonListTag, seasonTag, tagPage } from '@/app/lib/season-tags';
import { seasonMetadata } from '../season-metadata';

export function bracketMetadata(game: string, seasonParam?: string) {
  return seasonMetadata(game, 'bracket', seasonParam, (name, season) => ({
    title: `${name} ${season ? `${season} ` : ''}Tournament Bracket | EZ Esports`,
    description: `Official ${season ? `${season} ` : ''}tournament bracket, match results, and stage progression for ${name}.`,
  }));
}

/**
 * One page per tournament. The bare URL is the current one (the active season's, else the latest);
 * the others live at `seasons/{tournament slug}/bracket`. A season name also finds its tournament.
 */
export async function renderBracket(game: string, seasonParam?: string) {
  if (!GAME_SLUGS.includes(game as GameSlug)) {
    notFound();
  }

  const gameConfig = GAMES[game as GameSlug];

  // Tournament bracket route is only for tournament-based games
  if (gameConfig.competitionModel !== 'tournament') {
    notFound();
  }

  await tagPage(seasonListTag(game));
  const tournaments = await getGameTournaments(game);
  const current = tournaments.find((t) => t.isSeasonActive) ?? tournaments[0];

  let selected: (typeof tournaments)[number] | undefined = current;
  if (seasonParam !== undefined) {
    const key = decodeSegment(seasonParam);
    selected = tournaments.find((t) => t.slug === key) ?? tournaments.find((t) => t.seasonName === key);
    // A season without a tournament, or a name from an old link that no longer exists.
    if (!selected) redirect(seasonPath(game, 'bracket'));
    if (selected.id === current?.id) redirect(seasonPath(game, 'bracket'));
    if (selected.slug !== key) redirect(seasonPath(game, 'bracket', selected.slug));
  }
  if (selected?.seasonId) await tagPage(seasonTag(selected.seasonId));

  const matches = selected ? await getTournamentMatches(selected.id) : [];
  const structure = buildTournamentStructure(matches);

  return (
    <main>
      <Section className="pt-20 md:pt-24">
        <SectionHeader
          as="h1"
          title={`${gameConfig.displayName} Tournament Bracket`}
          lead={
            selected
              ? `Official tournament bracket and stage results for the ${selected.name}`
              : `Official tournament bracket for ${gameConfig.displayName}`
          }
        />
        <p className="text-xs text-foreground-muted -mt-8 mb-8 text-center font-medium">
          All match times are Eastern Time (ET).
        </p>

        {/* Tournament / season picker */}
        {tournaments.length > 1 && selected && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 bg-surface-raised/40 border border-line rounded-2xl p-4">
            <SeasonSelect
              seasons={tournaments.map((t) => ({
                name: t.slug,
                isActive: Boolean(t.isSeasonActive),
                href: seasonPath(game, 'bracket', t.id === current?.id ? null : t.slug),
              }))}
              selected={selected.slug}
            />
            <div className="text-xs font-semibold text-foreground-muted flex items-center gap-2">
              <span>Format:</span>
              <span className="text-foreground capitalize bg-surface px-2.5 py-1 rounded-md border border-line/60">
                {selected.format.replace(/_/g, ' ')}
              </span>
            </div>
          </div>
        )}

        {!selected ? (
          <div className="text-center p-12 text-foreground-muted text-sm bg-surface-raised/40 border border-line rounded-2xl">
            No tournaments found for {gameConfig.displayName} yet.
          </div>
        ) : (
          <TournamentBracketView key={selected.id} structure={structure} />
        )}
      </Section>
    </main>
  );
}
