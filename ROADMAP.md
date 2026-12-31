# Development roadmap

- [x] Resume the discovery branch, restore build scripts, define archive v1 and separate sample content.
- [x] Test discovery, filtering, profiles, reading, track recommendations, source links, related navigation and local favorites.
- [x] Compare the first durable archive export with v1. Add a tested adapter if fields differ. Review citations and rights, then import and commit validated changes.
- [x] Confirm the existing hourly task runs against the saved Cloud environment. Fetch the latest development branch before each run, preserve edits, run npm run check and push only fast-forward updates to codex/discovery-pwa.
- [x] Test ten imported artists on mobile and desktop, compare outgoing links and prepare a private downloadable feedback build. See preview/README.md.
- [x] Activate Branded Alpha artwork (wordmark, icons, splash, hero, and Melodic dubstep / Future bass / Heavy dubstep backdrops), upgrade card/profile/timeline visual design, add genre-tuned fallback art, expand track platform labels (Spotify, SoundCloud, YouTube Music), and add keyboard shortcuts and arrow-key genre navigation.
- [ ] [HIGHEST PRIORITY] Add an automated script (and workflow step alongside fetch-artist-images) that searches Wikimedia Commons / Wikidata for official public SVG or transparent PNG logos for artists in catalog.json, saves them locally, and renders them as clean monochrome white overlays centered over the abstract 3D genre artwork on Artist Directory cards and artist headers (falling back to a clean styled artist-name wordmark overlay over a subtle dark gradient scrim whenever no logo file is found, so every card displays an overlay).
- [ ] Redesign the artist profile navigation directly below the hero banner into 4 interactive section cards (Music with track count, Deep Dive with chapter count, Timeline with milestone count, Explore with related artist count) with an acid-lime active border glow, plus a centered "Full profile" toggle pill to view all sections at once.
- [ ] Upgrade the Music section with a "Listen to [Artist] across platforms" bar and "START HERE" track cards, each featuring a concise one-line listening cue and sleek pill buttons with Spotify and YouTube Music brand icons paired with search icons on the right.
- [ ] Enhance the Explore section with an "EXPLORE MORE VIBES" panel containing mood filter pills (All vibes, Euphoric melodic, Heavy & bass, Festival anthems) and quick-jump artist link pills above the Related artists card grid.
- [ ] Replace text-based music streaming links (Spotify, YouTube Music, SoundCloud, Apple Music, etc.) on artist profiles with crisp inline SVG brand icon buttons (minimum 44x44px mobile touch targets, subtle brand hover colors, and preserved `aria-label` / accessible text so all existing browser tests pass).
- [ ] Recheck authenticated hosted access and external listening availability when network policy permits.
- [ ] Expand the verified artist directory from 28 to 100+ artists from reviewed `research/artist-archive` exports, enrich verified Spotify/Apple Music/YouTube listening links, and add cleared artist photography where licensing permits.
- [ ] Before 100 artists, benchmark search and artwork rendering, continue auditing keyboard navigation and contrast, maintain offline behavior with cache invalidation, and connect independent shows and festival adapters once a live provider is approved. Keep live event data unavailable until a provider is approved.
- [ ] At 100 verified artists, audit regression results, accessibility, privacy, security, editorial rights and provider terms. Prepare a release candidate for approval. No main merge, public deployment, purchases or store submission without approval.

## Directory benchmark

Run `npm run benchmark` with Chromium. A loopback server serves the private demo. Playwright substitutes 100 fictional cards in memory at 320 and 1280 pixels. The verified catalog and the packaged preview are untouched.

After one warm-up, each of 20 cycles narrows to the final artist and restores all cards. Median and p95 times include the synchronous input handler and layout in milliseconds. They exclude deferred paint, network and device input latency. Initial painted canvas counts and the largest number of grid mutations per restore are reported separately. Compare repeated runs on the same idle machine. Fewer DOM mutations alone do not establish lower latency.

The scroll phase jumps to every tenth card that still needs artwork after the search cycles. It reports how many cards were sampled and the longest delay from requesting a scroll to observing the completed drawing on an animation frame. This includes browser scheduling. It does not measure physical display latency. A pixel check after timing rejects blank canvases.


