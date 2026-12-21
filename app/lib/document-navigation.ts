/**
 * A Content-Security-Policy belongs to the loaded document, so a client-side
 * route change cannot swap the fixed public policy for the nonce one. Any move
 * into a nonce page from a document loaded without a nonce has to be a full
 * page load. Everything that needs to know which pages those are reads it here.
 */

/**
 * Copy of `config.matcher` in proxy.ts, which Next must read as a literal and so
 * cannot import. `document-navigation.test.ts` fails if the two differ.
 */
export const NONCE_CSP_MATCHER = [
  '/admin/:path*',
  '/portal/:path*',
  '/login',
  '/accept-invite',
  '/reset-password',
  '/apply',
  '/apply/staff',
  '/careers/:slug',
  '/careers/apply/general',
  '/join/:schoolSlug/:gameSlug',
];

// Handles the shapes used above: literal segments, `:name` (one segment) and a
// trailing `:name*` (zero or more).
const NONCE_CSP_PATTERNS = NONCE_CSP_MATCHER.map((source) => {
  const body = source.replace(/\/:\w+\*$/, '(?:/.*)?').replace(/:\w+/g, '[^/]+');
  return new RegExp(`^${body}/?$`);
});

export function usesNonceCsp(pathname: string): boolean {
  return NONCE_CSP_PATTERNS.some((pattern) => pattern.test(pathname));
}

/** `prefetch` for a `next/link`: a prefetch of a nonce page runs the proxy for a payload that is never used. */
export function prefetchFor(href: string): false | undefined {
  return usesNonceCsp(href.split(/[?#]/)[0]) ? false : undefined;
}

// Read as the app starts, for engines whose navigation entry does not name the URL.
const startUrl = typeof window === 'undefined' ? '' : window.location.href;

/** The address this document was loaded from, which client-side navigation does not change. */
export function documentUrl(): string {
  const name = performance.getEntriesByType?.('navigation')[0]?.name;
  // Some old engines name the entry "document", which would read as never loaded
  // from a nonce page and reload forever.
  return name && /^https?:/i.test(name) ? name : startUrl;
}

/** True when `href` is a nonce page on this site and the current document has no nonce policy. */
export function needsDocumentLoad(href: string, loadedFrom: string = documentUrl()): boolean {
  const target = new URL(href, window.location.href);
  return (
    target.origin === window.location.origin &&
    usesNonceCsp(target.pathname) &&
    !usesNonceCsp(new URL(loadedFrom, window.location.href).pathname)
  );
}
