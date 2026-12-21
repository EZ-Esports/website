/**
 * One-off generator for the /sponsors page photos (spec-077).
 *
 * The page shows pre-sized local WebP files with `unoptimized`, so it costs
 * zero Vercel image transformations (incident 19) and zero Supabase egress
 * (spec-070). This reads the repo-local originals in public/images/gallery/
 * and writes two widths of each into public/images/sponsors/photos/. Rerun
 * only when the photo list in app/(marketing)/sponsors/photos.ts changes:
 *
 *   npx tsx scripts/build-sponsor-photos.ts
 *
 * It touches no database and reads no .env.
 */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { PHOTO_FILES, PHOTO_WIDTHS } from '../app/(marketing)/sponsors/photo-files';

const SOURCE_DIR = join(process.cwd(), 'public/images/gallery');
const OUT_DIR = join(process.cwd(), 'public/images/sponsors/photos');
const MAX_BYTES = 150 * 1024;

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const { slug, source } of PHOTO_FILES) {
    for (const width of PHOTO_WIDTHS) {
      const out = join(OUT_DIR, `${slug}-${width}.webp`);
      // Step quality down until the file fits the budget.
      for (let quality = 78; quality >= 50; quality -= 6) {
        await sharp(join(SOURCE_DIR, source)).resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(out);
        if (statSync(out).size <= MAX_BYTES) break;
      }
      console.log(`${slug}-${width}.webp ${Math.round(statSync(out).size / 1024)} KB`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
