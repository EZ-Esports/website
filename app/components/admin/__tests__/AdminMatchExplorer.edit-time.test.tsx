// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  updateMatchScore: vi.fn(),
  deleteMatches: vi.fn(),
  fetchPage: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/admin/matches',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/app/(admin)/admin/matches/actions', () => ({
  updateMatchScore: mocks.updateMatchScore,
  deleteMatch: vi.fn(),
  deleteMatches: mocks.deleteMatches,
}));
vi.mock('@/app/lib/match-actions', () => ({
  fetchStaffMatchesPage: mocks.fetchPage,
  fetchStaffMatchTabCounts: vi.fn(async () => ({ 'needs-results': 0, upcoming: 1, completed: 0, all: 1 })),
}));
vi.mock('@/app/components/admin/ScheduleMatchDialog', () => ({ default: () => null }));
vi.mock('@/app/components/admin/GenerateSeasonDialog', () => ({ default: () => null }));

import AdminMatchExplorer from '../AdminMatchExplorer';

afterEach(() => {
  cleanup();
  mocks.updateMatchScore.mockReset();
  mocks.deleteMatches.mockReset();
  mocks.fetchPage.mockReset();
});

const item = {
  id: '00000000-0000-4000-8000-000000000001',
  seasonId: 's1',
  scheduledAt: '2026-11-28T19:30:00.000Z', // 2026-11-28 14:30 EST
  status: 'scheduled' as const,
  homeScore: null,
  awayScore: null,
  division: 'Varsity',
  homeTeam: 'Home 1',
  awayTeam: 'Away 1',
};

function renderExplorer() {
  return render(
    <AdminMatchExplorer
      seasons={[{ id: 's1', name: 'Fall', gameId: 'g1', isActive: true }]}
      games={[{ id: 'g1', shortName: 'VAL', displayName: 'Valorant', slug: 'valorant' }]}
      initialPage={{ items: [item], nextCursor: null }}
      initialFilters={{ gameId: '', seasonId: '' }}
      initialTab="upcoming"
      initialCounts={{ 'needs-results': 0, upcoming: 1, completed: 0, all: 1 }}
      serverNow="2026-01-01T00:00:00.000Z"
      scheduleForm={{} as never}
      generateSchools={[]}
    />,
  );
}

describe('AdminMatchExplorer scheduled time edit', () => {
  it('displays the scheduled time input in EST/EDT and submits updated time', async () => {
    mocks.updateMatchScore.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    renderExplorer();

    // Click "Edit" for the match
    await user.click(screen.getByRole('button', { name: 'Edit for Home 1 vs Away 1' }));

    // Scheduled time input should be present and pre-filled with Eastern wall time
    const timeInput = screen.getByLabelText(/Scheduled time/i) as HTMLInputElement;
    expect(timeInput).toBeTruthy();
    expect(timeInput.value).toBe('2026-11-28T14:30');

    // Change scheduled time
    await user.clear(timeInput);
    await user.type(timeInput, '2026-11-28T16:00');

    // Submit form
    await user.click(screen.getByRole('button', { name: 'Save match' }));

    await waitFor(() => expect(mocks.updateMatchScore).toHaveBeenCalledTimes(1));
    const [callId, callFormData] = mocks.updateMatchScore.mock.calls[0] as [string, FormData];
    expect(callId).toBe(item.id);
    expect(callFormData.get('scheduledAt')).toBe('2026-11-28T16:00');
  });
});
