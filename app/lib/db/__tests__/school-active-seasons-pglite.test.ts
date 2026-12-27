/**
 * getSchoolActiveSeasons against an in-memory PGlite built from db/migrations/*.sql: only the
 * school's own memberships, only in active seasons, ordered by game name.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../schema';
import { applyMigrations } from '../../../../db/__tests__/helpers/pglite-migrations';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('../index', () => ({
  get db() {
    return holder.db;
  },
}));

let client: PGlite;
let lib: typeof import('../reschedules');

async function insert(sql: string, params: unknown[]) {
  return ((await client.query(`${sql} returning id`, params)).rows[0] as { id: string }).id;
}

beforeAll(async () => {
  client = new PGlite();
  await applyMigrations(client);
  holder.db = drizzle(client, { schema });
  lib = await import('../reschedules');
});

afterAll(async () => {
  await client.close();
});

describe('getSchoolActiveSeasons', () => {
  it("returns only the school's active-season memberships, ordered by game", async () => {
    const school = (name: string) => insert(`insert into schools (name, slug) values ($1, $1)`, [name]);
    const game = (name: string) =>
      insert(`insert into games (slug, display_name, short_name) values ($1, $1, $1)`, [name]);
    const season = (gameId: string, name: string, active: boolean) =>
      insert(`insert into seasons (game_id, name, is_active) values ($1, $2, $3)`, [gameId, name, active]);
    const join = (schoolId: string, gameId: string, seasonId: string) =>
      insert(`insert into season_schools (school_id, game_id, season_id) values ($1, $2, $3)`, [schoolId, gameId, seasonId]);

    const alpha = await school('alpha');
    const beta = await school('beta');
    const val = await game('Valorant');
    const lol = await game('League of Legends');
    const tft = await game('TFT');
    const valNow = await season(val, '2026-27', true);
    const valOld = await season(val, '2025-26', false);
    const lolNow = await season(lol, '2026-27', true);
    const tftNow = await season(tft, '2026-27', true);
    await join(alpha, val, valNow);
    await join(alpha, val, valOld);
    await join(alpha, lol, lolNow);
    await join(beta, tft, tftNow);

    expect(await lib.getSchoolActiveSeasons(alpha)).toEqual([
      { seasonId: lolNow, seasonName: '2026-27', gameId: lol, gameName: 'League of Legends' },
      { seasonId: valNow, seasonName: '2026-27', gameId: val, gameName: 'Valorant' },
    ]);
  });
});
