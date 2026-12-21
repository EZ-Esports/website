'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';

/** Old query parameters that are now part of the path; a redirected link still carries them. */
const LEGACY_PARAMS = ['season', 'tournament', 'game'];

function ParamsReader({ onChange }: { onChange: (query: string) => void }) {
  const query = useSearchParams().toString();
  useEffect(() => onChange(query), [query, onChange]);
  return null;
}

function writeUrl(edit: (params: URLSearchParams) => void): string {
  const params = new URLSearchParams(window.location.search);
  LEGACY_PARAMS.forEach((key) => params.delete(key));
  edit(params);
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  return query;
}

/**
 * Filters that live in the browser and are mirrored in the address (`?division=JV`), so a view can
 * be shared. The page stays one cached document: it is rendered with the defaults and the address
 * is applied after hydration. `useSearchParams` is confined to an empty component in its own
 * Suspense boundary, so the content around it stays in the prerendered HTML. Render `urlSync`.
 */
export function useUrlFilters<T extends Record<string, string>>(defaults: T) {
  const [filters, setState] = useState<T>(defaults);
  const defaultsRef = useRef(defaults);
  const current = useRef(defaults);
  const written = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const fromAddress = useCallback((query: string) => {
    // Our own write coming back.
    const own = query === written.current;
    written.current = null;
    if (own) return;
    const params = new URLSearchParams(query);
    const next = Object.fromEntries(
      Object.entries(defaultsRef.current).map(([key, fallback]) => [key, params.get(key) ?? fallback])
    ) as T;
    current.current = next;
    setState(next);
    if (LEGACY_PARAMS.some((key) => params.has(key))) written.current = writeUrl(() => {});
  }, []);

  /** `delay` holds back the address update, for typed input. */
  const setFilters = useCallback((patch: Partial<T>, delay = 0) => {
    const next = { ...current.current, ...patch };
    current.current = next;
    setState(next);
    clearTimeout(timer.current);
    const write = () => {
      written.current = writeUrl((params) => {
        for (const [key, fallback] of Object.entries(defaultsRef.current)) {
          if (next[key] === fallback) params.delete(key);
          else params.set(key, next[key]);
        }
      });
    };
    if (delay) timer.current = setTimeout(write, delay);
    else write();
  }, []);

  const urlSync: ReactNode = (
    <Suspense fallback={null}>
      <ParamsReader onChange={fromAddress} />
    </Suspense>
  );

  return { filters, setFilters, urlSync };
}

/** `value` matched against the choices ignoring case (`?division=jv`), else `fallback`. */
export function pickOption(value: string, options: readonly string[], fallback: string): string {
  return options.find((o) => o.toLowerCase() === value.toLowerCase()) ?? fallback;
}
