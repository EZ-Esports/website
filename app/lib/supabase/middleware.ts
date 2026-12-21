import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp } from '@/app/lib/csp';

export { buildCsp };
export const generateCsp = buildCsp;
export const createCsp = buildCsp;

export async function updateSession(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  request.headers.set('x-nonce', nonce);
  const csp = buildCsp(nonce);
  request.headers.set('Content-Security-Policy', csp);

  let supabaseResponse = NextResponse.next({
    request,
  });
  supabaseResponse.headers.set('Content-Security-Policy', csp);

  const pathname = request.nextUrl.pathname;
  const isAuthRoute = pathname.startsWith('/admin') || pathname.startsWith('/login');

  if (!isAuthRoute) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          supabaseResponse.headers.set('Content-Security-Policy', csp);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session if expired and retrieve authenticated user.
  // getClaims() verifies the JWT locally when signing keys are enabled, avoiding
  // a blocking call to the Supabase Auth API on every /admin and /login request.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  // The /admin server layout is the sole portal access gate. Middleware only
  // refreshes auth state and keeps authenticated users off the login form.
  // Every signed-in visitor goes to /admin: telling staff from school managers
  // needs a database lookup, which this claims-only session refresh avoids.
  // The /admin layout redirects managers on to /portal.
  if (request.nextUrl.pathname.startsWith('/login')) {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = '/admin';
      const redirectResponse = NextResponse.redirect(url);
      redirectResponse.headers.set('Content-Security-Policy', csp);
      supabaseResponse.cookies.getAll().forEach(({ name, value, ...options }) => {
        redirectResponse.cookies.set(name, value, options);
      });
      return redirectResponse;
    }
  }

  return supabaseResponse;
}
