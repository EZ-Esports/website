'use client';

import type { ReactNode } from 'react';
import FilterTabs, { type FilterTab } from '@/app/components/ui/FilterTabs';
import { pickOption, useUrlFilters } from '@/app/components/ui/useUrlFilters';

interface StandingsDivisionsProps {
  tabs: FilterTab[];
  /** One rendered table per tab value. */
  panels: Record<string, ReactNode>;
  defaultDivision: string;
  seasonSelect?: ReactNode;
  /** Notices that sit between the filters and the table. */
  children?: ReactNode;
}

export default function StandingsDivisions({ tabs, panels, defaultDivision, seasonSelect, children }: StandingsDivisionsProps) {
  const { filters, setFilters, urlSync } = useUrlFilters({ division: defaultDivision });
  const division = pickOption(filters.division, tabs.map((t) => t.value), defaultDivision);

  return (
    <>
      {urlSync}
      <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <FilterTabs tabs={tabs} active={division} ariaLabel="Division" onSelect={(value) => setFilters({ division: value })} />
        {seasonSelect}
      </div>
      {children}
      {panels[division]}
    </>
  );
}
