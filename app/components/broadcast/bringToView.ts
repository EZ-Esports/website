/** The fixed header and tab bar, and some air under them. */
const CHROME = 138;
const GAP = 24;

/**
 * Scrolls `element` to just under the fixed header when it is hidden behind it, above it or below the
 * window. Does nothing while it can be seen.
 */
export function bringToView(element: HTMLElement) {
  const { top, bottom } = element.getBoundingClientRect();
  if (top >= CHROME && bottom <= window.innerHeight) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + top - CHROME - GAP), behavior: reduced ? 'instant' : 'smooth' });
}

/** Moves focus to `element`, for when the control that had it is about to disappear. */
export function focusInView(element: HTMLElement) {
  element.focus({ preventScroll: true });
  bringToView(element);
}
