/**
 * Types and pure decisions for the broadcast-style season hub (spec-081). No DB or React, so every
 * state a season can reach is unit-testable; `app/lib/db/season-hub.ts` does the reading.
 */
import type { GameHubData } from './db/matches';
import type { HubDivision, MatchStatus, StandingsFormat } from './db/match-page';
import { formatNY } from './dates';

export interface HubSchool {
  name: string;
  slug: string;
  logoUrl: string | null;
}

export interface HubMatch {
  id: string;
  scheduledAt: Date;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  home: HubSchool;
  away: HubSchool;
  /** Which of a school's squads played. Differs between the sides in a cross-division match. */
  homeSquad: HubDivision;
  awaySquad: HubDivision;
}

export type HubTeam = GameHubData['topTeams'][number] & { logoUrl: string | null };

export interface SeasonHubData {
  /** The instant the data was read. "Upcoming" is judged against it, for the whole page. */
  now: Date;
  division: HubDivision;
  seasonName: string | null;
  /** False for an unpublished season (and for no season): `matches` is then empty and `teams` neutral. */
  outcomesPublic: boolean;
  standingsFormat: StandingsFormat;
  standingsReconstructed: boolean;
  /** False until a result counts (and while unpublished): `teams` is then every team, without ranks. */
  ranked: boolean;
  /** One division's whole season, oldest first. */
  matches: HubMatch[];
  teams: HubTeam[];
  schools: HubSchool[];
}

export interface FixtureSide extends HubSchool {
  /** Named only where the page's division does not already say it. */
  squad: HubDivision | null;
}

/**
 * A match as the browser gets it. Every date is formatted here, on the server, so hydration never
 * depends on the browser formatting it the same way.
 */
export interface HubFixture {
  id: string;
  /** Epoch milliseconds. */
  startsAt: number;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  home: FixtureSide;
  away: FixtureSide;
  dayKey: string;
  weekday: string;
  month: string;
  day: string;
  date: string;
  time: string;
}

/** Squads are named throughout a combined season, and in a divided one only when the two differ. */
export function toFixture(match: HubMatch, standingsFormat: StandingsFormat): HubFixture {
  const nameSquads = standingsFormat === 'combined' || match.homeSquad !== match.awaySquad;
  return {
    id: match.id,
    startsAt: match.scheduledAt.getTime(),
    status: match.status,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    home: { ...match.home, squad: nameSquads ? match.homeSquad : null },
    away: { ...match.away, squad: nameSquads ? match.awaySquad : null },
    dayKey: formatNY(match.scheduledAt, 'ymd'),
    ...dayParts(match.scheduledAt),
    date: formatNY(match.scheduledAt, 'date-long'),
    time: formatNY(match.scheduledAt, 'time'),
  };
}

export type PlayedFixture = HubFixture & { homeScore: number; awayScore: number };

export const isPlayed = (match: HubFixture): match is PlayedFixture =>
  (match.status === 'completed' || match.status === 'forfeit') &&
  match.homeScore !== null &&
  match.awayScore !== null;

/** `now` is epoch milliseconds. A match stops being upcoming at the instant it is due to start. */
export const isUpcoming = (match: HubFixture, now: number): boolean =>
  match.status === 'scheduled' && match.startsAt > now;

/** The match both the stage and the strip call next. `matches` is oldest first. */
export const nextMatch = (matches: readonly HubFixture[], now: number): HubFixture | undefined =>
  matches.find((match) => isUpcoming(match, now));

export type Stage =
  /** `alsoStarting` counts the other matches scheduled for the same instant. */
  | { kind: 'next' | 'started'; match: HubFixture; alsoStarting: number }
  | { kind: 'result'; match: PlayedFixture }
  | { kind: 'empty' };

/** After this long without a score, a started match gives the stage back to the latest result. */
const AWAITING_SCORE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * What the stage shows: the next match; else the last one to start, while its score is awaited; else
 * the latest result; else nothing. `matches` is oldest first.
 */
export function pickStage(matches: readonly HubFixture[], now: number): Stage {
  const withOthers = (kind: 'next' | 'started', candidates: HubFixture[], startsAt: number): Stage => {
    const together = candidates.filter((match) => match.startsAt === startsAt);
    return { kind, match: together[0], alsoStarting: together.length - 1 };
  };

  const next = nextMatch(matches, now);
  if (next) return withOthers('next', matches.filter((match) => isUpcoming(match, now)), next.startsAt);

  const latest = matches.filter(isPlayed).at(-1);
  const awaiting = matches.filter(
    (match) =>
      !isPlayed(match) &&
      (match.status === 'scheduled' || match.status === 'live') &&
      match.startsAt <= now &&
      match.startsAt > now - AWAITING_SCORE_MS
  );
  const last = awaiting.at(-1);
  if (last && (!latest || last.startsAt > latest.startsAt)) return withOthers('started', awaiting, last.startsAt);
  return latest ? { kind: 'result', match: latest } : { kind: 'empty' };
}

/** `home`, `away`, or null for a draw. */
export function winnerOf(match: PlayedFixture): 'home' | 'away' | null {
  if (match.homeScore === match.awayScore) return null;
  return match.homeScore > match.awayScore ? 'home' : 'away';
}

/**
 * The line above a match card. There is no live data, so a match whose start has passed without a
 * recorded score says only that, whatever its stored status is.
 */
export function matchNote(match: HubFixture, upcoming: boolean): string {
  if (match.status === 'cancelled') return 'Cancelled';
  if (match.status === 'forfeit') return 'Forfeit';
  if (isPlayed(match)) return 'Final';
  return upcoming ? match.time : 'No result yet';
}

const spokenName = (side: FixtureSide) => (side.squad ? `${side.name} ${side.squad}` : side.name);

/** A match as one sentence, so a screen reader does not have to assemble it from fragments. */
export function describeFixture(match: HubFixture, note: string): string {
  return isPlayed(match)
    ? `${spokenName(match.home)} ${match.homeScore}, ${spokenName(match.away)} ${match.awayScore}. ${note}.`
    : `${spokenName(match.home)} against ${spokenName(match.away)}. ${note}.`;
}

/** Consecutive matches grouped by Eastern calendar day. */
export function groupByDay(matches: readonly HubFixture[]): HubFixture[][] {
  const days: HubFixture[][] = [];
  for (const match of matches) {
    const last = days.at(-1);
    if (last?.[0].dayKey === match.dayKey) last.push(match);
    else days.push([match]);
  }
  return days;
}

/** "Thu", "Jan", "14" in Eastern Time. */
function dayParts(date: Date): { weekday: string; month: string; day: string } {
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en-US', { timeZone: 'America/New_York', ...options });
  return {
    weekday: part({ weekday: 'short' }),
    month: part({ month: 'short' }),
    day: part({ day: 'numeric' }),
  };
}

/** "Brooklyn Technical High School" -> "Brooklyn Technical HS", for cards too narrow for the full name. */
export const compactSchoolName = (name: string): string => name.replace(/\bHigh School\b/g, 'HS');

export interface CountdownUnit {
  label: string;
  value: number;
}

/** Days, hours, minutes and seconds left, without leading zero units. Empty once the start is reached. */
export function countdownUnits(secondsLeft: number): CountdownUnit[] {
  if (secondsLeft <= 0) return [];
  const units = [
    { label: secondsLeft >= 86400 && secondsLeft < 172800 ? 'day' : 'days', value: Math.floor(secondsLeft / 86400) },
    { label: 'hr', value: Math.floor(secondsLeft / 3600) % 24 },
    { label: 'min', value: Math.floor(secondsLeft / 60) % 60 },
    { label: 'sec', value: secondsLeft % 60 },
  ];
  return units.slice(units.findIndex((unit) => unit.value > 0));
}
