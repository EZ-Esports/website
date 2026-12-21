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
 * `span.through` names a later section to keep in view as well: the page
 * lands on `id`'s top when both fit on screen, and otherwise scrolls just far
 * enough to show the bottom of `through` (so its buttons are not cut off).
 * `span.keep` is a selector inside `id` that must stay on screen, so on a
 * short screen (a phone) the glide never scrolls past it: it stops with
 * that element just under the header instead.
 */
export interface GlideSpan {
  through: string;
  keep?: string;
}

/**
 * `el`'s top relative to `ancestor`'s top from layout offsets, so a reveal
 * transform still in flight doesn't skew it. Needs `ancestor` to be
 * positioned (it ends the offsetParent chain); otherwise falls back to
 * measuring rects.
 */
function offsetWithin(el: HTMLElement, ancestor: HTMLElement): number {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return node === ancestor ? y : el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
}

export function glideTo(event: MouseEvent<HTMLElement>, id: string, focusSelector?: string, span?: GlideSpan): void {
  const section = document.getElementById(id);
  if (!section) return;
  event.preventDefault();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';
  const through = span ? document.getElementById(span.through) : null;
  if (through) {
    const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
    const pageY = (el: Element, edge: 'top' | 'bottom') => el.getBoundingClientRect()[edge] + window.scrollY;
    const start = pageY(section, 'top') - margin;
    let top = Math.max(start, pageY(through, 'bottom') - window.innerHeight);
    const keep = span?.keep ? section.querySelector<HTMLElement>(span.keep) : null;
    // Layout offsets, not getBoundingClientRect: a reveal animation may still
    // be translating the kept element when the button is pressed.
    if (keep) top = Math.min(top, Math.max(start, start + offsetWithin(keep, section)));
    window.scrollTo({ top, behavior });
  } else {
    section.scrollIntoView({ behavior, block: 'start' });
  }
  history.replaceState(history.state, '', `#${id}`);
  const target = focusSelector ? section.querySelector<HTMLElement>(focusSelector) : section;
  target?.focus({ preventScroll: true });
}
