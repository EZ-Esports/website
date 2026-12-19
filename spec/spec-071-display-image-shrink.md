# spec-071: Shrink Display Images (Logos and Avatars)

- **Spec ID:** spec-071
- **Title:** Store school logos, sponsor logos and leadership avatars at display size, and a one-time script to shrink the existing ones
- **Status:** Merged (#363); one-time shrink run against production on 2026-12-18 (39 files shrunk, 0 failed); no migration.
- **Date:** 2026-12-18
- **Scope:** `app/lib/image-thumbnail.ts` (`downscaleForDisplay`), `app/lib/storage-constants.ts` (`DISPLAY_MAX_EDGE`), `app/api/upload/route.ts`, `db/display-image-shrink.ts`, `db/shrink-display-images.ts`, npm script `db:shrink:display-images`. Follows [spec-070](spec-070-gallery-egress-limits.md); gallery thumbnails ([spec-014](spec-014-gallery-thumbnails.md)) are unchanged.

## Context

- The Supabase cached-egress quota was exceeded in December 2026 (incident 27). After the gallery fixes, logos and avatars were the next suspects: the site never displays a school logo larger than about 48 to 130 CSS px (the sponsor marquee renders up to 130x40) or a leadership avatar larger than about 112 CSS px, yet the stored files are up to 460 KB (logos) and 946 KB (avatars).
- The browser shrinks uploads to 2048 px (`app/lib/image-compression.ts`) and the server only validated (`inspectImage`) and stored the bytes as received. Only `gallery` got a thumbnail.
- Production at the time of writing (read-only counts): 31 school logos, 25 avatars, 0 sponsor logos. Most existing objects use legacy root-level keys (for example `50c747da-....png`) rather than `<section>/<id>/<ts>.<ext>`, and some avatars have no storage key at all.

## Decision: shrink in place, no thumbnail columns

Nothing on the site renders the originals of these three kinds of image, so a second, smaller copy would serve nothing. Overwriting the same object keeps every stored URL valid: no migration, no new columns, no display changes, and no Data Cache churn (the URLs do not change). The format is kept so the key's extension stays correct.

## Behaviour

- `downscaleForDisplay(bytes, { maxEdge })` decodes with the existing pixel limit, applies EXIF orientation, fits the image inside `maxEdge x maxEdge` without enlarging, and re-encodes in the SAME format: JPEG at quality 85 (mozjpeg), PNG lossless at maximum compression (alpha kept), WebP at quality 85.
- It returns the input untouched (`changed: false`) for GIFs, animated WebP and animated PNG (an `acTL` chunk before `IDAT`), for images whose longest edge is already within `maxEdge`, and whenever the re-encode is not smaller. It throws `ImageInputError` for bad input like the other helpers.
- `DISPLAY_MAX_EDGE`: `schools` 320, `sponsors` 480, `leadership` 448 px. Each is the largest rendered size times about 3 (high-DPI screens) plus a little room. Sponsors get 480 because the marquee sizes logos by height (`h-8`), so a very wide wordmark would otherwise end up with a soft height of about 40 px.
- JPEG decoding uses `failOn: 'none'` (only in this helper) so harmless warnings on large camera JPEGs are not turned into rejected uploads; a lightly truncated JPEG is therefore accepted, while input that cannot be decoded still fails. PNG and WebP keep the strict default.
- `POST /api/upload` applies it to every section except `gallery`, after validation, and stores the resulting bytes with the same `Cache-Control`. For these sections the key extension, the stored bytes and the content type all come from the DECODED format, not the client-declared MIME (a declared-JPEG upload that is really a PNG is stored as `.png`, `image/png`), whether or not the file was shrunk. The key shape and the response shape are unchanged. Gallery keeps its thumbnail path and full-size original, with the key extension from the declared MIME as before.

## Non-goals

- Formats are never converted. GIFs are never touched. Gallery behaviour is unchanged. The handbook PDF is out of scope. No display component changes.
- A logo can no longer be stored larger than its cap. If something ever needs a large logo, it must be uploaded through a different path than `/api/upload`.

## One-time shrink script (`npm run db:shrink:display-images`)

Not run as part of this PR. It is run later, after merge, and only when the owner says so. It reads `schools.logo_url`, `people.avatar_url` and `sponsors.logo_url` (soft-deleted rows excluded) and plans per row. Only an https object in the configured project's `admin-uploads` bucket qualifies; the key is derived from the URL and must rebuild to exactly that URL. Skipped and reported: no URL, external host, other bucket, an unusual URL, GIF, two rows sharing one object, and after measuring: already within the cap, would not get smaller, unreadable.

Safety design:

- **Dry run by default.** It downloads originals to measure them and prints a table (entity, name, key, before and after bytes and dimensions, action) with totals. It writes nothing to Storage or the database. The dry run does use egress (a download per candidate, tens of files).
- **`--apply` is refused** unless `--backup-dir=<dir>` is given and writable, `SEED_ALLOW_REMOTE` names the DB host, `DISPLAY_IMAGE_SHRINK_ALLOW` names the exact Storage host, and `--bucket=admin-uploads` is typed out. Use a folder under `db/backups/` (gitignored).
- **Size check, then verified local backup, before any overwrite.** The downloaded original must be the size Storage records for the object (`info()`), otherwise the file is skipped. The original is written to `<file>.partial` under the backup dir (key path preserved), renamed into place so a final-named backup is always complete, and read back for full byte equality. A failed backup skips the file. An existing backup with different bytes is never replaced and blocks the overwrite; a leftover `.partial` is overwritten with a message.
- **Same-key overwrite** (`upsert: true`, `Cache-Control` 31536000) with the content type of the decoded image (what the upload route now stores too, so bytes, key extension and content type agree even for an old object that was mislabelled).
- **Verification does not use the public URL.** Objects carry a 1-year `Cache-Control`, so the public URL can legitimately serve the old bytes for a while. After the upload the script checks Storage's recorded size (`info()`), downloads with a cache-busting nonce and requires byte equality, and checks the bytes decode. The first post-upload verification failure aborts the whole run (exit code 1) and prints the key and where its backup is; a failed item is reported as `failed`, never counted as shrunk.
- The code for this sequence is `applyShrink` in `db/display-image-shrink.ts` with injected dependencies, tested for ordering (backup, verify backup, upload, verify) and for never uploading after a backup problem.
- Env gates run before the backup directory is created, so a refused run writes nothing. Object keys containing `:` are refused (NTFS alternate data streams in backup paths). When two rows share one object it is planned once, with the larger of their caps.
- **No database writes.** Idempotent and resumable: shrunk objects are skipped on re-run.
- Restore is manual: upload the file from the backup dir back to its key.

## Caveats

- Browsers and the CDN may keep serving the old bytes for a while after an overwrite (the objects carry a 1-year cache header). Nothing purges them.
- The script was verified only with unit tests on synthetic images and mocks; it has not been run against real Storage.

## Production run (2026-12-18)

After merge, with the owner's go-ahead: a dry run (39 files to shrink, 16 left alone, 0 failed; 6.97 MB before, 1.05 MB after), then `--apply` with `--backup-dir=db/backups/display-images-2026-12-18` (gitignored): 39 shrunk, 0 failed, database untouched. Checked afterwards: the backup folder holds 39 files totalling exactly the 6,973,276 bytes of the originals with no leftover `.partial` files; a re-run of the dry run plans 0 files (idempotent); and the largest former files (a 473 KB school logo, a 968 KB avatar) are served at 42 KB and 76 KB through the public URL, cache-busted or not. The 16 files left alone were already within their cap or would not get smaller. 31 school logos and 25 avatars were in scope; sponsors have none.

## Verification

Unit tests: `downscaleForDisplay` (formats, alpha, GIF, within cap, not smaller, EXIF), the upload route for each outcome, and the script's planning code (key derivation, host and bucket gating, the `--apply` guard, totals, backup paths), plus an entry-point launch test. Nothing was run against production or Storage.
