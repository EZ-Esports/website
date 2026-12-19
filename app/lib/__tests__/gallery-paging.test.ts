import { describe, it, expect } from 'vitest';
import {
  GALLERY_PAGE_SIZE,
  HOMEPAGE_GALLERY_LIMIT,
  limitHomepageGallery,
  nextVisibleCount,
} from '@/app/lib/gallery-paging';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('limitHomepageGallery', () => {
  it('returns everything when under the limit', () => {
    expect(limitHomepageGallery(range(5))).toEqual(range(5));
  });
  it('returns everything when exactly at the limit', () => {
    expect(limitHomepageGallery(range(HOMEPAGE_GALLERY_LIMIT))).toHaveLength(HOMEPAGE_GALLERY_LIMIT);
  });
  it('keeps the first N in order when over the limit', () => {
    expect(limitHomepageGallery(range(100))).toEqual(range(HOMEPAGE_GALLERY_LIMIT));
  });
  it('handles an empty list', () => {
    expect(limitHomepageGallery([])).toEqual([]);
  });
  it('does not mutate its input', () => {
    const input = range(100);
    limitHomepageGallery(input);
    expect(input).toHaveLength(100);
  });
});

describe('nextVisibleCount', () => {
  it('adds one page', () => {
    expect(nextVisibleCount(48, 120)).toBe(96);
  });
  it('caps at the total', () => {
    expect(nextVisibleCount(96, 120)).toBe(120);
  });
  it('never exceeds the total for short lists', () => {
    expect(nextVisibleCount(0, 10)).toBe(10);
    expect(GALLERY_PAGE_SIZE).toBe(48);
  });
});
