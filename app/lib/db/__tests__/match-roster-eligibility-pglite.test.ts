/**
 * Which Riot IDs may play for each side of a league match (spec-067), against an in-memory PGlite
 * built from db/migrations/*.sql: a Varsity roster also draws on the JV roster(s) of the same
 * school, game and season; nothing else is pooled, and never the other way round.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../schema';
import { applyMigrations } from '../../../../db/__tests__/helpers/pglite-migrations';
import { normalizeHenrikMatch } from '../../match-results/henrik-schema';
import { attributeGame, riotIdKey, type RosterRiotIds } from '../../match-results/series';
import { henrikPayload, playersFor, uuid } from '../../match-results/__tests__/fixtures';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../index', () => ({
  get db() {
    return holder.db;
  },
}));

let client: PGlite;
let lib: typeof import('../match-results');
let n = 0;

const id = async (text: string, params: unknown[] = []) => ((await client.query(text, params)).rows[0] as { id: string }).id;

const school = (slug: string) => id(`insert into schools (name, slug) values ($1, $1) returning id`, [slug]);
const game = (slug: string) => id(`insert into games (slug, display_name, short_name) values ($1, $1, $1) returning id`, [slug]);
const season = (gameId: string, name: string) =>
  id(`insert into seasons (game_id, name, is_active) values ($1, $2, false) returning id`, [gameId, name]);
const roster = (schoolId: string, gameId: string, seasonId: string, name: string, division: string) =>
  id(`insert into rosters (school_id, game_id, season_id, name, division) values ($1, $2, $3, $4, $5) returning id`, [
    schoolId, gameId, seasonId, name, division,
  ]);

/** Puts a new member on the roster. `ign` and `verified` are Riot game names (tag NA1). */
async function player(rosterId: string, schoolId: string, opts: { ign?: string; verified?: string; role?: string } = {}) {
  n += 1;
  const memberId = await id(`insert into members (first_name, last_name, school_id) values ($1, 'Test', $2) returning id`, [`P${n}`, schoolId]);
  await client.query(`insert into players (roster_id, member_id, ign, role) values ($1, $2, $3, $4)`, [
    rosterId, memberId, opts.ign ? `${opts.ign}#NA1` : null, opts.role ?? 'player',
  ]);
  if (opts.verified) {
    await client.query(
      `insert into player_identities (member_id, provider, provider_user_id, provider_username) values ($1, 'riot', $2, $2)`,
      [memberId, `${opts.verified}#NA1`],
    );
  }
}

const keys = (...names: string[]) => names.map((name) => riotIdKey(name, 'NA1')).sort();
const sorted = (set: ReadonlySet<string>) => [...set].sort();

/** A custom game with the given line-ups: home on Red, away on Blue. */
const gameOf = (red: string[], blue: string[]) =>
  normalizeHenrikMatch(henrikPayload({ matchId: uuid(1), players: [...playersFor(red, 'Red'), ...playersFor(blue, 'Blue')] }));

/** Rosters for the two match pairs, keyed the way the admin UI ('A'/'B') and the archive ('Varsity'/'JV') spell divisions. */
let varsity: { home: string; away: string };
let jv: { home: string; away: string };
let all: { home: string; away: string };
let legacy: { home: string; away: string };

beforeAll(async () => {
  client = new PGlite();
  await applyMigrations(client);
  holder.db = drizzle(client, { schema });
  lib = await import('../match-results');

  const alpha = await school('alpha');
  const beta = await school('beta');
  const gamma = await school('gamma');
  const val = await game('val');
  const other = await game('other');
  const current = await season(val, '2026-27');
  const previous = await season(val, '2025-26');
  const otherSeason = await season(other, '2026-27');

  varsity = {
    home: await roster(alpha, val, current, 'Varsity', 'Varsity'),
    away: await roster(beta, val, current, 'Varsity', 'Varsity'),
  };
  jv = {
    home: await roster(alpha, val, current, 'JV', 'JV'),
    away: await roster(beta, val, current, 'JV', 'JV'),
  };
  await player(varsity.home, alpha, { ign: 'AlphaV' });
  await player(varsity.away, beta, { ign: 'BetaV' });
  await player(jv.home, alpha, { ign: 'AlphaJ' });
  await player(jv.home, alpha, { verified: 'AlphaJVerified', role: 'sub' });
  await player(jv.home, alpha, { ign: 'AlphaJCoach', verified: 'AlphaJCoachVerified', role: 'coach' });
  await player(jv.away, beta, { ign: 'BetaJ' });

  // Rosters that must never leak into a 2026-27 match between alpha and beta.
  await player(await roster(gamma, val, current, 'JV', 'JV'), gamma, { ign: 'GammaJ' });
  await player(await roster(alpha, val, previous, 'JV', 'JV'), alpha, { ign: 'AlphaOldJ' });
  await player(await roster(alpha, other, otherSeason, 'JV', 'JV'), alpha, { ign: 'AlphaOtherGameJ' });
  await player(await roster(alpha, val, current, 'Varsity 2', 'Varsity'), alpha, { ign: 'AlphaV2' });
  await player(await roster(alpha, val, current, 'Open', 'All'), alpha, { ign: 'AlphaOpen' });

  // The raw 'A' / 'B' spellings Admin -> Roster writes.
  const legacySeason = await season(val, '2024-25');
  legacy = {
    home: await roster(alpha, val, legacySeason, 'Varsity', 'A'),
    away: await roster(beta, val, legacySeason, 'Varsity', 'A'),
  };
  const legacyJvHome = await roster(alpha, val, legacySeason, 'JV', 'B');
  await player(legacy.home, alpha, { ign: 'LegacyAlphaV' });
  await player(legacy.away, beta, { ign: 'LegacyBetaV' });
  await player(legacyJvHome, alpha, { ign: 'LegacyAlphaJ' });
  await player(await roster(alpha, val, legacySeason, 'JV 2', 'JV'), alpha, { ign: 'LegacyAlphaJ2' });

  const allSeason = await season(val, '2023-24');
  all = {
    home: await roster(alpha, val, allSeason, 'Open', 'All'),
    away: await roster(beta, val, allSeason, 'Open', 'All'),
  };
  await player(all.home, alpha, { ign: 'AlphaAll' });
  await player(await roster(alpha, val, allSeason, 'JV', 'JV'), alpha, { ign: 'AlphaAllSeasonJ' });
});

afterAll(async () => {
  await client.close();
});

const idsFor = (match: { home: string; away: string }): Promise<RosterRiotIds> => lib.getMatchRosterRiotIds(match.home, match.away);

describe('getMatchRosterRiotIds: Varsity match', () => {
  it('adds each school\'s own JV players (in-game name and verified Riot identity), and no one else', async () => {
    const ids = await idsFor(varsity);
    // No coach, other school, other season, other game, second Varsity or 'All' roster.
    expect(sorted(ids.home)).toEqual(keys('AlphaV', 'AlphaJ', 'AlphaJVerified'));
    expect(sorted(ids.away)).toEqual(keys('BetaV', 'BetaJ'));
  });

  it('accepts a game with a JV sub on each side', async () => {
    const result = attributeGame(gameOf(['AlphaV', 'AlphaJ', 'AlphaJVerified'], ['BetaV', 'BetaJ']), await idsFor(varsity));
    expect(result).toEqual({ ok: true, attribution: { rosterBySide: { Red: 'home', Blue: 'away' } } });
  });

  it.each(['AlphaJCoach', 'AlphaJCoachVerified', 'GammaJ', 'AlphaOldJ', 'AlphaOtherGameJ'])('refuses %s', async (outsider) => {
    const result = attributeGame(gameOf(['AlphaV', outsider], ['BetaV']), await idsFor(varsity));
    expect(result).toEqual({ ok: false, error: `The Red team has a player who is not on the roster: ${outsider}#NA1.` });
  });

  it('still refuses a side mixing both schools through their JV players', async () => {
    const result = attributeGame(gameOf(['AlphaV', 'BetaJ'], ['BetaV']), await idsFor(varsity));
    expect(result.ok === false && result.error).toContain("mixes players from both schools' rosters");
  });

  it("understands the 'A' / 'B' spellings and pools every JV roster of the school", async () => {
    const ids = await idsFor(legacy);
    expect(sorted(ids.home)).toEqual(keys('LegacyAlphaV', 'LegacyAlphaJ', 'LegacyAlphaJ2'));
    expect(sorted(ids.away)).toEqual(keys('LegacyBetaV'));
  });
});

describe('getMatchRosterRiotIds: JV and All matches', () => {
  it('a JV match counts only the JV rosters', async () => {
    const ids = await idsFor(jv);
    expect(sorted(ids.home)).toEqual(keys('AlphaJ', 'AlphaJVerified'));
    expect(sorted(ids.away)).toEqual(keys('BetaJ'));
  });

  it('refuses a Varsity player in a JV match', async () => {
    const result = attributeGame(gameOf(['AlphaJ', 'AlphaV'], ['BetaJ']), await idsFor(jv));
    expect(result).toEqual({ ok: false, error: 'The Red team has a player who is not on the roster: AlphaV#NA1.' });
  });

  it("a legacy 'B' match roster counts only itself", async () => {
    const legacyJv = (await client.query(`select id from rosters where division = 'B'`)).rows[0] as { id: string };
    const ids = await lib.getMatchRosterRiotIds(legacyJv.id, legacy.away);
    expect(sorted(ids.home)).toEqual(keys('LegacyAlphaJ'));
  });

  it('decides each side from its own match roster', async () => {
    const ids = await lib.getMatchRosterRiotIds(varsity.home, jv.away);
    expect(sorted(ids.home)).toEqual(keys('AlphaV', 'AlphaJ', 'AlphaJVerified'));
    expect(sorted(ids.away)).toEqual(keys('BetaJ'));
  });

  it("an 'All' match roster counts only itself", async () => {
    const ids = await idsFor(all);
    expect(sorted(ids.home)).toEqual(keys('AlphaAll'));
    expect(sorted(ids.away)).toEqual([]);
  });
});
