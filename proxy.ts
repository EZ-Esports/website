import { type NextRequest } from 'next/server';
import { updateSession, buildCsp } from '@/app/lib/supabase/middleware';

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export { buildCsp };

/*
 * Only pages that take sign-ins or personal details go through the proxy. They
 * get a per-request CSP nonce and must render dynamically. Every other page is
 * cacheable and takes the fixed CSP from next.config.ts, so adding a path here
 * costs server CPU on each visit. Name only routes that exist: an unknown path
 * gets the prerendered 404, whose scripts a nonce policy would block.
 */
export const config = {
  matcher: [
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
  ],
};
