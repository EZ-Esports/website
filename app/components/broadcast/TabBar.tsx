'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { cx } from '@/app/lib/cx';
import { archivo } from './font';
import styles from './tabs.module.css';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface TabBarProps {
  gameName: string;
  tabs: { label: string; href: string; isActive: boolean }[];
}

/** The bar under the site header on a broadcast game's pages. Same height as the other games' bar. */
export default function TabBar({ gameName, tabs }: TabBarProps) {
  const ref = useRef<HTMLElement>(null);
  const activeHref = tabs.find((tab) => tab.isActive)?.href;

  // On a phone the bar scrolls sideways: keep the current tab in view.
  useIsoLayoutEffect(() => {
    const bar = ref.current;
    const tab = bar?.querySelector<HTMLElement>('[aria-current]');
    if (!bar || !tab) return;
    const box = bar.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    bar.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
  }, [activeHref]);

  return (
    <div className={cx(archivo.variable, styles.bar)}>
      <div className="container mx-auto flex sm:px-4">
        <span aria-hidden="true" className={styles.game}>{gameName}</span>
        <nav ref={ref} aria-label={`${gameName} pages`} className={styles.tabs}>
          {tabs.map(({ label, href, isActive }) => (
            <Link key={href} href={href} aria-current={isActive ? 'page' : undefined} className={styles.tab}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
