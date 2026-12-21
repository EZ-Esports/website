'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '@/app/lib/cx';
import { usePrefersReducedMotion } from '@/app/lib/hooks/usePrefersReducedMotion';

interface RevealProps {
  children: ReactNode;
  /** Seconds to wait before rising in, for staggering siblings. */
  delay?: number;
  className?: string;
}

/**
 * Rise-in on scroll for the Sponsors page, safe without JavaScript.
 *
 * The shared `ScrollReveal` renders `opacity: 0` on the server, so content
 * stays invisible until scripts run. This one renders visible (server and
 * first client render match, so no hydration mismatch), and only after mount
 * hides an element that starts off screen, then lets it rise in the first
 * time it scrolls into view. Already on screen at load: left alone, no
 * flash. Reduced motion: never hidden, never animated. It renders a single
 * plain div, so it can be the one wrapper a `<dl>` allows around `dt`/`dd`.
 */
export default function Reveal({ children, delay = 0, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || reduceMotion || typeof IntersectionObserver === 'undefined') return;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (first) {
          first = false;
          if (entry?.isIntersecting) {
            observer.disconnect();
            return;
          }
          setHidden(true);
          return;
        }
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setHidden(false);
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduceMotion]);

  const style: CSSProperties | undefined = delay ? { transitionDelay: `${delay}s` } : undefined;

  return (
    <div
      ref={ref}
      style={style}
      className={cx(
        'transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none',
        hidden && !reduceMotion && 'translate-y-6 opacity-0',
        className,
      )}
    >
      {children}
    </div>
  );
}
