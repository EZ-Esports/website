'use client';

import type { ReactNode } from 'react';
import type { FilterTab } from '@/app/components/ui/FilterTabs';
import type { SeasonOption } from '@/app/components/ui/SeasonSelect';
import { pickOption, useUrlFilters } from '@/app/components/ui/useUrlFilters';
import Masthead from '@/app/components/broadcast/Masthead';
import SeasonPicker from '@/app/components/broadcast/SeasonPicker';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import type { GameSlug } from '@/app/types';

interface StandingsBrowserProps {
  game: GameSlug;
  tabs: FilterTab[];
  defaultDivision: string;
  /** One rendered table per tab value. */
  panels: Record<string, ReactNode>;
  seasons: SeasonOption[];
  season: string | null;
  /** Notices between the masthead and the table. */
  children?: ReactNode;
}

export default function StandingsBrowser({ game, tabs, defaultDivision, panels, seasons, season, children }: StandingsBrowserProps) {
  const { filters, setFilters, urlSync } = useUrlFilters({ division: defaultDivision });
  const division = pickOption(filters.division, tabs.map((t) => t.value), defaultDivision);
  return (
    <>
      {urlSync}
      <Masthead game={game} title="Standings" aside={season && <SeasonPicker seasons={seasons} selected={season} />}>
        {/* One table for the whole season leaves nothing to switch between. */}
        {tabs.length > 1 && (
          <SlashTabs ariaLabel="Division" active={division} tabs={tabs} onSelect={(value) => setFilters({ division: value })} />
        )}
      </Masthead>
      {children}
      <div className="mt-6 sm:mt-10">{panels[division]}</div>
    </>
  );
}
