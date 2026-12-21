'use client';

import Link from 'next/link';
import { cx } from '@/app/lib/cx';

export interface FilterTab {
  label: string;
  value: string;
  /** Where the tab navigates. Omit when `onSelect` filters in the page. */
  href?: string;
}

interface FilterTabsProps {
  tabs: FilterTab[];
  active: string;
  className?: string;
  /** Accessible name for the tab row's nav landmark, e.g. "Division". */
  ariaLabel?: string;
  /** Makes the tabs buttons that filter what is already on the page. */
  onSelect?: (value: string) => void;
}

// `transition-colors`, not `transition-all`: the latter animates the focus
// ring itself in engines that transition `outline`.
const tabBase =
  'px-4 py-2.5 min-h-[44px] flex items-center text-sm font-bold rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface';
const tabActive = 'bg-accent text-on-accent hover:bg-accent/80';
const tabInactive = 'bg-surface-raised border border-line text-foreground-secondary hover:text-foreground hover:border-foreground-muted/40';

// Tabs that navigate to new URLs are plain links with aria-current; tabs that
// filter in place (`onSelect`) are toggle buttons.
export default function FilterTabs({ tabs, active, className = '', ariaLabel = 'Filter', onSelect }: FilterTabsProps) {
  return (
    <nav aria-label={ariaLabel} className={cx('flex gap-2', className)}>
      {tabs.map((tab) => {
        const isActive = tab.value === active;
        if (onSelect || !tab.href) {
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onSelect?.(tab.value)}
              className={cx(tabBase, isActive ? tabActive : tabInactive)}
              aria-pressed={isActive}
            >
              {tab.label}
            </button>
          );
        }
        return (
          <Link
            key={tab.value}
            href={tab.href}
            className={cx(tabBase, isActive ? tabActive : tabInactive)}
            aria-current={isActive ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
