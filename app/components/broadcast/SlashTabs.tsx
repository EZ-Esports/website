import Link from 'next/link';
import { cx } from '@/app/lib/cx';
import type { FilterTab } from '@/app/components/ui/FilterTabs';
import styles from './broadcast.module.css';

interface SlashTabsProps {
  tabs: FilterTab[];
  active: string;
  ariaLabel: string;
  /** Makes the tabs buttons that filter what is already on the page. Without it they are links. */
  onSelect?: (value: string) => void;
  className?: string;
}

/** `FilterTabs` in the broadcast design. */
export default function SlashTabs({ tabs, active, ariaLabel, onSelect, className }: SlashTabsProps) {
  return (
    <nav aria-label={ariaLabel} className={cx(styles.switch, className)}>
      {tabs.map(({ label, value, href }) =>
        href ? (
          <Link key={value} href={href} aria-current={value === active ? 'page' : undefined} className={styles.tab}>
            {label}
          </Link>
        ) : (
          <button key={value} type="button" aria-pressed={value === active} onClick={() => onSelect?.(value)} className={styles.tab}>
            {label}
          </button>
        )
      )}
    </nav>
  );
}
