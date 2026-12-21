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

  it('with throughId, lands on the first section when both fit, else shows the second one\'s bottom', () => {
    document.body.innerHTML = '<section id="impact"></section><section id="students"></section>';
    const impact = document.getElementById('impact')!;
    const students = document.getElementById('students')!;
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    setReducedMotion(false);

    impact.getBoundingClientRect = () => rect(1000, 1400);
    students.getBoundingClientRect = () => rect(1400, 1800);
    glideTo(click(), 'impact', undefined, { through: 'students' });
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1000, behavior: 'smooth' });

    students.getBoundingClientRect = () => rect(1400, 2000);
    glideTo(click(), 'impact', undefined, { through: 'students' });
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1100, behavior: 'smooth' });
  });

  it('never scrolls past the kept element on a short screen', () => {
    document.body.innerHTML = '<section id="impact"><dl data-keep></dl></section><section id="students"></section>';
    const impact = document.getElementById('impact')!;
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    setReducedMotion(true);
    impact.getBoundingClientRect = () => rect(1000, 1700);
    impact.querySelector('dl')!.getBoundingClientRect = () => rect(1200, 1650);
    document.getElementById('students')!.getBoundingClientRect = () => rect(1700, 2700);
    glideTo(click(), 'impact', undefined, { through: 'students', keep: '[data-keep]' });
    // Without the cap it would land at 1900, past the whole impact section.
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1200, behavior: 'auto' });
  });

  it('leaves the plain anchor jump alone when the section is missing', () => {
    const event = click();
    glideTo(event, 'nowhere');
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
