'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { rateLimit } from '@/app/lib/rate-limit';
import { createClient } from '@/app/lib/supabase/server';

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_ACCOUNT_LIMIT = 5;
const LOGIN_IP_LIMIT = 20;

export type LoginState = {
  error?: string;
} | null;

export async function login(
  prevStateOrFormData: LoginState | FormData,
  formDataMaybe?: FormData
): Promise<LoginState> {
  const formData = formDataMaybe instanceof FormData
    ? formDataMaybe
    : (prevStateOrFormData instanceof FormData ? prevStateOrFormData : null);

  if (!formData) {
    return { error: 'Invalid form submission.' };
  }

  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  if (!email || !password) {
    return { error: 'Email and password are required.' };
  }

  const headerList = await headers();
  const forwardedFor = headerList.get('x-forwarded-for');
  const realIp = headerList.get('x-real-ip');
  const ip = forwardedFor?.split(',')[0]?.trim() || realIp || 'unknown';

  const normalizedEmail = email.toLowerCase().trim();

  // Rate limit on IP alone to prevent distributed credential stuffing
  const ipLimit = rateLimit(`login:ip:${ip}`, LOGIN_IP_LIMIT, LOGIN_WINDOW_MS);
  if (!ipLimit.allowed) {
    return {
      error: 'Too many login attempts. Please try again in 15 minutes.',
    };
  }

  // Rate limit per IP + account to protect against targeted password guessing / lockout attacks
  const accountLimit = rateLimit(
    `login:${ip}:${normalizedEmail}`,
    LOGIN_ACCOUNT_LIMIT,
    LOGIN_WINDOW_MS
  );
  if (!accountLimit.allowed) {
    return {
      error: 'Too many login attempts. Please try again in 15 minutes.',
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return {
      error: error.message || 'Sign in failed. Please try again.',
    };
  }

  // Clear caches and enter the staff portal. Permission assignment is not a
  // login prerequisite, so zero-permission members land on the waiting state.
  // School managers without a staff row are rejected: the staff and manager
  // portals are separate, and signing in here must never create a staff
  // directory entry for them.
  revalidatePath('/(admin)/admin', 'layout');
  const user = data?.user;
  if (user?.id && user.email) {
    let destination: string = '/admin';
    // Loaded lazily so the DB client is only touched once credentials are valid.
    try {
      const { resolvePostLoginDestination } = await import('@/app/lib/manager-identity');
      destination = await resolvePostLoginDestination(user.id, user.email);
    } catch (lookupError) {
      // The user is already signed in. Fall through to /admin; its layout
      // blocks row-less managers, so this fails safe.
      console.error('Post-login destination lookup failed', lookupError);
    }
    if (destination === '/portal') {
      await supabase.auth.signOut();
      return {
        error:
          'This account is a School Manager account. Please sign in through the School Manager Portal.',
      };
    }
  }
  return redirect('/admin');
}
