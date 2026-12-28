'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { carriedQuery } from '@/app/lib/season-routes';
import type { SeasonOption } from './SeasonSelect';

/** Goes to a season's own page, keeping the in-page filters. */
export function useSeasonNavigation(seasons: SeasonOption[]) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const navigate = (name: string) => {
    const href = seasons.find((s) => s.name === name)?.href;
    if (href) startTransition(() => router.push(`${href}${carriedQuery(window.location.search)}`));
  };

  return { navigate, isPending };
}
