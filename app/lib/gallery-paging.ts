/**
 * Homepage marquee length. The marquee auto-scrolls and its images are lazy, so
 * every extra photo in the row is eventually downloaded just by leaving the tab
 * open; a short row bounds that. The full set lives on /gallery.
 */
export const HOMEPAGE_GALLERY_LIMIT = 30;

/** Cards /gallery renders before "Load more", so a visit only fetches what is shown. */
export const GALLERY_PAGE_SIZE = 48;

/** The first `HOMEPAGE_GALLERY_LIMIT` items, keeping the admin display order. Never mutates. */
export function limitHomepageGallery<T>(items: T[]): T[] {
  return items.slice(0, HOMEPAGE_GALLERY_LIMIT);
}

/** How many cards to show after one more "Load more" click, capped at the total. */
export function nextVisibleCount(current: number, total: number, pageSize: number = GALLERY_PAGE_SIZE): number {
  return Math.min(Math.max(current, 0) + pageSize, total);
}
