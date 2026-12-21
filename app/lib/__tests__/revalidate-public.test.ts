import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock('next/cache', () => ({ revalidatePath }));

import { revalidateGameHubs, revalidateTeamPages } from '@/app/lib/revalidate-public';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf-8');

describe('game page revalidation', () => {
  beforeEach(() => revalidatePath.mockClear());

  it('names page files that exist, route group included', () => {
    revalidateGameHubs();
    revalidateTeamPages();
    expect(revalidatePath).toHaveBeenCalledTimes(4);
    for (const [route, type] of revalidatePath.mock.calls) {
      expect(type).toBe('page');
      expect(fs.existsSync(path.resolve(process.cwd(), `app${route}/page.tsx`)), route).toBe(true);
    }
  });

  // Matches, results, standings, seasons, schools, teams and rosters all show on the hubs.
  it.each([
    'app/(admin)/admin/league/actions.ts',
    'app/(admin)/admin/league/season-schools-actions.ts',
    'app/(admin)/admin/matches/actions.ts',
    'app/(admin)/admin/matches/generate-season-actions.ts',
    'app/(admin)/admin/standings/actions.ts',
    'app/(admin)/admin/schools/actions.ts',
    'app/(admin)/admin/schools/[schoolId]/rosters/actions.ts',
    'app/lib/onboarding/match-result-actions.ts',
    'app/lib/onboarding/reschedule-actions.ts',
    'app/lib/onboarding/portal-actions.ts',
  ])('%s refreshes the hubs', (file) => {
    expect(read(file)).toContain('revalidateGameHubs();');
  });
});
