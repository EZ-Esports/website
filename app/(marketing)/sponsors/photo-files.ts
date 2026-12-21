/**
 * The eight source photos behind the /sponsors page and the widths they are
 * pre-sized to. Shared by `photos.ts` (rendering) and
 * `scripts/build-sponsor-photos.ts` (generation), so the two can't drift.
 * Sources are repo-local originals in public/images/gallery/.
 */
export const PHOTO_WIDTHS = [640, 1280] as const;
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number];

export const PHOTO_FILES = [
  { slug: 'packed-arena', source: 'gallery-2.png', width: 1280, height: 880 },
  { slug: 'watching-round', source: 'gallery-3.png', width: 1280, height: 880 },
  { slug: 'team-rows', source: 'gallery-5.png', width: 1280, height: 933 },
  { slug: 'street-selfie', source: 'gallery-6.png', width: 1280, height: 1056 },
  { slug: 'over-shoulder', source: 'gallery-8.png', width: 1280, height: 1056 },
  { slug: 'competing', source: 'gallery-9.png', width: 1280, height: 933 },
  { slug: 'arena-group', source: 'gallery-10.png', width: 1129, height: 823 },
  { slug: 'liu-arena', source: 'gallery-11.png', width: 1280, height: 933 },
] as const;

export type PhotoSlug = (typeof PHOTO_FILES)[number]['slug'];
