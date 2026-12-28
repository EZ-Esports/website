/** Pure filtering for the Teams & Rosters pages: the data is all in the page, and the browser narrows it. */

export interface PlayerItem {
  name: string;
  role: string;
  bio: string;
  isCaptain?: boolean;
}

export interface RosterItem {
  id: string;
  name: string;
  division: string;
  record: string;
  players: PlayerItem[];
}

export interface SeasonTeamSnapshot {
  seasonId: string;
  seasonName: string;
  isSeasonActive?: boolean;
  rosters: RosterItem[];
}

export interface SchoolGroup {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  seasons: SeasonTeamSnapshot[];
}

export interface TeamsFilter {
  q: string;
  /** A roster name, or `all`. */
  division: string;
  /** A player role, or `all`. */
  role: string;
  captainsOnly: boolean;
}

/** Division sort helper: Varsity on top (1), Junior Varsity on bottom (100) */
export function sortRostersByDivision<T extends { name: string }>(rosters: T[]): T[] {
  const getRank = (name: string) => {
    const lower = name.toLowerCase().trim();
    if (lower === 'varsity' || (lower.includes('varsity') && !lower.includes('junior'))) return 1;
    if (lower === 'jv' || lower.includes('junior varsity') || lower.includes('junior')) return 100;
    return 50;
  };
  return [...rosters].sort((a, b) => getRank(a.name) - getRank(b.name));
}

const allRosters = (schools: SchoolGroup[]) => schools.flatMap((school) => school.seasons.flatMap((season) => season.rosters));

/** The roster names present, Varsity first and JV last. */
export function rosterNames(schools: SchoolGroup[]): string[] {
  const names = new Set(allRosters(schools).map((roster) => roster.name).filter(Boolean));
  return sortRostersByDivision([...names].map((name) => ({ name }))).map((item) => item.name);
}

/** The player roles present, alphabetically. */
export function playerRoles(schools: SchoolGroup[]): string[] {
  return [...new Set(allRosters(schools).flatMap((roster) => roster.players.map((player) => player.role)).filter(Boolean))].sort();
}

export const countPlayers = (schools: SchoolGroup[]): number =>
  allRosters(schools).reduce((total, roster) => total + roster.players.length, 0);

export const isCaptain = (player: PlayerItem): boolean => player.role === 'Captain' || Boolean(player.isCaptain);

export const isNarrowed = ({ q, division, role, captainsOnly }: TeamsFilter): boolean =>
  q.trim() !== '' || division !== 'all' || role !== 'all' || captainsOnly;

/** The schools, rosters and players that match, with rosters sorted Varsity first. */
export function filterSchoolGroups(schools: SchoolGroup[], filter: TeamsFilter): SchoolGroup[] {
  const { division, role, captainsOnly } = filter;
  const q = filter.q.trim().toLowerCase();
  // Membership alone makes a school visible (spec-060): a roster with no players, or a season with no rosters, is only
  // dropped while a filter is narrowing the list to something it cannot match.
  const pruneEmpty = isNarrowed(filter);

  return schools
    .map((school) => {
      const schoolNameMatches = q ? school.schoolName.toLowerCase().includes(q) : false;

      const filteredSeasons = school.seasons
        .map((season) => {
          const seasonNameMatches = q ? season.seasonName.toLowerCase().includes(q) : false;

          const filteredRosters = sortRostersByDivision(
            season.rosters.filter((roster) => {
              if (division === 'all') return true;
              return roster.name.toLowerCase() === division.toLowerCase();
            })
          )
            .map((roster) => {
              const rosterNameMatches = q ? roster.name.toLowerCase().includes(q) : false;

              const filteredPlayers = roster.players.filter((player) => {
                // Role filter
                if (role !== 'all' && player.role !== role) {
                  return false;
                }

                // Captains only filter
                if (captainsOnly && !isCaptain(player)) {
                  return false;
                }

                // Search query filter: match school name, season name, roster name, player name, role, or bio
                if (!q || schoolNameMatches || seasonNameMatches || rosterNameMatches) return true;

                const nameMatch = player.name.toLowerCase().includes(q);
                const roleMatch = player.role.toLowerCase().includes(q);
                const bioMatch = player.bio.toLowerCase().includes(q);

                return nameMatch || roleMatch || bioMatch;
              });

              return {
                ...roster,
                players: filteredPlayers,
              };
            })
            .filter((roster) => !pruneEmpty || roster.players.length > 0);

          return {
            ...season,
            rosters: filteredRosters,
          };
        })
        .filter((season) => !pruneEmpty || season.rosters.length > 0);

      return {
        ...school,
        seasons: filteredSeasons,
      };
    })
    .filter((school) => school.seasons.length > 0);
}

export interface PlayerName {
  ign: string | null;
  /** A Riot ID's tag, "#NA1". */
  tag: string | null;
  realName: string;
}

/** Splits the one string the teams reads send, `First "IGN#TAG" Last`, back into its parts. */
export function splitPlayerName(name: string): PlayerName {
  const open = name.indexOf('"');
  const close = name.lastIndexOf('"');
  const handle = close > open ? name.slice(open + 1, close).trim() : '';
  if (!handle) return { ign: null, tag: null, realName: name };
  const realName = `${name.slice(0, open).trim()} ${name.slice(close + 1).trim()}`.trim();
  const hash = handle.lastIndexOf('#');
  return hash > 0
    ? { ign: handle.slice(0, hash), tag: handle.slice(hash), realName }
    : { ign: handle, tag: null, realName };
}
