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
 */
export function glideTo(event: MouseEvent<HTMLElement>, id: string, focusSelector?: string): void {
  const section = document.getElementById(id);
  if (!section) return;
  event.preventDefault();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  section.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  history.replaceState(history.state, '', `#${id}`);
  const target = focusSelector ? section.querySelector<HTMLElement>(focusSelector) : section;
  target?.focus({ preventScroll: true });
}
