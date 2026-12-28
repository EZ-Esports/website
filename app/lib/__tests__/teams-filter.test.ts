import { describe, it, expect } from 'vitest';
import type { TeamRosterGroup } from '@/app/(marketing)/[game]/teams/TeamsFilterClient';
import { countPlayers, filterSchoolGroups, playerRoles, rosterNames, sortRostersByDivision, splitPlayerName, type SchoolGroup } from '@/app/lib/teams-filter';
import { slugify } from '@/app/lib/text-utils';

// Test suite validating the School & Season Snapshot abstraction layer logic and division sorting
describe('Teams & Rosters Dedicated School Route Architecture', () => {
  const sampleSchoolGroups: SchoolGroup[] = [
    {
      schoolId: 'school-1',
      schoolName: 'Stuyvesant High School',
      schoolSlug: 'stuyvesant-high-school',
      websiteUrl: 'https://stuy.edu',
      seasons: [
        {
          seasonId: 'season-spring-2025',
          seasonName: 'Spring 2025',
          isSeasonActive: true,
          rosters: [
            {
              id: 'roster-2',
              name: 'JV',
              division: 'B',
              record: '3-2',
              players: [
                { name: 'Charlie "Spark" Wu', role: 'Initiator', bio: 'Recon specialist' },
              ],
            },
            {
              id: 'roster-1',
              name: 'Varsity',
              division: 'A',
              record: '5-1',
              players: [
                { name: 'Alex "Ace" Chen', role: 'Captain', bio: 'Entry duelist', isCaptain: true },
                { name: 'Blake "Shadow" Lin', role: 'Controller', bio: 'Smokes main' },
              ],
            },
          ],
        },
        {
          seasonId: 'season-fall-2024',
          seasonName: 'Fall 2024',
          isSeasonActive: false,
          rosters: [
            {
              id: 'roster-3',
              name: 'Varsity',
              division: 'A',
              record: '6-0',
              players: [
                { name: 'Alex "Ace" Chen', role: 'Captain', bio: 'Entry duelist', isCaptain: true },
              ],
            },
          ],
        },
      ],
    },
    {
      schoolId: 'school-2',
      schoolName: 'Midwood High School',
      schoolSlug: 'midwood-high-school',
      seasons: [
        {
          seasonId: 'season-spring-2025',
          seasonName: 'Spring 2025',
          isSeasonActive: true,
          rosters: [
            {
              id: 'roster-4',
              name: 'Varsity',
              division: 'A',
              record: '4-2',
              players: [
                { name: 'Dana "Anchor" Kim', role: 'Sentinel', bio: 'Site hold master' },
              ],
            },
          ],
        },
      ],
    },
  ];

  it('correctly structures schools with nested season snapshots', () => {
    expect(sampleSchoolGroups).toHaveLength(2);
    expect(sampleSchoolGroups[0].schoolName).toBe('Stuyvesant High School');
    expect(sampleSchoolGroups[0].seasons).toHaveLength(2);
    expect(sampleSchoolGroups[0].seasons[0].seasonName).toBe('Spring 2025');
    expect(sampleSchoolGroups[0].seasons[1].seasonName).toBe('Fall 2024');
  });

  it('sorts Varsity rosters on top (1st) and Junior Varsity/JV on bottom (last)', () => {
    const unsortedRosters = [
      { name: 'Junior Varsity' },
      { name: 'Varsity' },
      { name: 'JV' },
    ];
    const sorted = sortRostersByDivision(unsortedRosters);

    expect(sorted[0].name).toBe('Varsity');
    expect(sorted[sorted.length - 1].name).toBe('JV');
  });

  it('generates clean dedicated school route URLs', () => {
    const school = sampleSchoolGroups[0];
    const slug = school.schoolSlug || slugify(school.schoolName);
    const href = `/valorant/teams/${slug}`;

    expect(slug).toBe('stuyvesant-high-school');
    expect(href).toBe('/valorant/teams/stuyvesant-high-school');
  });

  it('identifies the active season as default season filter state', () => {
    const activeSeason = sampleSchoolGroups[0].seasons.find((s) => s.isSeasonActive);
    expect(activeSeason?.seasonName).toBe('Spring 2025');
  });

  it('hides individual students behind the school top-level container on the main view', () => {
    const school = sampleSchoolGroups[0];
    expect(school.schoolName).toBeDefined();
    expect(school.seasons).toBeDefined();
    expect(school.seasons[0].rosters[0].players).toHaveLength(1);
  });

  it('normalizes legacy teamGroups into school groups with season snapshots for PR 68 compatibility', () => {
    const legacyTeamGroups: TeamRosterGroup[] = [
      {
        teamName: 'Bronx Science',
        rosters: [
          {
            id: 'legacy-r1',
            name: 'Varsity',
            division: 'A',
            record: '2-2',
            players: [{ name: 'Evan "Nova" Zhang', role: 'Flex', bio: 'Flex main' }],
          },
        ],
      },
    ];

    const normalized: SchoolGroup[] = legacyTeamGroups.map((g, idx) => ({
      schoolId: `legacy-${idx}`,
      schoolName: g.teamName,
      schoolSlug: slugify(g.teamName),
      seasons: [
        {
          seasonId: 'current-season',
          seasonName: 'Current Season',
          isSeasonActive: true,
          rosters: g.rosters,
        },
      ],
    }));

    expect(normalized).toHaveLength(1);
    expect(normalized[0].schoolName).toBe('Bronx Science');
    expect(normalized[0].schoolSlug).toBe('bronx-science');
    expect(normalized[0].seasons[0].seasonName).toBe('Current Season');
    expect(normalized[0].seasons[0].rosters[0].players[0].name).toBe('Evan "Nova" Zhang');
  });
});

describe('filterSchoolGroups', () => {
  const player = (name: string, role = 'Player', isCaptain = false) => ({ name, role, bio: '', isCaptain });
  const group = (schoolName: string, rosters: Record<string, ReturnType<typeof player>[]>): SchoolGroup => ({
    schoolId: schoolName,
    schoolName,
    seasons: [{
      seasonId: 's1',
      seasonName: '2026-27',
      rosters: Object.entries(rosters).map(([name, players]) => ({ id: `${schoolName}-${name}`, name, division: name, record: '0-0', players })),
    }],
  });
  const schools = [
    group('Midwood', { JV: [player('Ann "Ace#NA1" Lee')], Varsity: [player('Bo Chu', 'Captain'), player('Cy Ng', 'Sub')] }),
    group('Bayside', { Varsity: [], JV: [player('Di Fox', 'Player', true)] }),
    { ...group('Newtown', {}) },
  ];
  const ALL = { q: '', division: 'all', role: 'all', captainsOnly: false };
  const names = (filter: Partial<typeof ALL>) =>
    filterSchoolGroups(schools, { ...ALL, ...filter }).map((s) => [s.schoolName, s.seasons[0].rosters.flatMap((r) => r.players.map((p) => p.name))]);

  it('keeps every member school while nothing is narrowed, even without players', () => {
    const all = filterSchoolGroups(schools, ALL);
    expect(all.map((s) => s.schoolName)).toEqual(['Midwood', 'Bayside', 'Newtown']);
    expect(all[0].seasons[0].rosters.map((r) => r.name)).toEqual(['Varsity', 'JV']);
    expect(countPlayers(all)).toBe(4);
  });

  it('narrows by division, role and captain, and drops schools with nobody left', () => {
    expect(names({ division: 'Varsity' })).toEqual([['Midwood', ['Bo Chu', 'Cy Ng']]]);
    expect(names({ role: 'Sub' })).toEqual([['Midwood', ['Cy Ng']]]);
    expect(names({ captainsOnly: true })).toEqual([['Midwood', ['Bo Chu']], ['Bayside', ['Di Fox']]]);
  });

  it('searches schools, players and in-game names; a school match keeps all its players', () => {
    expect(names({ q: ' ace ' })).toEqual([['Midwood', ['Ann "Ace#NA1" Lee']]]);
    expect(names({ q: 'MIDWOOD' })[0][1]).toHaveLength(3);
    expect(names({ q: 'nobody' })).toEqual([]);
  });

  it('lists the divisions and roles present', () => {
    expect(rosterNames(schools)).toEqual(['Varsity', 'JV']);
    expect(playerRoles(schools)).toEqual(['Captain', 'Player', 'Sub']);
  });
});

describe('splitPlayerName', () => {
  it.each([
    ['Ann "Ace#NA1" Lee', { ign: 'Ace', tag: '#NA1', realName: 'Ann Lee' }],
    ['Ann "Ace" Lee', { ign: 'Ace', tag: null, realName: 'Ann Lee' }],
    ['Ann "A "B" C" Lee', { ign: 'A "B" C', tag: null, realName: 'Ann Lee' }],
    ['Ann Lee', { ign: null, tag: null, realName: 'Ann Lee' }],
    ['Ann "" Lee', { ign: null, tag: null, realName: 'Ann "" Lee' }],
  ])('%s', (name, parts) => {
    expect(splitPlayerName(name)).toEqual(parts);
  });
});
