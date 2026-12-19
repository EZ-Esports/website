// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const actions = vi.hoisted(() => ({
  requestReschedule: vi.fn(),
  respondToReschedule: vi.fn(),
  counterReschedule: vi.fn(),
  cancelReschedule: vi.fn(),
}));
vi.mock('@/app/lib/onboarding/reschedule-actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { RescheduleCell } from '../RescheduleControls';
import { StaffActingProvider } from '../StaffActing';
import type { SchoolMatchItem } from '@/app/lib/school-matches';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const NOW = new Date('2026-10-25T12:00:00.000Z');

const match = (over: Partial<SchoolMatchItem> = {}): SchoolMatchItem => ({
  id: 'm1',
  gameId: 'g1',
  gameName: 'Valorant',
  gameSlug: 'valorant',
  seasonName: '2026-27',
  division: 'Varsity',
  scheduledAt: '2026-11-20T00:00:00.000Z',
  status: 'scheduled',
  opponentName: 'Other High',
  isHome: true,
  ownScore: null,
  opponentScore: null,
  sameSchool: false,
  reschedule: null,
  rescheduledFrom: null,
  rescheduleAllowanceUsed: true,
  gameCount: 0,
  pendingResult: null,
  ...over,
});

function renderCell(isStaff: boolean, item = match()) {
  return render(
    <StaffActingProvider isStaff={isStaff} schoolName="Test High">
      <RescheduleCell match={item} schoolId="school-a" now={NOW} viewOnly={false} />
    </StaffActingProvider>,
  );
}

describe('RescheduleCell and the reschedule allowance', () => {
  it('hides Request for a manager whose school used its allowance', () => {
    renderCell(false);
    expect(screen.queryByRole('button', { name: 'Request reschedule' })).toBeNull();
    expect(screen.getByText('No reschedules remaining in this league this season.')).toBeTruthy();
  });

  it('offers Request to a staff admin even when the school used its allowance', () => {
    renderCell(true);
    expect(screen.getByRole('button', { name: 'Request reschedule' })).toBeTruthy();
    expect(screen.queryByText('No reschedules remaining in this league this season.')).toBeNull();
  });
});

describe('RescheduleCell cancel', () => {
  const open = match({
    reschedule: {
      id: 'req-1',
      status: 'pending_opponent',
      requestedBySchoolId: 'school-a',
      requestedBySchoolName: 'Test High',
      reason: 'Exam',
      isLate: false,
      acceptedOptionId: null,
      staffNote: null,
      options: [],
    } as never,
  });

  it('sends a manager cancel straight away', async () => {
    actions.cancelReschedule.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    renderCell(false, open);
    await user.click(screen.getByRole('button', { name: 'View request' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel request' }));
    await waitFor(() => expect(actions.cancelReschedule).toHaveBeenCalledWith({ requestId: 'req-1', schoolId: 'school-a' }));
  });

  it('asks a staff admin to confirm first, and sends nothing until they do', async () => {
    actions.cancelReschedule.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    renderCell(true, open);
    await user.click(screen.getByRole('button', { name: 'View request' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel request' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm.textContent).toContain("You're acting as Test High as staff. Confirm?");
    expect(actions.cancelReschedule).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(actions.cancelReschedule).toHaveBeenCalledWith({ requestId: 'req-1', schoolId: 'school-a' }));
  });
});

describe('RescheduleCell and times stored at the old 7:00 PM start', () => {
  const SEVEN_PM = '2026-11-13T00:00:00.000Z';
  const EIGHT_PM = '2026-11-13T01:00:00.000Z';
  const open = (status: 'pending_opponent' | 'pending_requester', proposedAt: string) =>
    match({
      reschedule: {
        id: 'req-1',
        status,
        requestedBySchoolId: status === 'pending_opponent' ? 'school-b' : 'school-a',
        requestedBySchoolName: 'Other High',
        reason: 'Exam',
        isLate: false,
        acceptedOptionId: null,
        staffNote: null,
        options: [{ id: 'opt-1', proposedAt, proposedBy: status === 'pending_opponent' ? 'requester' : 'opponent' }],
      } as never,
    });
  const respond = async (item: SchoolMatchItem) => {
    const user = userEvent.setup();
    renderCell(false, item);
    await user.click(screen.getByRole('button', { name: 'Respond' }));
    await screen.findByRole('dialog');
    return user;
  };

  it('offers the opponent decline and counter, not accept', async () => {
    await respond(open('pending_opponent', SEVEN_PM));
    expect((screen.getByRole('radio') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Accept this time' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suggest other times' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  });

  it('lets the requester cancel a stale counter-offer from the respond dialog', async () => {
    actions.cancelReschedule.mockResolvedValue({ success: true });
    const user = await respond(open('pending_requester', SEVEN_PM));
    expect(screen.queryByRole('button', { name: 'Accept this time' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel request' }));
    await waitFor(() => expect(actions.cancelReschedule).toHaveBeenCalledWith({ requestId: 'req-1', schoolId: 'school-a' }));
  });

  it('leaves an 8:00 PM time acceptable', async () => {
    await respond(open('pending_opponent', EIGHT_PM));
    expect((screen.getByRole('radio') as HTMLInputElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Accept this time' })).toBeTruthy();
    expect(screen.queryByText('No longer available')).toBeNull();
  });
});
