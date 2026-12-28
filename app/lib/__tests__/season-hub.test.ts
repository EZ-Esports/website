import { describe, expect, it } from 'vitest';
import {
  countdownUnits,
  groupByDay,
  matchNote,
  pickStage,
  toFixture,
  winnerOf,
  type HubMatch,
  type PlayedFixture,
} from '../season-hub';

const NOW = Date.parse('2027-01-10T12:00:00Z');
const school = (name: string) => ({ name, slug: name, logoUrl: null });
const raw = (id: string, at: string, extra: Partial<HubMatch> = {}): HubMatch => ({
  id,
  scheduledAt: new Date(at),
  status: 'scheduled',
  homeScore: null,
  awayScore: null,
  home: school('A'),
  away: school('B'),
  homeSquad: 'Varsity',
  awaySquad: 'Varsity',
  ...extra,
});
const match = (...args: Parameters<typeof raw>) => toFixture(raw(...args), 'divided');
const played = (id: string, at: string, homeScore: number, awayScore: number) =>
  match(id, at, { status: 'completed', homeScore, awayScore }) as PlayedFixture;

describe('toFixture', () => {
  it('formats every date in Eastern Time', () => {
    expect(match('a', '2027-01-15T01:00:00Z')).toMatchObject({
      dayKey: '2027-01-14', weekday: 'Thu', month: 'Jan', day: '14', date: 'Thursday, January 14, 2027', time: '8:00 PM ET',
    });
  });

  it('names squads in a combined season, or when they differ', () => {
    const squads = (extra: Partial<HubMatch>, format: 'divided' | 'combined') => {
      const { home, away } = toFixture(raw('a', '2027-01-15T01:00:00Z', extra), format);
      return [home.squad, away.squad];
    };
    expect(squads({}, 'divided')).toEqual([null, null]);
    expect(squads({ awaySquad: 'JV' }, 'divided')).toEqual(['Varsity', 'JV']);
    expect(squads({}, 'combined')).toEqual(['Varsity', 'Varsity']);
  });
});

describe('pickStage', () => {
  it('takes the earliest upcoming match and counts the others at that instant', () => {
    const matches = [
      played('old', '2027-01-08T01:00:00Z', 2, 0),
      match('a', '2027-01-15T01:00:00Z'),
      match('b', '2027-01-15T01:00:00Z'),
      match('c', '2027-01-22T01:00:00Z'),
    ];
    expect(pickStage(matches, NOW)).toMatchObject({ kind: 'next', match: { id: 'a' }, alsoStarting: 1 });
    // At the start itself the next one takes over, with its own count.
    expect(pickStage(matches, matches[1].startsAt - 1)).toMatchObject({ kind: 'next', match: { id: 'a' } });
    expect(pickStage(matches, matches[1].startsAt)).toMatchObject({ kind: 'next', match: { id: 'c' }, alsoStarting: 0 });
  });

  it('waits a week for the score of the last match, then goes back to the latest result', () => {
    const matches = [
      played('old', '2027-01-01T01:00:00Z', 2, 0),
      match('early', '2027-01-08T00:00:00Z'),
      match('a', '2027-01-08T01:00:00Z'),
      match('b', '2027-01-08T01:00:00Z', { status: 'live' }),
      match('off', '2027-01-09T01:00:00Z', { status: 'cancelled' }),
      match('unscored', '2027-01-09T01:00:00Z', { status: 'forfeit' }),
    ];
    expect(pickStage(matches, NOW)).toMatchObject({ kind: 'started', match: { id: 'a' }, alsoStarting: 1 });
    expect(pickStage(matches, Date.parse('2027-01-15T01:00:00Z'))).toMatchObject({ kind: 'result', match: { id: 'old' } });
  });

  it('prefers a result at least as recent as the match awaiting a score', () => {
    const matches = [match('overdue', '2027-01-08T01:00:00Z'), played('done', '2027-01-08T01:00:00Z', 1, 1)];
    expect(pickStage(matches, NOW)).toMatchObject({ kind: 'result', match: { id: 'done' } });
  });

  it('is empty when nothing is upcoming, recent or scored', () => {
    expect(pickStage([], NOW)).toEqual({ kind: 'empty' });
    expect(pickStage([match('x', '2026-12-09T01:00:00Z', { status: 'completed' })], NOW)).toEqual({ kind: 'empty' });
  });
});

describe('matchNote', () => {
  it.each([
    ['Final', played('m', '2027-01-08T01:00:00Z', 2, 0), false],
    ['Forfeit', match('m', '2027-01-08T01:00:00Z', { status: 'forfeit', homeScore: 1, awayScore: 0 }), false],
    ['Cancelled', match('m', '2027-01-15T01:00:00Z', { status: 'cancelled' }), false],
    ['No result yet', match('m', '2027-01-09T01:00:00Z'), false],
    ['No result yet', match('m', '2027-01-10T11:00:00Z', { status: 'live' }), false],
    ['8:00 PM ET', match('m', '2027-01-15T01:00:00Z'), true],
  ])('%s', (note, m, upcoming) => expect(matchNote(m, upcoming)).toBe(note));
});

it('has no winner in a draw', () => {
  expect(winnerOf(played('m', '2027-01-08T01:00:00Z', 1, 1))).toBeNull();
  expect(winnerOf(played('m', '2027-01-08T01:00:00Z', 0, 2))).toBe('away');
});

it('groups by Eastern day, not UTC day', () => {
  // 8 PM on the 14th and 11 AM on the 14th in New York fall on two UTC days.
  const days = groupByDay([match('a', '2027-01-14T16:00:00Z'), match('b', '2027-01-15T01:00:00Z'), match('c', '2027-01-15T16:00:00Z')]);
  expect(days.map((day) => day.map((m) => m.id))).toEqual([['a', 'b'], ['c']]);
});

describe('countdownUnits', () => {
  const units = (seconds: number) => countdownUnits(seconds).map((u) => `${u.value} ${u.label}`);
  it('drops leading zero units only', () => {
    expect(units(2 * 86400 + 5)).toEqual(['2 days', '0 hr', '0 min', '5 sec']);
    expect(units(86400)).toEqual(['1 day', '0 hr', '0 min', '0 sec']);
    expect(units(61)).toEqual(['1 min', '1 sec']);
  });
  it('is empty at and past the start', () => {
    expect(units(0)).toEqual([]);
    expect(units(-90)).toEqual([]);
  });
});
