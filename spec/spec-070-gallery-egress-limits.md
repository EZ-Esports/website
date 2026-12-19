# spec-070: Gallery Egress Limits

- **Spec ID:** spec-070
- **Title:** Cap the homepage marquee, page /gallery, warn admins about missing thumbnails
- **Status:** Merged (#361); thumbnail backfill run against production on 2026-12-18; no migration
- **Date:** 2026-12-18
- **Scope:** `app/lib/gallery-paging.ts`, `app/(marketing)/page.tsx`, `app/(marketing)/gallery/GalleryGrid.tsx`, `app/lib/gallery-thumbnails.ts` (`countMissingThumbnails`), `app/(admin)/admin/gallery/page.tsx`. Builds on [spec-014](spec-014-gallery-thumbnails.md).

## Context

- The Supabase free-plan cached-egress quota was exceeded in December 2026. Supabase logs have not been inspected yet, so the gallery is the leading suspect, not a proven cause.
- A script-driven Instagram import created about 582 gallery rows on 2026-11-11 directly in Storage and the database, bypassing `/api/upload`, so none got a thumbnail. The `instagram-event-filter` job soft-deleted 483 of them the next day. The live gallery is 133 photos (130 on Supabase, 3 repo-local); 98 of the Supabase photos still have no thumbnail, so grids fall back to the full original (`getThumbnailSrc`). Those originals total 26.3 MB, average 275 KB, and three are over 1 MB (largest about 2.1 MB). Counted with read-only production queries and HEAD requests on 2026-12-18.
- `getCachedHomepageGallery` returned every live photo (133 at the time) and the homepage passed all of them to `MediaGrid`, an auto-scrolling marquee of lazy images. Time on the page kept loading more files.
- `/gallery` rendered every card at once.

## Decisions

- **Homepage cap:** `HOMEPAGE_GALLERY_LIMIT = 30`, the first 30 in admin display order, applied in `page.tsx`. The cached query is unchanged because `/gallery` needs the full list. The homepage lightbox pages through those 30 only.
- **/gallery paging:** `GALLERY_PAGE_SIZE = 48` cards first, a "Showing X of Y" status (`aria-live="polite"`), and a "Load more photos" outline button that disappears when everything is shown. Focus moves to the first newly shown card. The lightbox still navigates the full list, so Previous from the first card wraps to the last photo even if its card is not rendered.
- **Admin warning:** `/admin/gallery` shows a warning notice when `countMissingThumbnails` is above zero. It counts active, non-deleted rows with no thumbnail and an absolute http(s) `src`; repo-local `/images/...` paths are not Supabase egress.
- **Not in this PR:** running the thumbnail backfill, and thumbnails for sponsor logos, leadership avatars and the handbook.

## Backfill run (2026-12-18)

After the code merged and Supabase Storage answered again (it had returned 402), the existing `npm run db:backfill:gallery-thumbnails` was run with the user's approval. Procedure: dry run (98 `gallery-folder` rows, 0 legacy-root-key, 0 local-static; 497 soft-deleted and 35 already-thumbnailed rows skipped), a scoped `pg_dump` of `gallery_images` (378 KB, `db/backups/`, gitignored), then `--apply`: 98 thumbnails written, 0 failed, 0 rows changed underneath it. Afterwards no live Supabase-hosted gallery row lacks a thumbnail (130 of 130 reachable, 6.5 MB in total, about 50 KB each, down from 26.3 MB of originals for the 98 rows). The Data Cache is not cleared by the script: a staff member must save any gallery row unchanged in `/admin/gallery` before the public pages pick up the thumbnails.

## Cache headers (checked 2026-12-18)

A GET on originals, thumbnails, a school logo, a leadership avatar and the handbook PDF returns `Cache-Control: public, max-age=31536000`. A HEAD request reports `private, no-cache` for every object, including ones uploaded with the 1-year header, so HEAD is not evidence about caching.

## Verification

Unit tests for `limitHomepageGallery`, `nextVisibleCount`, `countMissingThumbnails` and `GalleryGrid` (jsdom, including Load more and lightbox wrap); `media-gallery-sizes.test.tsx` still passes. Nothing was run against production or Storage.
