import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));

vi.mock('next/cache', () => mocks);
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/app/lib/auth', () => ({ requirePermission: vi.fn(async () => ({ id: 'staff-1' })) }));
vi.mock('@/app/lib/db', () => {
  const where = () => Object.assign(Promise.resolve(), { limit: async () => [] });
  return {
    db: {
      select: () => ({ from: () => ({ where }) }),
      update: () => ({ set: () => ({ where }) }),
    },
  };
});

import { archiveNewsPost, deleteNewsPost, publishNewsPost, unpublishNewsPost, updateNewsPost } from '../actions';

const form = new FormData();
form.set('title', 'T');
form.set('content', 'C');
form.set('category', 'League');

describe('news actions refresh the article page', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['publish', () => publishNewsPost('post-1')],
    ['unpublish', () => unpublishNewsPost('post-1')],
    ['archive', () => archiveNewsPost('post-1')],
    ['delete', () => deleteNewsPost('post-1')],
    ['update', () => updateNewsPost('post-1', form)],
  ])('%s', async (_name, act) => {
    await act();
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/news/post-1');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/news');
  });
});
