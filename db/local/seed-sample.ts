/**
 * Sample league data for the LOCAL database only (see db/local/server.ts and docs/dev/LOCAL_DB.md).
 *
 * Invented names and `.test` addresses, no real people. It gives every screen something to show:
 *   - Valorant 2026-27 (active, published): 13 member schools with Varsity and JV rosters (captains, substitutes),
 *     three weeks of results and two of upcoming matches in Varsity, and results only in JV; plus "Gamma Sample HS", which is in no season (try Add school), and
 *     "Removed Sample HS", which has rosters but no membership (try Add school to restore it).
 *   - Valorant 2025-26, 2024-25 and 2023-24 (archived, published): full double round robins with standings
 *     snapshots and a different champion each; 2022-23 (archived) has matches and no standings.
 *   - League of Legends 2026-27 (active, not published) and 2025-26 (archived, published): three schools.
 *   - TETR.IO 2026-27 (active, tournament game): two schools with players, no bracket.
 *
 * Writes only through requireLocalUrl(): loopback, never DATABASE_URL, never `.env`. Refuses to run twice
 * (it stops when any game exists); start the database with --fresh for a clean slate.
 *
 *   npm run db:local:seed
 */
import postgres from 'postgres';
import { requireLocalUrl } from './target';
import { formatNY, parseEastern } from '../../app/lib/dates';

type Sql = postgres.Sql;

const SCHOOLS = [
  'Alpha Sample HS', 'Bravo Technical Sample High School', 'Charlie Sample HS', 'Delta Sample High School', 'Echo Sample HS',
  'Foxtrot Sample High School for Arts and Sciences', 'Golf Sample HS', 'Hotel Sample HS', 'Gamma Sample HS', 'Removed Sample HS',
  'India Sample High School', 'Juliet Sample High School of Environmental Studies', 'Kilo Sample HS',
  'Lima Preparatory Sample High School', 'Mike Sample HS',
];
/** Indexes into SCHOOLS of the current Valorant season's members. */
const MEMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14];

/**
 * Invented crests, as data URIs so they need no storage, in the shapes real school logos come in. Dark
 * wordmarks and white seals are the ones a dark page gets wrong. Schools not listed have none, on purpose.
 */
const svg = (width: number, height: number, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Georgia,serif" font-weight="700" text-anchor="middle">${body}</svg>`)}`;
const seal = (color: string, letter: string) =>
  `<circle cx="100" cy="100" r="97" fill="#fff" stroke="${color}" stroke-width="6"/><circle cx="100" cy="100" r="70" fill="none" stroke="${color}" stroke-width="4"/><text x="100" y="131" font-size="90" fill="${color}">${letter}</text>`;
const LOGOS: Record<number, string> = {
  // Wide, thin, dark lettering on transparent.
  0: svg(400, 90, '<path d="M10 45H90L110 20H290L310 45H390" fill="none" stroke="#0c3b2e" stroke-width="6"/><text x="200" y="76" font-size="38" letter-spacing="2" fill="#0c3b2e">ALPHA SAMPLE</text>'),
  // Round white seal on transparent.
  1: svg(200, 200, seal('#0b1f3a', 'B')),
  // Opaque white square.
  2: svg(200, 200, '<rect width="200" height="200" fill="#fff"/><path d="M100 20L175 60V130L100 180L25 130V60Z" fill="#5b4b46"/><text x="100" y="128" font-size="80" fill="#fff">C</text>'),
  // Seal exported with black corners.
  4: svg(200, 200, `<rect width="200" height="200" fill="#000"/>${seal('#6b3fa0', 'E')}`),
  // Solid coloured rectangle.
  5: svg(300, 180, '<rect width="300" height="180" fill="#e0312b"/><text x="150" y="128" font-size="110" fill="#111">Fx</text>'),
  // White artwork on transparent, made for a dark page.
  7: svg(200, 200, '<path d="M100 10L185 55V145L100 190L15 145V55Z" fill="none" stroke="#fff" stroke-width="12"/><text x="100" y="131" font-size="90" fill="#fff">H</text>'),
  10: svg(200, 200, seal('#8a1c1c', 'I')),
  // Tall, narrow crest.
  11: svg(120, 200, '<path d="M8 8H112V120C112 160 60 192 60 192S8 160 8 120Z" fill="#1d5c3a" stroke="#d9b44a" stroke-width="8"/><text x="60" y="118" font-size="78" fill="#d9b44a">J</text>'),
  13: svg(360, 120, '<text x="180" y="82" font-size="58" fill="#123a7a">LIMA PREP</text>'),
};
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function one<T = { id: string }>(sql: Sql, q: ReturnType<Sql>): Promise<T> {
  const rows = (await q) as unknown as T[];
  return rows[0];
}

export async function seedSample(sql: Sql): Promise<void> {
  const existing = await sql`select 1 from games limit 1`;
  if (existing.length > 0) throw new Error('The local database already has games. Start it with --fresh to reseed.');

  const game = async (s: string, name: string, short: string) =>
    (await one(sql, sql`insert into games (slug, display_name, short_name) values (${s}, ${name}, ${short}) returning id`)).id;
  const valorant = await game('valorant', 'Valorant', 'VAL');
  const lol = await game('league-of-legends', 'League of Legends', 'LoL');
  const tetris = await game('tetris', 'TETR.IO', 'TETR');

  const season = async (gameId: string, name: string, active: boolean, published: boolean) =>
    (
      await one(
        sql,
        sql`insert into seasons (game_id, name, is_active, outcomes_finalized_at) values (${gameId}, ${name}, ${active}, ${published ? sql`now()` : null}) returning id`,
      )
    ).id;
  const val2223 = await season(valorant, '2022-23', false, true);
  const val2324 = await season(valorant, '2023-24', false, true);
  const val2425 = await season(valorant, '2024-25', false, true);
  const val2526 = await season(valorant, '2025-26', false, true);
  const val2627 = await season(valorant, '2026-27', true, true);
  const lol2627 = await season(lol, '2026-27', true, false);
  const lol2526 = await season(lol, '2025-26', false, true);
  const tetris2627 = await season(tetris, '2026-27', true, true);

  const schools: string[] = [];
  for (const [i, name] of SCHOOLS.entries()) {
    schools.push((await one(sql, sql`insert into schools (name, slug, display_order, logo_url) values (${name}, ${slug(name)}, ${i}, ${LOGOS[i] ?? null}) returning id`)).id);
  }

  const member = async (schoolId: string, first: string, last: string, extra: { email?: string; schoolEmail?: string } = {}) =>
    (
      await one(
        sql,
        sql`insert into members (first_name, last_name, school_id, email, school_email, graduation_year)
            values (${first}, ${last}, ${schoolId}, ${extra.email ?? null}, ${extra.schoolEmail ?? null}, 2027) returning id`,
      )
    ).id;

  /** Membership plus Varsity (A) and JV (B) rosters; returns the two roster ids. */
  const enter = async (schoolId: string, gameId: string, seasonId: string, withMembership = true) => {
    if (withMembership) {
      await sql`insert into season_schools (school_id, game_id, season_id) values (${schoolId}, ${gameId}, ${seasonId}) on conflict do nothing`;
    }
    const varsity = (await one(sql, sql`insert into rosters (school_id, game_id, season_id, name, division) values (${schoolId}, ${gameId}, ${seasonId}, 'Varsity', 'A') returning id`)).id;
    const jv = (await one(sql, sql`insert into rosters (school_id, game_id, season_id, name, division) values (${schoolId}, ${gameId}, ${seasonId}, 'JV', 'B') returning id`)).id;
    return { varsity, jv };
  };
  /** `starters` players, the first of them captain, then `subs` substitutes. Every fourth has no in-game name. */
  const withEmail = new Set<string>();
  const addPlayers = async (schoolId: string, rosterId: string, tag: string, starters: number, subs = 0) => {
    // Addresses are unique, so only a tag's first captain has one.
    const email = withEmail.has(tag) ? {} : { email: `${slug(tag)}-1@example.test`, schoolEmail: `${slug(tag)}-1@nycstudents.net` };
    withEmail.add(tag);
    for (let n = 1; n <= starters + subs; n++) {
      const id = await member(schoolId, `Player${n}`, tag, n === 1 ? email : {});
      const role = n === 1 ? 'captain' : n > starters ? 'sub' : 'player';
      await sql`insert into players (roster_id, member_id, role, is_captain, ign) values (${rosterId}, ${id}, ${role}, ${n === 1}, ${n % 4 === 0 ? null : `${tag}${n}#0000`})`;
    }
  };

  // Valorant 2026-27: MEMBERS are entered; school 9 has rosters but no membership.
  const rosters2627: Array<{ varsity: string; jv: string }> = [];
  for (const i of MEMBERS) {
    const r = await enter(schools[i], valorant, val2627);
    rosters2627[i] = r;
    const tag = SCHOOLS[i].split(' ')[0];
    await addPlayers(schools[i], r.varsity, tag, 5, i % 3 === 0 ? 2 : 1);
    // One school has registered a JV squad without players.
    if (i !== 14) await addPlayers(schools[i], r.jv, `${tag}JV`, 5, i % 2);
  }
  const removed = await enter(schools[9], valorant, val2627, false);
  await addPlayers(schools[9], removed.varsity, 'Removed', 5);

  // League of Legends: three schools, in an unpublished current season and a published past one.
  for (let i = 0; i < 3; i++) {
    const r = await enter(schools[i], lol, lol2627);
    await addPlayers(schools[i], r.varsity, `${SCHOOLS[i].split(' ')[0]}LoL`, 5, 1);
  }
  for (let i = 0; i < 2; i++) {
    await sql`insert into season_schools (school_id, game_id, season_id) values (${schools[i]}, ${tetris}, ${tetris2627})`;
    const roster = await one(sql, sql`insert into rosters (school_id, game_id, season_id, name, division) values (${schools[i]}, ${tetris}, ${tetris2627}, 'All', 'All') returning id`);
    await addPlayers(schools[i], roster.id, `${SCHOOLS[i].split(' ')[0]}Tetr`, 3);
  }

  /** 8:00 PM Eastern, `offsetDays` from today. */
  const eightPm = (offsetDays: number) =>
    parseEastern(`${formatNY(new Date(Date.now() + offsetDays * 24 * 3600 * 1000), 'ymd')} 20:00`).toISOString();
  const match = (seasonId: string, home: string, away: string, offsetDays: number, score: [number, number] | null) =>
    sql`insert into matches (season_id, home_roster_id, away_roster_id, scheduled_at, home_score, away_score, status)
        values (${seasonId}, ${home}, ${away}, ${eightPm(offsetDays)}, ${score?.[0] ?? null}, ${score?.[1] ?? null}, ${score ? 'completed' : 'scheduled'})`;
  const pairs: Array<[number, number, number, [number, number] | null]> = [
    [0, 4, -21, [2, 0]], [1, 5, -21, [2, 1]], [2, 6, -21, [0, 2]], [3, 7, -21, [1, 1]],
    [0, 1, -14, [2, 0]], [2, 3, -14, [1, 2]], [4, 5, -14, [2, 1]], [6, 7, -14, [0, 2]],
    [0, 2, -7, [2, 1]], [1, 3, -7, [2, 0]], [4, 6, -7, [1, 2]], [5, 7, -7, [2, 0]],
    [0, 3, 7, null], [1, 2, 7, null], [4, 7, 7, null], [5, 6, 7, null],
    [0, 5, 14, null], [1, 4, 14, null], [2, 7, 14, null], [3, 6, 14, null],
    [10, 11, -20, [2, 1]], [12, 13, -20, [1, 2]], [14, 10, -13, [2, 1]], [11, 12, -13, [0, 2]],
    [13, 14, -6, [1, 2]], [10, 12, -6, [2, 0]], [11, 13, 8, null], [12, 14, 8, null], [10, 13, 15, null], [11, 14, 15, null],
  ];
  /** Junior Varsity: results and nothing upcoming, so the JV hub shows its latest-result state. */
  const jvPairs: Array<[number, number, number, [number, number]]> = [
    [0, 1, -13, [2, 0]], [2, 3, -13, [0, 2]], [4, 5, -13, [2, 1]], [0, 3, -6, [1, 2]], [5, 1, -6, [2, 0]],
  ];
  for (const [h, a, d, score] of pairs) {
    await match(val2627, rosters2627[h].varsity, rosters2627[a].varsity, d, score);
  }
  for (const [h, a, d, score] of jvPairs) {
    await match(val2627, rosters2627[h].jv, rosters2627[a].jv, d, score);
  }
  // A match against the school that is NOT a member: staff see it, the public does not.
  await match(val2627, rosters2627[0].varsity, removed.varsity, -3, [2, 0]);

  /**
   * A past season: every pair of `field` plays home and away, one match day a week, and whoever is earlier in
   * `field` wins. With `standings`, the table is stored as a snapshot, so the first school is the champion.
   */
  const pastSeason = async (gameId: string, seasonId: string, field: number[], endedDaysAgo: number, standings: boolean) => {
    const entered = new Map<number, { varsity: string; jv: string }>();
    for (const i of field) {
      const r = await enter(schools[i], gameId, seasonId);
      entered.set(i, r);
      await addPlayers(schools[i], r.varsity, SCHOOLS[i].split(' ')[0], 5, 1);
    }
    const games = field.flatMap((home, h) => field.flatMap((away, a) => (h === a ? [] : [{ home, away, homeWins: h < a, close: (h + a) % 3 === 0 }])));
    const record = new Map(field.map((i) => [i, { wins: 0, losses: 0 }]));
    for (const [n, g] of games.entries()) {
      const day = -endedDaysAgo - 7 * Math.floor((games.length - 1 - n) / 5);
      const lost = g.close ? 1 : 0;
      await match(seasonId, entered.get(g.home)!.varsity, entered.get(g.away)!.varsity, day, g.homeWins ? [2, lost] : [lost, 2]);
      record.get(g.homeWins ? g.home : g.away)!.wins++;
      record.get(g.homeWins ? g.away : g.home)!.losses++;
    }
    if (!standings) return;
    for (const [n, i] of field.entries()) {
      const { wins, losses } = record.get(i)!;
      await sql`insert into season_standings (season_id, school_id, division, rank, wins, losses, games_played, win_pct)
                values (${seasonId}, ${schools[i]}, 'Varsity', ${n + 1}, ${wins}, ${losses}, ${wins + losses}, ${wins / (wins + losses)})`;
    }
  };
  await pastSeason(valorant, val2526, [0, 1, 2, 3, 4, 5], 220, true);
  await pastSeason(valorant, val2425, [4, 0, 10, 1, 3, 11, 2], 585, true);
  await pastSeason(valorant, val2324, [12, 4, 1, 0], 950, true);
  await pastSeason(valorant, val2223, [1, 2, 3], 1315, false);
  await pastSeason(lol, lol2526, [2, 0, 1], 220, true);

  console.log(`Seeded: ${SCHOOLS.length} schools, 3 games, Valorant 2026-27 with ${MEMBERS.length} member schools and four past seasons.`);
}

async function main(): Promise<void> {
  const url = requireLocalUrl();
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    await seedSample(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (process.argv[1] && /db[\\/]local[\\/]seed-sample\.ts$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
