import { Fragment } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import { Table, Th, Td, Tr } from '@/app/components/ui/Table';
import BroadcastPage from '@/app/components/broadcast/BroadcastPage';
import { buildSeasonSchoolsQuery, getSeasonDivisions, getSeasonStandingsFor } from '@/app/lib/db/queries';
import {
  COMBINED_DIVISION,
  isDerivedStandings,
  pointsFromNotes,
  standingsTeamLabel,
  type SeasonStandingsResult,
  type StandingRow,
  type StandingsFormat,
} from '@/app/lib/db/match-page';
import SeasonSelect from '@/app/components/ui/SeasonSelect';
import SeasonFormatNotice, { SeasonFormatText } from '@/app/components/ui/SeasonFormatNotice';
import { OUTCOMES_PENDING_NOTICE } from '@/app/lib/season-outcomes';
import { decodeSegment, seasonPath } from '@/app/lib/season-routes';
import { loadSeason } from '../season-context';
import { seasonMetadata } from '../season-metadata';
import StandingsDivisions from './StandingsDivisions';
import StandingsBrowser from './_broadcast/StandingsBrowser';
import StandingsTable from './_broadcast/StandingsTable';

export function standingsMetadata(game: string, seasonParam?: string) {
  return seasonMetadata(game, 'standings', seasonParam, (name, season) => ({
    title: `${name} ${season ? `${season} ` : ''}Standings | EZ Esports`,
    description: `${season ? `${season} season` : 'Season'} standings for the EZ Esports ${name} league.`,
  }));
}

const MEDALS: Record<number, string> = { 1: '🏆', 2: '🥈', 3: '🥉' };

function RankCell({ rank }: { rank: number | null }) {
  const medal = rank !== null ? MEDALS[rank] : undefined;
  if (!medal) return <>{rank ?? '—'}</>;
  return (
    <span className="font-bold">
      <span aria-hidden="true">{medal} </span>
      <span>{rank}</span>
    </span>
  );
}

function TeamStandingsTable({
  schoolHref,
  rows,
  standingsFormat,
  outcomesPublic,
}: {
  schoolHref: (slug: string) => string;
  rows: StandingRow[];
  standingsFormat: StandingsFormat;
  outcomesPublic: boolean;
}) {
  /*
   * Only a combined table names the squad on each row (`standingsTeamLabel`
   * decides, for this page and the game hub alike). In a divided season the
   * division is the active tab directly above this table, so repeating it on
   * every row would say once more what the heading already says, the tautology
   * PR #46 took off the match tiles. Here it is the opposite: three schools
   * entered two squads, so without it three names appear twice, identically, at
   * two different ranks.
   */
  if (!outcomesPublic) {
    // Rows arrive alphabetical and stat-free (see redactStandingRows); no rank
    // or medal column, so nothing here implies an order of finish. Every stat
    // column reads 0 (record 0-0, win % 0%) rather than a number the redaction removed.
    return (
      <Table>
        <thead className="bg-surface-sunken/60 border-b border-line">
          <tr>
            <Th>Rank</Th>
            <Th>Team</Th>
            <Th>Record</Th>
            <Th>Win Percentage</Th>
            <Th>Games</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((entry) => {
            const teamLabel = standingsTeamLabel(entry, standingsFormat);
            return (
              <Tr key={`${entry.division}-${entry.schoolName}`} interactive>
                <Td className="font-bold">0</Td>
                <Td className="font-bold text-foreground">
                  {entry.schoolSlug ? (
                    <Link
                      href={schoolHref(entry.schoolSlug)}
                      className="hover:text-[var(--game-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--game-accent)] rounded transition-colors"
                    >
                      {teamLabel}
                    </Link>
                  ) : (
                    teamLabel
                  )}
                </Td>
                <Td className="font-medium">0-0</Td>
                <Td className="font-bold text-foreground">0%</Td>
                <Td className="font-medium">0</Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    );
  }

  return (
    <Table>
      <thead className="bg-surface-sunken/60 border-b border-line">
        <tr>
          <Th>Rank</Th>
          <Th>Team</Th>
          <Th>Record</Th>
          <Th>Win Percentage</Th>
          <Th>Games</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((entry) => {
          const teamLabel = standingsTeamLabel(entry, standingsFormat);
          return (
            // The division is part of the key: in a combined table one school is
            // two rows, and rank can be null on an unranked snapshot.
            <Tr key={`${entry.rank}-${entry.division}-${entry.schoolName}`} interactive>
              <Td className="font-bold">
                <RankCell rank={entry.rank} />
              </Td>
              <Td className="font-bold text-foreground">
                {entry.schoolSlug ? (
                  <Link
                    href={schoolHref(entry.schoolSlug)}
                    className="hover:text-[var(--game-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--game-accent)] rounded transition-colors"
                  >
                    {teamLabel}
                  </Link>
                ) : (
                  teamLabel
                )}
              </Td>
              <Td className="font-medium">
                {entry.wins ?? 0}-{entry.losses ?? 0}
              </Td>
              <Td className="font-bold text-foreground">
                {entry.winPct !== null ? `${(entry.winPct * 100).toFixed(1)}%` : '—'}
              </Td>
              <Td className="font-medium">{entry.gamesPlayed ?? '—'}</Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

/** Individual (per-player) standings, e.g. TFT point leaderboards. */
function PlayerStandingsTable({
  schoolHref,
  rows,
  outcomesPublic,
}: {
  schoolHref: (slug: string) => string;
  rows: StandingRow[];
  outcomesPublic: boolean;
}) {
  if (!outcomesPublic) {
    // Every stat column reads 0 for hidden seasons; no points are shown.
    return (
      <Table>
        <thead className="bg-surface-sunken/60 border-b border-line">
          <tr>
            <Th>Rank</Th>
            <Th>Player</Th>
            <Th>School</Th>
            <Th>Points</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((entry) => (
            <Tr key={`${entry.schoolName}-${entry.playerName}`} interactive>
              <Td className="font-bold">0</Td>
              <Td className="font-bold text-foreground">
                {entry.playerName}
                {entry.playerIgn && (
                  <span className="text-foreground-muted font-medium ml-2">{entry.playerIgn}</span>
                )}
              </Td>
              <Td className="font-medium">
                {entry.schoolSlug ? (
                  <Link
                    href={schoolHref(entry.schoolSlug)}
                    className="hover:text-[var(--game-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--game-accent)] rounded transition-colors"
                  >
                    {entry.schoolName}
                  </Link>
                ) : (
                  entry.schoolName
                )}
              </Td>
              <Td className="font-bold text-foreground">0</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    );
  }

  return (
    <Table>
      <thead className="bg-surface-sunken/60 border-b border-line">
        <tr>
          <Th>Rank</Th>
          <Th>Player</Th>
          <Th>School</Th>
          <Th>Points</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((entry) => (
          <Tr key={`${entry.rank}-${entry.playerName}`} interactive>
            <Td className="font-bold">
              <RankCell rank={entry.rank} />
            </Td>
            <Td className="font-bold text-foreground">
              {entry.playerName}
              {entry.playerIgn && (
                <span className="text-foreground-muted font-medium ml-2">{entry.playerIgn}</span>
              )}
            </Td>
            <Td className="font-medium">
              {entry.schoolSlug ? (
                <Link
                  href={schoolHref(entry.schoolSlug)}
                  className="hover:text-[var(--game-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--game-accent)] rounded transition-colors"
                >
                  {entry.schoolName}
                </Link>
              ) : (
                entry.schoolName
              )}
            </Td>
            <Td className="font-bold text-foreground">
              {entry.points ?? pointsFromNotes(entry.notes) ?? '—'}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/*
 * Where a public table's numbers come from, if that is worth saying.
 *
 * Derived rows live in `season_standings` and so come back as `source: 'snapshot'`, which is why
 * the first sentence *replaces* the archive one rather than joining it. "Imported from the league
 * archive" is a false claim about a table this pipeline tallied from match rows itself, and the
 * difference is exactly what a reader needs to weigh the numbers.
 */
function standingsSource(result: SeasonStandingsResult | undefined): string | null {
  if (!result?.outcomesPublic) return null;
  if (isDerivedStandings(result.rows)) return 'Reconstructed from match results';
  return result.source === 'snapshot' ? 'Final standings imported from the league archive.' : null;
}

/** One division's table with the caption saying where its numbers come from. */
function DivisionTable({
  result,
  isIndividualGame,
  schoolHref,
}: {
  result: SeasonStandingsResult | undefined;
  isIndividualGame: boolean;
  schoolHref: (slug: string) => string;
}) {
  const rows = result?.rows ?? [];
  const outcomesPublic = result?.outcomesPublic ?? true;
  // Individual standings layout only applies to games that are inherently individual
  // competitions (no JV split) where player-level results/points are recorded.
  // A single playerName on a team snapshot row will not flip team seasons.
  const isIndividual = isIndividualGame && rows.some((row) => row.playerName !== null || row.points !== null);
  const source = standingsSource(result);

  return (
    <>
      <div className="bg-surface-raised/60 border border-line rounded-2xl overflow-hidden shadow-2xl shadow-black/30">
        {rows.length === 0 ? (
          <div className="text-center p-12 text-foreground-muted text-sm">
            No standings recorded for this season and division yet.
          </div>
        ) : isIndividual ? (
          <PlayerStandingsTable schoolHref={schoolHref} rows={rows} outcomesPublic={outcomesPublic} />
        ) : (
          <TeamStandingsTable
            schoolHref={schoolHref}
            rows={rows}
            standingsFormat={result?.standingsFormat ?? 'divided'}
            outcomesPublic={outcomesPublic}
          />
        )}
      </div>

      {source && <p className="mt-4 text-xs text-foreground-muted font-semibold">{source}</p>}
    </>
  );
}

const divisionTabLabel = (d: string) =>
  d === 'All' ? 'Players' : d === 'JV' ? 'Junior Varsity' : d === COMBINED_DIVISION ? 'Combined table' : d;

export async function renderStandings(game: string, seasonParam?: string) {
  if (!GAME_SLUGS.includes(game as GameSlug)) {
    notFound();
  }

  const gameConfig = GAMES[game as GameSlug];

  // Tournament games manage stages, groups, and standings directly on the bracket view
  if (gameConfig.competitionModel === 'tournament') {
    redirect(seasonPath(game, 'bracket', seasonParam && decodeSegment(seasonParam)));
  }

  // No try/catch here: a failed query must escape, so that it is never cached
  // as an empty page. The route's error boundary handles it instead.
  const { season, pathSeason, options } = await loadSeason(game, 'standings', seasonParam);

  // Every division is rendered now; the tabs choose among them in the browser.
  let divisions: string[] = ['Varsity', 'JV'];
  const results: Record<string, SeasonStandingsResult> = {};
  let standingsFormat: StandingsFormat = 'divided';
  let outcomesPublic = true;

  if (season) {
    divisions = await getSeasonDivisions(season.id);
    const fetched = await Promise.all(divisions.map((d) => getSeasonStandingsFor(season.id, d)));
    divisions.forEach((d, i) => {
      results[d] = fetched[i];
    });
    standingsFormat = fetched[0]?.standingsFormat ?? 'divided';
    outcomesPublic = fetched[0]?.outcomesPublic ?? true;
  }

  const defaultDivision = divisions.includes('Varsity') ? 'Varsity' : divisions[0];
  const isArchived = Boolean(season && !season.isActive);
  const schoolHref = (slug: string) => seasonPath(game, 'teams', pathSeason, slug);

  if (usesBroadcast(game)) {
    const schools = season ? await buildSeasonSchoolsQuery(season.id) : [];
    const logos = new Map(schools.map((s) => [s.name, s.logoUrl]));
    const panel = (d: string) => {
      const result = results[d];
      if (!result || result.rows.length === 0) {
        return <p className="max-w-xl text-xl font-bold leading-snug sm:text-2xl">No standings recorded for this season and division yet.</p>;
      }
      const source = standingsSource(result);
      return (
        <>
          <StandingsTable result={result} caption={`${divisionTabLabel(d)} standings, ${season?.name}`} logos={logos} schoolHref={schoolHref} />
          {source && <p className="mt-5 text-sm text-foreground-muted">{source}</p>}
        </>
      );
    };
    return (
      <BroadcastPage oneLineMasthead={divisions.length < 2}>
        <StandingsBrowser
          key={season?.id}
          game={game as GameSlug}
          tabs={divisions.map((d) => ({ label: divisionTabLabel(d), value: d }))}
          defaultDivision={defaultDivision}
          panels={Object.fromEntries(divisions.map((d) => [d, <Fragment key={d}>{panel(d)}</Fragment>]))}
          seasons={options}
          season={season?.name ?? null}
        >
          {standingsFormat === 'combined' && (
            <p className="mt-6 max-w-2xl leading-relaxed text-foreground-secondary sm:mt-12"><SeasonFormatText /></p>
          )}
          {!outcomesPublic && <p role="note" className="mt-6 text-lg font-bold sm:mt-8">{OUTCOMES_PENDING_NOTICE}</p>}
        </StandingsBrowser>
      </BroadcastPage>
    );
  }

  return (
    <main style={{ '--game-accent': gameConfig.accent.color } as React.CSSProperties}>
      <Section>
        <SectionHeader
          as="h1"
          title={`${gameConfig.displayName} Standings`}
          lead={
            !outcomesPublic
              ? isArchived
                ? `Teams from the ${season?.name} season`
                : 'Teams competing this season'
              : isArchived
                ? `Final standings from the ${season?.name} season`
                : 'Current season standings for all teams'
          }
        />

        <StandingsDivisions
          key={season?.id}
          tabs={divisions.map((d) => ({ label: divisionTabLabel(d), value: d }))}
          defaultDivision={defaultDivision}
          seasonSelect={
            options.length > 1 && season && <SeasonSelect seasons={options} selected={season.name} />
          }
          panels={Object.fromEntries(
            divisions.map((d) => [
              d,
              <DivisionTable
                key={d}
                result={results[d]}
                isIndividualGame={!gameConfig.hasJvSplit}
                schoolHref={schoolHref}
              />,
            ])
          )}
        >
          {/* Sits directly above the table it explains, not up with the system
              notice: it answers "why is one school here twice, and where did the
              division tabs go" at the moment the reader asks it. */}
          {standingsFormat === 'combined' && <SeasonFormatNotice className="mb-4" />}

          {!outcomesPublic && (
            <p className="mb-4 text-sm font-medium text-foreground-secondary" role="note">
              {OUTCOMES_PENDING_NOTICE}
            </p>
          )}
        </StandingsDivisions>
      </Section>
    </main>
  );
}
