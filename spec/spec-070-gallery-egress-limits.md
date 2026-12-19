# spec-070: Gallery Egress Limits

- **Spec ID:** spec-070
- **Title:** Cap the homepage marquee, page /gallery, warn admins about missing thumbnails
- **Status:** Implemented, unmerged; no migration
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

## Verification

Unit tests for `limitHomepageGallery`, `nextVisibleCount`, `countMissingThumbnails` and `GalleryGrid` (jsdom, including Load more and lightbox wrap); `media-gallery-sizes.test.tsx` still passes. Nothing was run against production or Storage.
