/**
 * With a nonce: the strict policy, for pages rendered per request. Without one:
 * the fixed policy for cacheable public pages, which must allow Next's inline
 * scripts because a cached page cannot carry a per-visit value.
 */
export function buildCsp(nonce?: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self';",
    `script-src 'self' ${nonce ? `'nonce-${nonce}' 'strict-dynamic' https: ` : ''}'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''};`,
    "style-src 'self' 'unsafe-inline';",
    "img-src 'self' data: blob: https://*.supabase.co https://*.ytimg.com https://*.youtube.com;",
    "font-src 'self' data:;",
    "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://player.twitch.tv;",
    "connect-src 'self' https://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com;",
    // pdf.js (handbook viewer) runs its parser in a same-origin worker; script-src's strict-dynamic would otherwise be the fallback.
    "worker-src 'self' blob:;",
    "object-src 'none';",
    "base-uri 'self';",
    "form-action 'self';",
    "frame-ancestors 'none';",
  ].join(' ');
}
