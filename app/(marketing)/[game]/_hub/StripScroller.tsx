'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { cx } from '@/app/lib/cx';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface StripScrollerProps {
  label: string;
  /** Heading and links shown in the same row as the arrows. */
  header: ReactNode;
  /** The item marked `data-next`, if any. The strip follows it until the visitor scrolls. */
  nextId: string | null;
  children: ReactNode;
}

/** Native horizontal scrolling with arrows. Opens where results end and upcoming matches begin. */
export default function StripScroller({ label, header, nextId, children }: StripScrollerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const handled = useRef(false);
  const [edges, setEdges] = useState({ start: false, end: false });
  const fits = edges.start && edges.end;

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft <= 2;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!handled.current) {
      const next = nextId && el.querySelector<HTMLElement>('[data-next]');
      if (next) {
        // Leave about a third of the width for the latest results, where there is room for one.
        const offset = next.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
        el.scrollLeft = offset - Math.max(66, el.clientWidth * 0.36);
      } else {
        el.scrollLeft = el.scrollWidth;
      }
    }
    measure();
  }, [measure, nextId]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  const takeOver = () => {
    handled.current = true;
  };

  const page = (direction: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    takeOver();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: reduced ? 'auto' : 'smooth' });
  };

  // aria-disabled, not disabled: a disabled button would drop keyboard focus at the end of the strip.
  const arrow = (direction: 1 | -1, atEdge: boolean, text: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={text}
      aria-disabled={atEdge}
      onClick={() => !atEdge && page(direction)}
      className={cx(
        b.focus,
        'grid h-11 w-11 place-items-center text-2xl transition-colors',
        atEdge ? 'cursor-default text-foreground-muted/50' : 'cursor-pointer text-foreground hover:bg-accent hover:text-on-accent'
      )}
    >
      {icon}
    </button>
  );

  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-x-4 pb-3 sm:pb-4">
        {header}
        {!fits && (
          <div className="flex">
            {arrow(-1, edges.start, 'Earlier matches', <FiChevronLeft aria-hidden="true" />)}
            {arrow(1, edges.end, 'Later matches', <FiChevronRight aria-hidden="true" />)}
          </div>
        )}
      </div>
      <div
        ref={ref}
        role="region"
        aria-label={label}
        // Focusable only when there is something to scroll with the arrow keys.
        tabIndex={fits ? undefined : 0}
        onScroll={measure}
        onWheel={takeOver}
        onPointerDown={takeOver}
        onKeyDown={takeOver}
        className={styles.scroller}
      >
        {children}
      </div>
    </>
  );
}
