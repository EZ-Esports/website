// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@/app/lib/onboarding/reschedule-actions', () => ({
  requestReschedule: vi.fn(),
  respondToReschedule: vi.fn(),
  counterReschedule: vi.fn(),
  cancelReschedule: vi.fn(),
}));
vi.mock('@/app/lib/onboarding/match-result-actions', () => ({
  cancelPendingResult: vi.fn(),
  getMatchScoreboardAction: vi.fn(),
  retryMatchResult: vi.fn(),
  submitMatchResult: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { MatchesSection } from '../MatchesSection';
import { StaffActingProvider } from '../StaffActing';
import type { ManagedSeasonItem, SchoolMatchItem } from '@/app/lib/school-matches';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const NOW_ISO = '2026-11-06T12:00:00.000Z';

const season = (over: Partial<ManagedSeasonItem> = {}): ManagedSeasonItem => ({
  id: 'season-1',
  name: '2026-27',
  gameId: 'g1',
  leagues: [
    { league: 'Varsity', label: 'Varsity', used: false },
    { league: 'JV', label: 'Junior Varsity', used: false },
  ],
  ...over,
});

const used = (varsity: boolean, jv: boolean) => [
  { league: 'Varsity', label: 'Varsity', used: varsity },
  { league: 'JV', label: 'Junior Varsity', used: jv },
];

const oneMatch: SchoolMatchItem = {
  id: 'm1',
  gameId: 'g1',
  gameName: 'Valorant',
  gameSlug: 'valorant',
  seasonName: '2026-27',
  division: 'Varsity',
  scheduledAt: '2026-12-01T00:00:00.000Z',
  status: 'scheduled',
  opponentName: 'Other High',
  isHome: true,
  ownScore: null,
  opponentScore: null,
  sameSchool: false,
  reschedule: null,
  rescheduledFrom: null,
  rescheduleAllowanceUsed: false,
  gameCount: 0,
  pendingResult: null,
};

function renderSection(opts: { matches?: SchoolMatchItem[]; seasons: ManagedSeasonItem[]; isStaff?: boolean }) {
  return render(
    <StaffActingProvider isStaff={!!opts.isStaff} schoolName="Test High">
      <MatchesSection
        matches={opts.matches ?? []}
        seasons={opts.seasons}
        schoolId="school-a"
        viewOnlyGameIds={[]}
        nowIso={NOW_ISO}
        showGame={false}
      />
    </StaffActingProvider>
  );
}

describe('MatchesSection reschedule banner', () => {
  it('shows the banner for a season with no matches, unused', () => {
    renderSection({ seasons: [season()] });
    expect(screen.getByText('2026-27: Reschedules remaining Varsity: 1 of 1 · Junior Varsity: 1 of 1')).toBeTruthy();
    expect(screen.getByText('Each league (Varsity, JV) gets one reschedule per season.')).toBeTruthy();
  });

  it('shows the used state for a season with no matches', () => {
    renderSection({ seasons: [season({ leagues: used(true, true) })] });
    expect(screen.getByText('2026-27: Reschedules remaining Varsity: 0 of 1 · Junior Varsity: 0 of 1')).toBeTruthy();
  });

  it('counts each league separately: Varsity used leaves JV available, and vice versa', () => {
    renderSection({
      seasons: [
        season({ leagues: used(true, false) }),
        season({ id: 'season-2', name: '2027-28', leagues: used(false, true) }),
      ],
    });
    expect(screen.getByText('2026-27: Reschedules remaining Varsity: 0 of 1 · Junior Varsity: 1 of 1')).toBeTruthy();
    expect(screen.getByText('2027-28: Reschedules remaining Varsity: 1 of 1 · Junior Varsity: 0 of 1')).toBeTruthy();
  });

  it('shows one banner per in-scope season, alongside a season that has matches', () => {
    renderSection({
      matches: [oneMatch],
      seasons: [season(), season({ id: 'season-2', name: '2027-28', gameId: 'g2', leagues: used(true, true) })],
    });
    expect(screen.getByText('2026-27: Reschedules remaining Varsity: 1 of 1 · Junior Varsity: 1 of 1')).toBeTruthy();
    expect(screen.getByText('2027-28: Reschedules remaining Varsity: 0 of 1 · Junior Varsity: 0 of 1')).toBeTruthy();
    expect(screen.getAllByRole('status')).toHaveLength(2);
  });

  it('keeps the banner when every match is completed', () => {
    renderSection({
      matches: [{ ...oneMatch, status: 'completed', ownScore: 2, opponentScore: 1 }],
      seasons: [season()],
    });
    expect(screen.getByText('2026-27: Reschedules remaining Varsity: 1 of 1 · Junior Varsity: 1 of 1')).toBeTruthy();
  });

  it("shows staff each game's counts as the school's, saying staff are exempt", () => {
    renderSection({
      seasons: [
        season({ gameName: 'Valorant', leagues: used(true, false) }),
        season({ id: 'season-2', gameId: 'g2', gameName: 'League of Legends', leagues: used(true, true) }),
      ],
      isStaff: true,
    });
    expect(screen.getByText("Valorant 2026-27: School's reschedules remaining Varsity: 0 of 1 · Junior Varsity: 1 of 1")).toBeTruthy();
    expect(screen.getByText("League of Legends 2026-27: School's reschedules remaining Varsity: 0 of 1 · Junior Varsity: 0 of 1")).toBeTruthy();
    expect(screen.getAllByText('Each league (Varsity, JV) gets one reschedule per season. Staff are exempt from this limit.')).toHaveLength(2);
  });

  it('keeps Request reschedule for staff while the banner shows none left', () => {
    renderSection({
      matches: [{ ...oneMatch, rescheduleAllowanceUsed: true }],
      seasons: [season({ leagues: used(true, true) })],
      isStaff: true,
    });
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Request reschedule' })).toBeTruthy();
  });

  it('shows no banner when there are no in-scope seasons', () => {
    renderSection({ seasons: [] });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
