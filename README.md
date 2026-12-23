# EDM Universe

English-first EDM artist discovery and long-form listening guides. The static client uses browser modules, local Space Grotesk fonts, approved Branded Alpha brand/genre artwork with genre-tuned canvas fallbacks, keyboard shortcuts (`/` to search, arrow keys inside Combine genres), and browser-local favorites. A web manifest supplies standalone display metadata and install icons. An open tab retains loaded stories during network interruptions. The app retries a failed archive request on reconnect. On loopback only, verified builds offer “Save for offline reading” in the footer. The opt-in worker checks the build digests before installing the reader files and catalog. It uses the network first and falls back only on network failure at the same address. HTTP errors pass through. Each activated build replaces older copies in its scope. The cache excludes artist art, brand derivatives, external media and the demo. Remove the copy from the footer before reusing the server address for a different app. Favorites are separate.

## Run

Use Node 22+ (or 24.2+) and Chromium. Tests resolve `CHROMIUM_PATH`, `/usr/bin/chromium`, Playwright's installed Chromium, or the container headless shell in that order.

```sh
npm ci --cache ./work/npm
npm run check
npm run dev
```

`npm run dev` (and `npm start`) builds `dist` and runs `npm run preview`, serving only `dist` on all interfaces at port 3000. Use it inside the private Cloud environment with an owner-only HTTP preview. For local-only use run `node_modules/.bin/http-server dist -a 127.0.0.1 -p 3000 -c-1` instead. The static server itself does not authenticate visitors.

For fictional data run `npm run demo` and `node_modules/.bin/http-server work/demo -a 127.0.0.1 -p 3001 -c-1`. Demo and archive builds have separate output directories, validation modes and favorites keys.

## Private preview verification

After fetching research, importing any reviewed changes and running `npm run check`, serve the current verified build on port 3000. From the repository root run `npm run verify-preview`. This checks the local HTTP service against the build and the fetched research snapshot. It compares approved profiles and revisions, checks internal evidence and reader editions, then exercises name search, chapters, recommendations, required notices, link destinations and return navigation at 320 and 1280 pixels.

A successful rehearsal below ten profiles reports how many remain. Before requesting feedback at ten, also verify the owner-only URL or supply a tested runnable build. The local check does not validate hosted access, third-party availability or licensing decisions.

After both checks pass, run `npm run package-preview` with Python 3.8+ available as `python3`. It builds the verified catalog again in an empty temporary folder and compares each output byte for byte with dist. Only these files and the launch instructions enter `preview/edm-universe-alpha.zip`. This excludes leftover brand images and demo files from earlier runs. A mismatch stops packaging and preserves the previous ZIP. Rerun the build and preview checks after any change to the reader or its assets.

## Archive handoff

Fetch the read-only research branch separately and stage its eligible records from a single commit. Keep the application checkout on the development revision. The Space mirror is optional.

```sh
git fetch origin refs/heads/research/artist-archive:refs/remotes/origin/research/artist-archive && npm run stage-research
```

The staging command reads the fetched remote-tracking ref locally, so use it only after a successful fetch. It checks research/progress/index.json and reads only research/exports/<artist_id>.json for APP_READY entries. Each v1 envelope must contain exactly one matching artist and revision. If a schema-valid export has milestones in append order, staging sorts a copy by year, preserves equal-year order and validates again. The pinned research commit retains the original order. All other validation errors stop staging. Direct imports still require chronological order. Unchanged records are skipped. An empty update produces no file and requires no import.

Review the new batch for original English text, source evidence, links, rights and required notices. Structural validation cannot establish factual accuracy or permission. Use only the exact file printed by the current run. Never import a wildcard of past batches.

```sh
npm run import -- "$batch_file"
npm run check
git diff -- content
```

[Version 1](content/archive-v1.schema.json) accepts a schema_version of 1 and an artists array. Each artist has an immutable artist_id, increasing integer revision, en-US language and APP_READY status. See [fictional data](test/fixtures.json) for the shape only. Never relabel fixtures. IDs starting with sample- are reserved. Use plain text for chapter bodies and chronological years for timeline events. Each recommended track has a stable track_id, unique within the artist, and a listening reason. Supply an optional HTTPS URL only when verified. Related IDs may refer to future imports and are hidden until resolved.

The importer processes files in argument order. Run one writer at a time. A failed validation leaves the previous catalog intact. Identical revisions are safe to replay. Updates replace whole artist records, preserve other artists and retain favorites by ID. Missing records do not imply deletion. Review and commit content/catalog.json and the generated content/last-import.json together. No live archive credentials or synchronization service are included.

See [progress](PROGRESS.md), [roadmap](ROADMAP.md) and [changes](CHANGELOG.md).

## Editorial and rights workflow

Keep the research archive read-only. Store complete references in the required `sources` array in the internal catalog. Keep claim mappings in `citations`, review evidence in `verification_records` and rights details in `licensing` (optional arrays of records). Carry all evidence forward when issuing a complete new revision. Never commit credentials or confidential materials to an unauthorized repository.

Before marking an export APP_READY, check every license. Copy all mandatory public credit and license wording verbatim into `required_notices` as objects with `text` and an optional HTTPS `url`. Include a separate entry for each required link. Hold records for review if the rights, placement or attribution requirements are unclear or cannot be met. The build cannot infer legal requirements from research notes.

Write original features anchored in a verified moment or musical detail. Connect scenes through the artist’s choices and the sounds listeners can hear. Never invent quotations, scenes or motives for real artists. Keep citations separate from clean reader prose. The build omits internal evidence and strips legacy numbered and footnote markers from prose. Resolve any other citation styles editorially before import. Required notices are displayed unchanged. Serve only generated reader files.

## Artist artwork v1

An artist may include an ordered `assets` array. Existing exports without it remain valid. Each record carries `version` 1, a `kind` (portrait, logo, performance, mask, character, mascot or album), HTTPS `source`, `rights` (pending, denied or verified) and `fallback` set to abstract. Keep artist approval independent of image clearance.

Only mark rights verified after checking permission for the exact file, processing, storage and intended private display. Record `license` evidence, visible `credit`, descriptive `alt`, lowercase `sha256` of the approved WebP and permitted `placements`. The first eligible image fills each card, hero or matching track slot. Track artwork requires a matching `track_id`. Gallery placement displays all eligible images in order. Put additional legally required wording and links in `required_notices`. Hold any asset whose conditions the UI cannot meet.

Use an optimized, metadata-stripped local derivative at `content/assets/<sha256>.webp` only when authorized. Never fetch from source URLs at runtime. Rebuild after bumping the artist revision on rights changes, replacing the generated preview files including the entire art directory. The build removes revoked images from generated output. Missing or undecodable images leave the original card and hero graphics in place. A digest mismatch fails the build. Test files and synthetic approvals are restricted to isolated checks.

## Reader editions

Keep each imported record intact in content/catalog.json. To edit the published prose for a private preview, use content/editorial/<artist_id>.json with the source revision, research_commit, summary, deep_dive and track_notes keyed by original track ID. The build validates the resulting story and accepts changes only to these text fields. A newer source revision requires reviewing the edition before rebuilding. Reconcile changes in claims, credits and rights first. Keep internal visual evidence in the matching <artist_id>.rights.json when supplied. That file never grants permission to display artwork. Never serve the content directory.
