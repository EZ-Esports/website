import { notFound } from 'next/navigation';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import BroadcastPage from '@/app/components/broadcast/BroadcastPage';
import SeasonSelect from '@/app/components/ui/SeasonSelect';
import { getGameTeamsPageData } from '@/app/lib/db/queries';
import { loadSeason } from '../season-context';
import { seasonMetadata } from '../season-metadata';
import TeamsBrowser from './_broadcast/TeamsBrowser';
import TeamsFilterClient from './TeamsFilterClient';

export function teamsMetadata(game: string, seasonParam?: string) {
  return seasonMetadata(game, 'teams', seasonParam, (name, season) => ({
    title: `${name} ${season ? `${season} ` : ''}School Teams & Rosters | EZ Esports`,
    description: `Browse member schools, ${season ? `${season} ` : ''}division rosters, and player profiles for EZ Esports ${name}.`,
  }));
}

export async function renderTeams(game: string, seasonParam?: string) {
  if (!GAME_SLUGS.includes(game as GameSlug)) {
    notFound();
  }

  const gameConfig = GAMES[game as GameSlug];
  const { season, pathSeason, options } = await loadSeason(game, 'teams', seasonParam);
  const allSchools = await getGameTeamsPageData(game);

  if (allSchools === null) {
    notFound();
  }

  const schoolGroups = allSchools
    .map((school) => ({ ...school, seasons: school.seasons.filter((s) => s.seasonId === season?.id) }))
    .filter((school) => school.seasons.length > 0);

  if (usesBroadcast(game)) {
    return (
      <BroadcastPage>
        <TeamsBrowser
          key={season?.id}
          game={game as GameSlug}
          schools={schoolGroups}
          seasons={options}
          season={season?.name ?? null}
          pathSeason={pathSeason}
        />
      </BroadcastPage>
    );
  }

  const isTournament = gameConfig.competitionModel === 'tournament';
  const pageTitle = isTournament
    ? `${gameConfig.displayName} Participants & Rosters`
    : `${gameConfig.displayName} School Teams & Rosters`;
  const pageLead = isTournament
    ? "Explore member schools, season player rosters, and participant profiles"
    : "Explore member schools, season team snapshots, division squads, and player rosters";

  return (
    <main>
      <Section className="pt-20 md:pt-24">
        <SectionHeader
          as="h1"
          title={pageTitle}
          lead={season && pathSeason ? `${pageLead} from the ${season.name} season` : pageLead}
        />

        {options.length > 1 && season && (
          <div className="mb-6">
            <SeasonSelect seasons={options} selected={season.name} />
          </div>
        )}

        <TeamsFilterClient
          key={season?.id}
          schoolGroups={schoolGroups}
          gameDisplayName={gameConfig.displayName}
          gameSlug={game}
          pathSeason={pathSeason}
        />
      </Section>
    </main>
  );
}
