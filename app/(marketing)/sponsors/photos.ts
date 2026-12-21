import { PHOTO_FILES, type PhotoSlug, type PhotoWidth } from './photo-files';

/**
 * Event photos for the Sponsors page.
 *
 * Zero transformations, zero Supabase: every photo is a pre-sized local WebP
 * in public/images/sponsors/photos/ (made once by
 * `scripts/build-sponsor-photos.ts` from the repo originals), rendered with
 * `unoptimized` so nothing goes through `/_next/image` (incident 19: the
 * Vercel transformation quota ran out) and nothing comes from Supabase
 * Storage, the DB-backed gallery query or `gallery_images` URLs (spec-070,
 * spec-071). Eight photos at most (spec-077). Alt text describes what is
 * actually in each photo.
 */
export interface SponsorPhoto {
  slug: PhotoSlug;
  alt: string;
  /** Width / height of the original, which every derivative keeps. */
  aspectRatio: number;
}

const ALT: Record<PhotoSlug, string> = {
  'packed-arena': 'A packed esports arena of students waving at the camera',
  'watching-round': 'Students crowding around a monitor to watch a Valorant round',
  'team-rows': 'A large group of players standing and kneeling between rows of gaming stations',
  'street-selfie': 'Students taking a group selfie on a city street at night',
  'over-shoulder': 'Students watching a match over a player’s shoulder',
  competing: 'Rows of students competing side by side',
  'arena-group': 'A big group of students posing together in an esports arena',
  'liu-arena': 'Students cheering with framed photos of friends at the Long Island University esports arena',
};

const bySlug = Object.fromEntries(
  PHOTO_FILES.map((f) => [f.slug, { slug: f.slug, alt: ALT[f.slug], aspectRatio: f.width / f.height }]),
) as Record<PhotoSlug, SponsorPhoto>;

export const PHOTOS = {
  packedArena: bySlug['packed-arena'],
  watchingRound: bySlug['watching-round'],
  teamRows: bySlug['team-rows'],
  streetSelfie: bySlug['street-selfie'],
  overShoulder: bySlug['over-shoulder'],
  competing: bySlug.competing,
  arenaGroup: bySlug['arena-group'],
  liuArena: bySlug['liu-arena'],
} as const;

/** Path of one pre-sized derivative. Pick the width by the slot's largest on-screen size. */
export function photoSrc(photo: SponsorPhoto, width: PhotoWidth): string {
  return `/images/sponsors/photos/${photo.slug}-${width}.webp`;
}
