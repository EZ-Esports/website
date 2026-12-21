'use client';

import { animate, motion, useInView, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '@/app/lib/hooks/usePrefersReducedMotion';

interface CountUpProps {
  value: number;
  suffix?: string;
  /** Seconds. */
  duration?: number;
}

/**
 * A number that counts up from zero the first time it scrolls into view,
 * built on framer-motion: `useInView` for visibility, a motion value plus
 * `animate` for the count, rendered straight into the DOM without React
 * re-renders.
 *
 * The server renders the final value, so the figure is right without
 * JavaScript and for anything reading the HTML. The count only runs when the
 * number starts off screen: if it is already visible on load, resetting it to
 * zero would flash, so it stays put. Reduced motion never animates. Screen
 * readers get the final value once, from the visually hidden copy.
 */
export default function CountUp({ value, suffix = '', duration = 1.4 }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = usePrefersReducedMotion();
  const count = useMotionValue(value);
  const text = useTransform(count, (latest) => `${Math.round(latest).toLocaleString('en-US')}${suffix}`);
  // True only if the number started below the fold on mount.
  const armed = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || reduceMotion || armed.current) return;
    if (node.getBoundingClientRect().top >= window.innerHeight) {
      armed.current = true;
      count.set(0);
    }
  }, [count, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      count.set(value);
      return;
    }
    if (!armed.current || !inView) return;
    const controls = animate(count, value, { duration, ease: 'easeOut' });
    return () => controls.stop();
  }, [count, inView, reduceMotion, value, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="sr-only">{`${value.toLocaleString('en-US')}${suffix}`}</span>
    </span>
  );
}
