// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import SeasonSelect from '@/app/components/ui/SeasonSelect';

afterEach(cleanup);

async function pick(from: string) {
  window.history.replaceState(null, '', from);
  render(
    <SeasonSelect
      seasons={[
        { name: 'a-old-cup', isActive: false, href: '/tetris/seasons/a-old-cup/bracket' },
        { name: 'b-new-cup', isActive: true, href: '/tetris/bracket' },
      ]}
      selected="a-old-cup"
    />
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button'));
  await user.click(screen.getByRole('option', { name: /b-new-cup/ }));
}

describe('SeasonSelect', () => {
  // The redirect of an old link leaves its query on the address; carried along, it bounces back.
  it.each(['tournament', 'season'])('leaves an old ?%s= behind', async (param) => {
    await pick(`/tetris/seasons/a-old-cup/bracket?${param}=a-old-cup`);
    expect(push).toHaveBeenLastCalledWith('/tetris/bracket');
  });

  it('keeps the filters', async () => {
    await pick('/tetris/seasons/a-old-cup/bracket?season=a-old-cup&division=JV&game=tetris');
    expect(push).toHaveBeenLastCalledWith('/tetris/bracket?division=JV');
  });
});
