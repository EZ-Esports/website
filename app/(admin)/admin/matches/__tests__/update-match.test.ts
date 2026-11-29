import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updates: [] as unknown[],
}));

vi.mock('@/app/lib/auth', () => ({ requirePermission: vi.fn(async () => ({})) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock('@/app/lib/db', () => ({
  db: {
    update: () => ({
      set: (values: unknown) => ({
        where: async () => {
          mocks.updates.push(values);
        },
      }),
    }),
  },
}));

import { updateMatchScore } from '../actions';

describe('updateMatchScore with scheduledAt in EST/EDT', () => {
  beforeEach(() => {
    mocks.updates.length = 0;
  });

  it('updates scheduledAt when provided in Eastern wall time', async () => {
    const fd = new FormData();
    fd.set('status', 'scheduled');
    fd.set('homeScore', '');
    fd.set('awayScore', '');
    fd.set('scheduledAt', '2026-11-28T14:30');

    const res = await updateMatchScore('match-1', fd);
    expect(res).toEqual({ success: true });
    expect(mocks.updates).toHaveLength(1);
    expect(mocks.updates[0]).toMatchObject({
      status: 'scheduled',
      homeScore: null,
      awayScore: null,
      scheduledAt: new Date('2026-11-28T19:30:00.000Z'), // EST is UTC-5
    });
  });

  it('rejects invalid scheduledAt date string', async () => {
    const fd = new FormData();
    fd.set('status', 'scheduled');
    fd.set('scheduledAt', 'not-a-date');

    const res = await updateMatchScore('match-1', fd);
    expect(res).toEqual({ success: false, error: 'Invalid scheduled date and time.' });
    expect(mocks.updates).toHaveLength(0);
  });

  it('updates status and scores without scheduledAt when scheduledAt is omitted', async () => {
    const fd = new FormData();
    fd.set('status', 'completed');
    fd.set('homeScore', '13');
    fd.set('awayScore', '9');

    const res = await updateMatchScore('match-1', fd);
    expect(res).toEqual({ success: true });
    expect(mocks.updates).toHaveLength(1);
    expect(mocks.updates[0]).toEqual({
      status: 'completed',
      homeScore: 13,
      awayScore: 9,
    });
  });
});
