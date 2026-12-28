// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StripScroller from '../_hub/StripScroller';

/** jsdom has no layout: a strip `client` wide over `content`, whose [data-next] item starts at `nextAt`. */
let layout = { client: 1000, content: 5000, nextAt: 3000 };
const scrollBy = vi.fn();

beforeEach(() => {
  layout = { client: 1000, content: 5000, nextAt: 3000 };
  scrollBy.mockReset();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => layout.client);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => layout.content);
  // As in a browser, scrollLeft stays within what there is to scroll.
  let left = 0;
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockImplementation(() => left);
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'set').mockImplementation((value: number) => {
    left = Math.max(0, Math.min(value, layout.content - layout.client));
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { left: this.dataset.next ? layout.nextAt - left : 0 } as DOMRect;
  });
  HTMLElement.prototype.scrollBy = scrollBy;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const strip = (nextId: string | null) => (
  <StripScroller label="Matches" header={<h2>Season</h2>} nextId={nextId}>
    <ol>
      <li>Played</li>
      {nextId && <li data-next="true">{nextId}</li>}
    </ol>
  </StripScroller>
);
const region = () => screen.getByRole('region', { name: 'Matches' });
const earlier = () => screen.getByRole('button', { name: 'Earlier matches' });
const later = () => screen.getByRole('button', { name: 'Later matches' });

describe('StripScroller', () => {
  it('opens on the next match with room for the results before it', () => {
    render(strip('a'));
    expect(region().scrollLeft).toBe(3000 - 360);
    expect(earlier()).toHaveAttribute('aria-disabled', 'false');
    expect(later()).toHaveAttribute('aria-disabled', 'false');
  });

  it('opens at the end when nothing is upcoming', () => {
    render(strip(null));
    expect(region().scrollLeft).toBe(4000);
    expect(later()).toHaveAttribute('aria-disabled', 'true');
  });

  it('follows the next match, until the visitor has scrolled', () => {
    const { rerender } = render(strip('a'));
    layout.nextAt = 3500;
    rerender(strip('b'));
    expect(region().scrollLeft).toBe(3500 - 360);

    fireEvent.wheel(region());
    layout.nextAt = 3900;
    rerender(strip('c'));
    expect(region().scrollLeft).toBe(3500 - 360);
  });

  it('pages both ways, and stops at the edges without losing the button', () => {
    render(strip('a'));
    fireEvent.click(later());
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 800, behavior: 'smooth' });
    fireEvent.click(earlier());
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -800, behavior: 'smooth' });

    region().scrollLeft = 0;
    fireEvent.scroll(region());
    expect(earlier()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(earlier());
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it('jumps instead of gliding under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(strip('a'));
    fireEvent.click(later());
    expect(scrollBy).toHaveBeenCalledWith({ left: 800, behavior: 'auto' });
  });

  it('has no arrows and no tab stop when everything fits', () => {
    layout.content = 1000;
    render(strip('a'));
    expect(screen.queryByRole('button')).toBeNull();
    expect(region()).not.toHaveAttribute('tabindex');
  });

  it('is a tab stop when it scrolls', () => {
    render(strip('a'));
    expect(region()).toHaveAttribute('tabindex', '0');
  });
});
