'use client';

import { useSyncExternalStore } from 'react';
import { formatNY } from '@/app/lib/dates';
import { nextMatch, type HubFixture } from '@/app/lib/season-hub';

/**
 * One clock for the whole page, so the stage and the strip always agree on which match is next.
 *
 * The page is cached and can be served long after it was rendered, so "next" is only a first guess
 * until the browser's own clock takes over. The server snapshot is null: hydration repeats the
 * server's answer exactly, and the first tick corrects it.
 */
let now: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

const wholeSecond = () => Math.floor(Date.now() / 1000) * 1000;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    now = wholeSecond();
    listeners.forEach((notify) => notify());
  }, 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    clearInterval(timer);
    timer = undefined;
    now = null;
  };
}
const current = () => (now ??= wholeSecond());
const onServer = () => null;

/** Epoch milliseconds, on a whole second; null on the server and while hydrating. */
export const useNow = (): number | null => useSyncExternalStore(subscribe, current, onServer);

/** The next match's id. Re-renders only when that changes, not every second. */
export function useNextMatchId(matches: readonly HubFixture[], renderedAt: number): string | null {
  const idAt = (at: number) => nextMatch(matches, at)?.id ?? null;
  return useSyncExternalStore(
    subscribe,
    () => idAt(current()),
    () => idAt(renderedAt)
  );
}

const easternDay = (at: number) => formatNY(new Date(at), 'ymd');

/** Today in Eastern Time, as YYYY-MM-DD. */
export function useToday(renderedAt: number): string {
  return useSyncExternalStore(
    subscribe,
    () => easternDay(current()),
    () => easternDay(renderedAt)
  );
}
