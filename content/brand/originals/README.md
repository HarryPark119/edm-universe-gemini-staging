# Private artwork inbox

Upload original files here on codex/discovery-pwa. Keep the Gemini names where available. Label the three genre files melodic-dubstep, future-bass and heavy-dubstep if their original names do not identify them. A ZIP may be deposited here for manual review. This folder is never copied to the reader build.

The adjacent inventory records requested Library references only. No file is considered received or verified by its name. Compare each original visually with the requested role before recording a digest. Inspect transparency on dark and light backgrounds, review crops, then prepare optimized derivatives without overwriting originals. Extra artwork needs its own approval record.

For private use only, add content/brand/review.json with version 1 and an assets object keyed by approved role. Each record needs libraryId, original (basename in this folder), sha256 of the original, rights set to private-alpha, and a files object mapping every required derivative basename to its SHA-256. Store those outputs under content/brand/web. See brand.js for sizes. Only reviewed outputs ship. Remove a role and rebuild to withdraw it. Keep the metadata and source originals private.

## Prepare candidates for review

From the repository root run `npm ci --cache ./work/npm-cache` and then `npm run prepare-brand -- <role> <basename>` for each identified original. For example, after the galaxy file arrives, run `npm run prepare-brand -- galaxy Gemini_Generated_Image_dbfd176d1d60f713.webp`.

The command writes to a fresh ignored work/brand-review-* directory. It records source dimensions, Library ID and source and derivative hashes in pending.json. The ID comes from the chosen inventory role and does not authenticate the file. Check the original and each output before changing rights or copying anything into the reviewed pack.

- Galaxy produces 192 and 512 pixel square PNGs with dark padding to preserve the full mark.
- Hero and genre roles produce WebP at 640 and 1440 pixels wide, preserving aspect ratio. Inspect any enlargement at display size.
- Horizontal, transparent and mono marks use lossless WebP. The transparent role must contain both visible and fully clear pixels. Inspect edges on light and dark backgrounds before accepting.
- The loading splash fits within 1440 pixels on its longest side.

After review, copy the accepted derivatives into content/brand/web and merge only the accepted record into review.json with private-alpha rights. Keep unrelated approvals intact. Run npm run check and inspect the private build at mobile and desktop sizes. A passing file check alone does not establish visual quality or permission.
