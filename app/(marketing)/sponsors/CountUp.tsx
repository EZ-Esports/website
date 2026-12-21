'use client';

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/app/lib/hooks/usePrefersReducedMotion';

interface CountUpProps {
  value: number;
  suffix?: string;
  durationMs?: number;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * A number that counts up from zero the first time it scrolls into view.
 *
 * The server renders the final value, so the figure is right without
 * JavaScript and for anything reading the HTML. The count only runs when the
 * number starts off screen: if it is already visible on load, resetting it to
 * zero would flash, so it stays put. Reduced motion never animates. Screen
 * readers get the final value once, from the visually hidden copy.
 */
export default function CountUp({ value, suffix = '', durationMs = 1400 }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    if (reduceMotion) return;

    let frame = 0;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (first) {
          first = false;
          if (entry?.isIntersecting) {
            observer.disconnect();
            return;
          }
          setShown(0);
          return;
        }
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / durationMs);
          setShown(Math.round(easeOutCubic(t) * value));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, durationMs, reduceMotion]);

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden="true">{`${(reduceMotion ? value : shown).toLocaleString('en-US')}${suffix}`}</span>
      <span className="sr-only">{`${value.toLocaleString('en-US')}${suffix}`}</span>
    </span>
  );
}
