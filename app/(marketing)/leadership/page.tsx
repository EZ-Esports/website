import { getCachedLeadership } from '@/app/lib/db/queries';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isProductionBuild } from '@/app/lib/build-phase';

// Admin saves revalidate sooner; this bounds how stale anything else can get.
export const revalidate = 1800;

export default async function LeadershipIndex() {
  // A failed query must surface as a real error, not silently redirect to a
  // guessed (and possibly nonexistent) year. The marketing route's error
  // boundary (`app/(marketing)/error.tsx`) handles it.
  let latestYear = new Date().getFullYear().toString();
  let allLeaders: Awaited<ReturnType<typeof getCachedLeadership>>;
  try {
    allLeaders = await getCachedLeadership();
  } catch (error) {
    // There is no fallback to build with, so a build with no database (CI)
    // leaves the page to be rendered on request.
    if (isProductionBuild()) await connection();
    throw error;
  }
  if (allLeaders.length > 0) {
    const years = allLeaders.map((l) => parseInt(l.year, 10));
    latestYear = Math.max(...years).toString();
  }

  redirect(`/leadership/${latestYear}`);
}

