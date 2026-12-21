'use client';

import type { MouseEvent } from 'react';
import { FiArrowDown } from 'react-icons/fi';

/** CutCTA's clipped-corner hexagon. */
const CLIP = '[clip-path:polygon(14px_0,100%_0,100%_calc(100%-14px),calc(100%-14px)_100%,0_100%,0_14px)]';

/**
 * The hero's way into the topic picker, set where /sponsors has its muted
 * "Join others" line: a question and one button. The button is a plain
 * `#topics` link, so it still jumps there without JavaScript; with JavaScript
 * it glides down (instantly under reduced motion) and puts focus on the
 * picker's selected topic, so keyboard users carry on from there.
 */
export default function PickTopicLink() {
  const glide = (event: MouseEvent<HTMLAnchorElement>) => {
    const section = document.getElementById('topics');
    if (!section) return;
    event.preventDefault();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    section.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true });
  };

  return (
    <div className="mt-8">
      <p className="text-base font-black uppercase tracking-widest text-foreground sm:text-lg lg:text-base lg:tracking-wider 2xl:text-lg 2xl:tracking-widest">
        Reaching out about something specific?
      </p>
      {/*
        The site's pink cut-corner button (CutCTA's primary look, as on Apply
        to Play), drawn here rather than through CutCTA because the click needs
        the event to glide instead of jumping. Pink at rest, white on hover;
        the inset focus ring survives the clip-path.
      */}
      <a
        href="#topics"
        onClick={glide}
        className="group relative mt-5 inline-flex min-h-[56px] items-center transition-transform duration-200 ease-out hover:-translate-y-0.5 focus:outline-none focus-visible:-translate-y-0.5 active:translate-y-0 active:scale-[0.97]"
      >
        <span
          className={`absolute inset-0 bg-accent transition-colors duration-200 group-hover:bg-white group-focus-visible:bg-white group-focus-visible:ring-2 group-focus-visible:ring-inset group-focus-visible:ring-on-accent ${CLIP}`}
          aria-hidden="true"
        />
        <span className="relative flex items-center gap-3 px-5 py-4 text-xs font-extrabold uppercase tracking-wide text-on-accent min-[400px]:px-7 min-[400px]:text-sm min-[400px]:tracking-wider sm:px-8 sm:text-base sm:tracking-widest lg:px-7 lg:text-sm lg:tracking-wider xl:px-8 xl:text-base xl:tracking-widest">
          Find what you&apos;re looking for
          {/* Points down at the picker; bobs a few times after load and again on hover or focus. */}
          <FiArrowDown className="contact-nudge h-5 w-5 shrink-0" aria-hidden />
        </span>
      </a>
    </div>
  );
}
