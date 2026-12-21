// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(nav.query) }));

import StandingsDivisions from '@/app/(marketing)/[game]/standings/StandingsDivisions';

const view = () => (
  <StandingsDivisions
    tabs={[{ label: 'Varsity', value: 'Varsity' }, { label: 'Junior Varsity', value: 'JV' }]}
    panels={{ Varsity: <p>varsity table</p>, JV: <p>jv table</p> }}
    defaultDivision="Varsity"
  />
);

function visit(search: string) {
  nav.query = search;
  window.history.replaceState(null, '', `/valorant/standings${search ? `?${search}` : ''}`);
  return render(view());
}

beforeEach(() => visit(''));
beforeEach(cleanup);
afterEach(cleanup);

describe('filters kept in the address', () => {
  it('has the default table in the server-rendered HTML', () => {
    expect(renderToStaticMarkup(view())).toContain('varsity table');
  });

  it('shows the view a shared link asks for, ignoring case', () => {
    visit('division=jv');
    expect(screen.getByText('jv table')).toBeTruthy();
  });

  it('writes a choice to the address without navigating, and drops the default', () => {
    visit('');
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Junior Varsity' })));
    expect(screen.getByText('jv table')).toBeTruthy();
    expect(window.location.search).toBe('?division=JV');
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Varsity' })));
    expect(window.location.search).toBe('');
  });

  it('removes a redirected link\'s old season parameter', () => {
    visit('season=2025-26&division=JV');
    expect(window.location.search).toBe('?division=JV');
  });
});
