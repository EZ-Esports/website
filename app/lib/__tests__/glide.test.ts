// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MouseEvent } from 'react';
import { glideTo } from '@/app/lib/glide';

const click = () => ({ preventDefault: vi.fn() }) as unknown as MouseEvent<HTMLElement>;
const setReducedMotion = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('glideTo', () => {
  it('glides to the section and focuses it', () => {
    document.body.innerHTML = '<section id="tiers" tabindex="-1"></section>';
    const section = document.getElementById('tiers')!;
    section.scrollIntoView = vi.fn();
    setReducedMotion(false);
    const event = click();
    glideTo(event, 'tiers');
    expect(event.preventDefault).toHaveBeenCalled();
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(section).toHaveFocus();
    expect(location.hash).toBe('#tiers');
  });

  it('jumps instantly under reduced motion and can focus something inside', () => {
    document.body.innerHTML = '<div id="topics"><input type="radio" checked /></div>';
    const section = document.getElementById('topics')!;
    section.scrollIntoView = vi.fn();
    setReducedMotion(true);
    glideTo(click(), 'topics', 'input:checked');
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(section.querySelector('input')).toHaveFocus();
  });

  it('leaves the plain anchor jump alone when the section is missing', () => {
    const event = click();
    glideTo(event, 'nowhere');
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
