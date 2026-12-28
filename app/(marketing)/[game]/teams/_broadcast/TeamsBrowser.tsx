'use client';

import { useMemo, useRef } from 'react';
import Link from 'next/link';
import { FiSearch, FiX } from 'react-icons/fi';
import type { SeasonOption } from '@/app/components/ui/SeasonSelect';
import { pickOption, useUrlFilters } from '@/app/components/ui/useUrlFilters';
import { focusInView } from '@/app/components/broadcast/bringToView';
import Masthead from '@/app/components/broadcast/Masthead';
import Picker from '@/app/components/broadcast/Picker';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import SeasonPicker from '@/app/components/broadcast/SeasonPicker';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import { cx } from '@/app/lib/cx';
import { seasonPath } from '@/app/lib/season-routes';
import { countPlayers, filterSchoolGroups, isNarrowed, playerRoles, rosterNames, splitPlayerName, type SchoolGroup } from '@/app/lib/teams-filter';
import { slugify } from '@/app/lib/text-utils';
import type { GameSlug } from '@/app/types';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './teams.module.css';

const NO_FILTERS = { q: '', division: 'all', role: 'all', captains: '' };
const NAMES_SHOWN = 6;

const rosterLabel = (name: string) => (name === 'JV' ? 'Junior Varsity' : name);
const playerLabel = (name: string) => {
  const { ign, realName } = splitPlayerName(name);
  return ign ? `${realName} (${ign})` : realName;
};
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

interface TeamsBrowserProps {
  game: GameSlug;
  /** The schools of one season. */
  schools: SchoolGroup[];
  seasons: SeasonOption[];
  season: string | null;
  /** Path key of the shown season, null for the current one; school links stay in it. */
  pathSeason: string | null;
}

export default function TeamsBrowser({ game, schools, seasons, season, pathSeason }: TeamsBrowserProps) {
  const { filters, setFilters, urlSync } = useUrlFilters(NO_FILTERS);
  const search = useRef<HTMLInputElement>(null);
  /** The clear buttons disappear once pressed, so focus goes to the search field. */
  const clear = (patch: Partial<typeof NO_FILTERS>) => {
    setFilters(patch);
    if (search.current) focusInView(search.current);
  };
  const divisions = useMemo(() => rosterNames(schools), [schools]);
  const roles = useMemo(() => playerRoles(schools), [schools]);

  const { q } = filters;
  const division = pickOption(filters.division, divisions, 'all');
  const role = pickOption(filters.role, roles, 'all');
  const captainsOnly = filters.captains === '1';
  const shown = useMemo(
    () => filterSchoolGroups(schools, { q, division, role, captainsOnly }),
    [schools, q, division, role, captainsOnly]
  );
  const playersBySchool = useMemo(() => new Map(schools.map((s) => [s.schoolId, countPlayers([s])])), [schools]);
  const narrowed = isNarrowed({ q, division, role, captainsOnly });
  // Division alone picks whole rosters. Anything finer picks players, who are then worth naming.
  const picksPlayers = q.trim() !== '' || role !== 'all' || captainsOnly;

  return (
    <>
      {urlSync}
      <Masthead game={game} title="Teams" aside={season && <SeasonPicker seasons={seasons} selected={season} />}>
        {divisions.length > 1 && (
          <SlashTabs
            ariaLabel="Division"
            active={division}
            tabs={[{ value: 'all', label: 'All' }, ...divisions.map((value) => ({ value, label: rosterLabel(value) }))]}
            onSelect={(value) => setFilters({ division: value })}
          />
        )}
      </Masthead>

      <div className={styles.filters}>
        <div className={styles.search}>
          <FiSearch aria-hidden="true" className="shrink-0 text-xl" />
          <input
            ref={search}
            type="text"
            value={q}
            onChange={(event) => setFilters({ q: event.target.value }, 300)}
            placeholder="School, player or in-game name"
            aria-label="Search schools, players and in-game names"
          />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => clear({ q: '' })} className={cx(b.focus, 'grid h-12 w-12 shrink-0 cursor-pointer place-items-center text-xl')}>
              <FiX aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center px-3.5">
          {roles.length > 0 && (
            <Picker
              label="Player role"
              options={[{ value: 'all', label: 'All roles' }, ...roles.map((value) => ({ value, label: value }))]}
              selected={role}
              onSelect={(value) => setFilters({ role: value })}
              className={b.tab}
            />
          )}
          <button type="button" aria-pressed={captainsOnly} onClick={() => setFilters({ captains: captainsOnly ? '' : '1' })} className={b.tab}>
            Captains only
          </button>
        </div>
      </div>

      <div className="mt-4 flex min-h-11 flex-wrap items-center gap-x-6 sm:mt-6">
        <p role="status" className="font-bold">
          {plural(shown.length, 'school')}, {plural(countPlayers(shown), 'player')}
        </p>
        {narrowed && (
          <button type="button" onClick={() => clear(NO_FILTERS)} className={cx(b.textLink, 'min-h-11 cursor-pointer font-bold text-accent underline-offset-4 hover:underline')}>
            Clear filters
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 text-xl font-bold leading-snug sm:text-2xl">
          {narrowed ? 'No schools match these filters.' : 'No schools are entered in this season yet.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {shown.map((school) => {
            const rosters = school.seasons.flatMap((s) => s.rosters);
            const players = rosters.flatMap((r) => r.players);
            // A search that matched the school itself keeps every player, and says nothing about them.
            const names = picksPlayers && players.length < (playersBySchool.get(school.schoolId) ?? 0) ? players.map((p) => playerLabel(p.name)) : [];
            return (
              <li key={school.schoolId} className={b.row}>
                <Link href={seasonPath(game, 'teams', pathSeason, school.schoolSlug || slugify(school.schoolName))} className={cx(b.focus, styles.school)}>
                  <SchoolMark name={school.schoolName} logoUrl={school.logoUrl ?? null} className={styles.mark} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-balance text-lg font-extrabold leading-tight sm:text-2xl">{school.schoolName}</h2>
                    <p className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5 text-sm font-semibold text-foreground-secondary sm:text-base">
                      {rosters.length === 0 && 'No rosters yet'}
                      {rosters.map((roster) => (
                        <span key={roster.id}>
                          {rosterLabel(roster.name)} <span className={cx(b.digits, 'font-extrabold text-foreground')}>{roster.players.length}</span>
                          <span className="sr-only"> {roster.players.length === 1 ? 'player' : 'players'}</span>
                        </span>
                      ))}
                    </p>
                    {names.length > 0 && (
                      <p className="mt-1.5 text-sm font-semibold text-accent sm:text-base">
                        {names.slice(0, NAMES_SHOWN).join(', ')}
                        {names.length > NAMES_SHOWN && ` and ${names.length - NAMES_SHOWN} more`}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
