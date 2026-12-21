import type { MouseEvent } from 'react';

/**
 * Click handler body for an in-page `#id` link: glide to the section instead
 * of jumping (instantly under reduced motion), then move focus there so
 * keyboard users carry on from the destination. The address bar gets the
 * `#id` too (replaceState, so Back isn't cluttered and no `hashchange`
 * fires). The link stays a plain `href="#id"`, so without JavaScript it is
 * an ordinary anchor jump.
 *
 * `focusSelector` picks what inside the section gets focus; it must be
 * focusable (a control, or an element with `tabIndex={-1}`). Without one the
 * section itself is focused, so give it `tabIndex={-1}`.
 *
 * `throughId` names a later section to keep in view as well: the page lands
 * on `id`'s top when both fit on screen, and otherwise scrolls just far
 * enough to show the bottom of `throughId` (so its buttons are never cut
 * off) without going past `id`'s top more than it has to.
 */
export function glideTo(event: MouseEvent<HTMLElement>, id: string, focusSelector?: string, throughId?: string): void {
  const section = document.getElementById(id);
  if (!section) return;
  event.preventDefault();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';
  const through = throughId ? document.getElementById(throughId) : null;
  if (through) {
    const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
    const start = section.getBoundingClientRect().top + window.scrollY - margin;
    const end = through.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo({ top: Math.max(start, end - window.innerHeight), behavior });
  } else {
    section.scrollIntoView({ behavior, block: 'start' });
  }
  history.replaceState(history.state, '', `#${id}`);
  const target = focusSelector ? section.querySelector<HTMLElement>(focusSelector) : section;
  target?.focus({ preventScroll: true });
}
