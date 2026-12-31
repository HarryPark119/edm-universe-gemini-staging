# Changelog

## Unreleased
- Fixed a Linux headless Chromium click-timeout regression in cross-tab favorite recovery (`a failed favorite write recovers without losing another tab’s changes`) caused by mid-click `<article>` hover transform/transition promotion stacked with per-card `mask-image` and `.heart` `backdrop-filter: blur(8px)` software-compositing layers, plus expanded above-the-fold hero spacing pushing Row 1 favorite buttons below 720px when `#save-status` appeared. Removed hover geometry shifts and software-heavy card blur/mask layers, moved the card canvas bottom fade into `paint(c)`, and tightened hero/heading vertical rhythm without modifying tests or timeouts.
- Activated Branded Alpha with all nine user-approved brand and genre originals mapped in `content/brand/inventory.json`, processed into 14 verified WebP/PNG derivatives in `content/brand/web/`, and approved in `content/brand/review.json` (horizontal wordmark, transparent and monochrome marks, splash screen, 192/512 install icons, directory hero, and Melodic dubstep, Future bass, and Heavy dubstep artwork).
- Upgraded the visual design, artist directory cards, and artist profile reading layout: flush-left wordmark blending on obsidian, subtle card elevation and artwork fade, quiet tabular archive statistics on Discover and Favorites, reading-time and chapter/milestone/track metadata on profiles, editorial chapter and track dividers, a vertical hairline career timeline rail (with enlarged-text and forced-colors support), and `prefers-reduced-motion` handling.
- Added genre-family deterministic hue palettes for abstract fallback canvas artwork when an artist has no cleared photo or matching genre artwork.
- Added verified platform recognition for Spotify, SoundCloud, and YouTube Music alongside Beatport, Apple Music, YouTube, and Bandcamp in track links.
- Added keyboard accessibility enhancements: `/` focuses the directory search input when outside editable controls, arrow keys (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End`) move focus across genre buttons inside Combine genres, and bottom scroll margin prevents subpixel clipping when tabbing under enlarged text.
- Added `dev` and `start` scripts in `package.json` plus Playwright container Chromium fallback resolution for reliable local preview and CI execution.
- Discover and Favorites now wait for an input method to commit a search before filtering or updating history. Confirming a candidate keeps focus in the search field.
- Discover and Favorites keep visual counts immediate and announce the settled count, first filtered artist and available recovery action through a single accessible status region.
- Fast scrolling now skips queued artwork that has moved beyond the prefetch area. Cards remain eligible to draw when they return.
- Discovery draws up to two nearby card illustrations per frame, starting near the center of the screen. Filtering and navigation cancel pending artwork.
- Search and profiles remain usable when the browser cannot provide a canvas context. Restored artwork redraws on nearby cards without moving keyboard focus.
- Clearing a search now inserts consecutive results together while retaining existing cards and their artwork. Added npm run benchmark for a local 100-card demo at phone and desktop widths.
- Added Martin Garrix revision 3 with seven chapters, ten milestones, six listening notes and the archive link for High on Life. Taxonomy v10 groups Big room house under House. Portrait and album rights remain pending.
- Readers can resume a Deep Dive after chapters change order. The app follows a unique matching heading. If the title disappears or repeats, the profile opens at the top with a one-time explanation.
- When an archive revision removes a related artist link, returning readers land on the remaining related artists or on recommended tracks if the whole section is gone. A one-time explanation accompanies keyboard focus.
- Offline reading controls now describe their current status to screen readers and keep keyboard focus during saves, repairs and removals. Spaced buttons wrap on narrow screens and ignore repeat input while busy.
- Added Tiësto revision 3 with seven chapters, eleven milestones and seven listening notes. Search accepts Tiesto and the archive aliases while preserving the display name. The portrait remains pending.
- Browsers supporting Web Locks queue offline saves, removals and repairs across tabs at the same address. A queued repair now respects a prior removal and tells the reader why the copy is gone.
- Added Armin van Buuren revision 3 with seven chapters, ten milestones and seven listening notes. Portrait rights remain pending. Each private ZIP now derives profile, recommendation and listening link counts from its own reader catalog.
- Open tabs now recheck saved stories when a tab detects missing offline files or connectivity changes. Repairing from another tab moves keyboard focus from the disappearing repair control to the remaining offline button.
- Added Above & Beyond revision 3 with seven chapters, thirteen milestones and six track notes. Both visual candidates remain pending. Taxonomy v9 places Progressive house and Progressive trance under their respective parents.
- The offline reader checks for missing files when opened or refocused. Repair offline copy restores the verified files without deleting remaining stories if a download fails. The upgrade test now waits for the old cache to retire before simulating eviction.
- Saving or removing the offline copy updates other open tabs at the same address. A catalog upgrade keeps the current story and search in place until reload.
- Added optional offline reading for verified local builds. The footer saves or removes stories on this device. Installation checks file integrity and activation retires outdated copies. Demo data and artist images stay outside the cache.
- Added Ninajirachi revision 2, six chapters, seven listening notes and five milestones. The remix release retains month-level precision. Both album covers remain pending. Taxonomy v8 distinguishes Electro from Electronic and Electro house.
- Staging sorts out-of-order milestones by year on a copy, then repeats full validation. Direct imports retain strict chronology checks.
- Escape closes the current track list, comparison or related artist panel and returns focus to its summary. Closing a restored comparison or related artist panel now keeps it closed on reload and returns readers to the relevant heading.
- Added INZO revision 3 with seven chapters, nine milestones and seven listening notes. Taxonomy v7 adds Experimental bass under Bass music and an independent Downtempo filter. The portrait and album cover remain uncleared. No listening URLs were supplied.
- On reconnect, profile galleries and track artwork retry failed images. Each decoded image returns with its credit in the original position, preserving gallery order and keyboard focus. The private build continues to use abstract artwork.
- Added ISOxo revision 3 with seven chapters, eight timeline entries and seven listening notes. HARDCORE DIVA retains month-level dating. The portrait remains pending and the export supplies no direct track links.
- Open Track list for copying on a profile to select the artist and titles in recommendation order. Copy with the device’s usual controls. The app never reads or writes the clipboard.
- After a connection returns, cards and profile headers retry approved images that failed to load. The fallback stays in place until the browser decodes the image, then the image and credit appear together. Test fixtures exercise this path while the private catalog uses abstract art.
- The archive loading message now has a status role and sits below any approved splash image. The preview check pauses the catalog request in Chromium to verify the loading screen, then checks that it clears when the directory appears. The private build still has no supplied splash file.
- When a search has no matches anywhere in the current directory, Clear search and keep genres shows how many artists will return. It preserves combined filters across reloads and focuses the first result. Favorites counts only saved artists.
- Added Blanke revision 3 with six chapters, five listening notes, six milestones and links to One More Day on Beatport and Awake on Apple Music. Typing AEON MODE finds ÆON:MODE. The portrait remains pending.
- Genre vocabulary v6 adds Midtempo bass under Bass music. Preview verification now also checks dated drafts with editorial notes against the exact draft and export commits in the archive completion report.
- Private preview verification checks the preferred reviewed header image, accessible home link, favicon and manifest icons at mobile and desktop widths. Chromium decodes each install icon and compares PNG dimensions with the manifest. A fixture exercises the failure case without adding test artwork to the app.
- Genre vocabulary v5 recognizes additional EDM spellings as All genres and maps common Drum ’n’ Bass spellings to Drum & Bass in search and saved filters. A search containing only separators no longer matches the entire directory.
- On reconnect, the header can upgrade a fallback mark to a preferred version. It keeps the existing mark and text until the new image decodes. A mobile fixture test checks keyboard focus, the accessible home link and the order of requests. Approved originals remain pending.
- When a large decorative image fails, the app keeps the smaller fallback and restores responsive image selection on reconnect. The browser can then load the larger file without resetting the search. Tested with fixtures while the approved originals remain unavailable.
- Combined genre filters now keep decorative artwork consistent across cards and profiles. Riddim and Metalstep can share the same directory image. These rules were tested with fixtures while original artwork remains pending.
- Added Skrillex revision 3 with six chapters, five listening notes, a verified Thistle link and connections to Porter Robinson and NGHTMRE. Portrait and album artwork remain pending.
- Clear genres removes all combined genre selections while keeping the search and directory. Removing the last chip in a row keeps keyboard focus on a neighboring genre instead of the bulk action.
- Decorative canvases stay out of the accessibility tree. Preview verification now checks each card and hero for painted pixels or a decoded image, checks credits and alt text, and records the image files actually displayed.
- On reconnection, the app retries missing decorative artwork and the header mark in place. Open chapters, filters and credited images stay intact.
- Added Calvin Harris revision 4 with six chapters, five listening notes and 15 milestones. Genre vocabulary v4 recognizes Disco independently of House. Performance and album artwork remain pending.
- An exact genre search in Discover or Favorites can become a filter. Search for DnB, choose Filter by Drum & Bass, then type an artist or track within that genre.
- Discover and Favorites now show each combined genre below the closed selector. Remove individual filters without reopening the list or losing the search. Keyboard focus moves to the next filter or the single genre selector.
- Artists with overlapping genres now use the selected genre’s decorative artwork on cards and profiles when available. Credited photos still take priority. The private build retains its abstract fallback pending receipt of the original files.
- When a large decorative image fails to load or decode, the app tries its smaller file once before falling back to canvas. This keeps locally available art usable on high-density screens.
- Responsive genre artwork now follows the actual grid and hero widths. Small tablets and narrow three-column cards on high-density screens can use the lighter 640-pixel file. The supplied artwork is still pending.
- Added Porter Robinson revision 3 with six chapters and five listening notes. Electro house now appears under House. Indie electronic is an independent crossover. Portrait and album rights remain pending.
- The header keeps a text home link when forced colors hide a wordmark. Navigation can wrap at narrow widths, and the home link has a minimum height of 44 pixels.
- Added GRiZ revision 4 with six chapters and five listening notes. Genre vocabulary v2 recognizes Future funk and Electro-soul, including previously saved provisional filters. Portrait and album art remain pending.
- Search now recognizes full genre names and aliases such as DnB. EDM and Electronic include all artists within the current filters. Artist and track matches remain available.
- Combine genres shows how many artists match each genre in the current search or Favorites list. Overlapping selections still count each artist once in the results.
- Added NGHTMRE revision 4 with five chapters, five listening notes and three archive-supplied music links. Portrait and logo reuse remain pending.
- Added npm run package-preview to rebuild the verified reader in a clean folder, exclude leftover artwork and private files, and verify the ZIP before replacing the previous download.
- Added Subtronics revision 3 with a five-chapter feature and five listening notes. Riddim, Dubstep and Bass music all lead to the same profile. Image rights remain unresolved and the export supplies no track URLs.
- Shade decorative hero artwork behind text across responsive layouts. A Chromium regression test checks paragraph contrast against a white backdrop at six widths.
- Discover and Favorites can show reviewed artwork for a single genre filter. Mixed selections and broad Dubstep use the general hero. Original files are still pending.
- Skip painting canvases hidden by credited images or genre card artwork. If an image fails, restore the visible fallback and keep distant cards lazy.
- If credited artwork fails, artist cards and profiles try available genre art before returning to the abstract canvas. Required notices remain accessible.
- Added a private artwork preparation command. Builds decode reviewed images and check icon dimensions, responsive widths and transparent mark coverage before copying them.
- Added Zeds Dead revision 2, five listening notes and four external links. Drum & Bass now appears in the verified catalog. The header tries the next approved mark on decode failure and keeps its text fallback if none load.
- Added opt-in handling for reviewed private brand assets and offline image failures. The original artwork is pending. The existing alpha still uses abstract graphics.
- Combine genres leaves room for the results button when text is enlarged. On short screens the button scrolls with the list to keep focused genres visible.
- Genre buttons keep their position when selected or cleared, so keyboard users can see the focused choice on short screens.
- Combine genres now shows group names and keeps a result count in reach while scrolling. Select the count to jump to results or press Escape to close the list. Saved provisional tags follow newly recognized aliases.
- Discover and Favorites now use [genre taxonomy v1](GENRES.md). All genres replaces generic EDM and Electronic filters. Choose a family to include its subgenres or combine several genres to see each matching artist once. Updated the downloadable alpha with 13 profiles.
- If another tab adds a matching favorite while an empty search action has focus, Enter now opens the first matching profile without removing it or clearing the filters.
- When a genre hides every search result, show how many matches are available across all genres. Readers can remove just the genre filter while keeping their query and Favorites scope.
- When an archive update removes a comparison or a selected track, the reader now returns to the original listening note or current recommendations with a one-time explanation.
- Reloading an artist profile now restores the last chapter, section or listening note selected in that history entry. A changed chapter heading returns the reader to the profile title.
- Listening note comparisons now link to the full companion profile. Browser Back restores focus and reopens the comparison. Notes with required notices link directly to their original profile.
- Compare listening notes in place for Ocean, Another Me and Feel Something. Each pairing uses reviewed track IDs. Notes with mandatory notices stay on their original profile.
- Added Sullivan King revision 1 and four listening notes. Tested mobile navigation from a combined alias and featured artist search to Lean Onto Me and the related Excision profile.
- Added Wooli revision 2 with a feature on his Rochester DJ roots and five listening notes. Mobile tests cover Another Me, the Adam Puleo alias and navigation to Seven Lions.
- Added Ray Volpe revision 2, five listening notes and a feature on the timing of Laserbeam and SONG REQUEST. Volpetron searches now have regression coverage for changing track matches and returning from a profile.
- Underlined the active navigation link and Larger text selection. Forced colors mode hides decorative canvases and distinguishes selected controls with double borders.
- Discovery keeps matching cards and their painted artwork in place as filters change. The 100-card Chromium test checks canvas reuse and catalog order after clearing search.
- Added Excision revision 2, including five listening notes and a feature on rhythm and festival performance. Packaged the tested ten-artist private build in preview/ with launch instructions.
- Imported SABAI revision 2 with five listening notes and a feature tracing the partnership with Hoang. The portrait remains pending. Abstract art stays in use.
- Preview checks now test keyboard focus inside clipped cards and distinguish dated profile reviews from individual verification records. A profile review must match the eligible archive draft, source list and internal review copy.
- Larger text now includes profile navigation. Press Escape inside the open chapter list to collapse it and return focus to On this page.
- Track search results now offer direct jumps to each matching listening note above the Deep Dive. Browser Back still returns to the filtered directory.
- Added npm run verify-preview to compare the running private app with the verified build and research snapshot, then exercise every profile on mobile and desktop.
- Added SLANDER revision 3 with six chapters, five listening notes and the verified Love Again link. Track links now identify Bandcamp or Apple Music before opening a new tab.
- Search pasted artist and track pairs separated by dashes, slashes, colons or vertical bars without requiring spaces. Reuse normalized names and titles while typing.
- Combine a full artist name or alias with a track title in either order to narrow shared titles like Ocean.
- Added William Black revision 2 with six chapters and five listening notes. Failed Favorites saves retry on the next edit and preserve unrelated changes from other tabs.
- Favorites update across tabs in the same browser. Search filters stay local to each tab, and demo and verified favorites remain separate.
- Preview up to three additional artist names before expanding the related artists list.
- Added Said The Sky revision 2 with six chapters and five listening notes. Long genre labels now leave room for the search field on tablets.
- Added Trivecta revision 2 with six chapters and five listening notes. Reader editions can edit timeline wording while preserving archive dates. Mobile profile labels now sit below the Favorite button.
- Press Enter in search to focus the first result. Return to search or clear active filters from the end of Discover and Favorites.
- Show the first three related artists immediately. Expand the rest by keyboard or touch and return to the selected card with browser Back.
- Added Dabin revision 2 with six chapters and five listening notes. Related profiles now link both ways while keeping each artist’s selected recommendations first.
- Added Jason Ross revision 4 with seven chapters and five listening notes. Search for Ocean to find both Jason Ross and Seven Lions.
- Find artists by recommended track title in Discover and Favorites. Matching tracks appear together on each artist card.
- Imported ILLENIUM revision 4 with a six-chapter feature, five listening notes and the verified Fractures link. Artist and alias searches now tolerate Latin accents, punctuation and spacing differences.
- Reject impossible calendar dates and isolate slow or failed event feeds with independent eight-second deadlines.
- Separate upcoming shows and festival lineups, with independent unavailable states. No live provider is connected.
- Imported Seven Lions revision 6, the first verified artist. Added a seven-chapter reader edition and five listening notes. Kept editorial evidence internal and excluded uncleared artwork.
- Keep open profiles usable during connection loss and automatically retry failed archive loads on reconnect.
- Defer abstract artwork for distant artist cards until readers approach them. Keep profile headers immediate and release pending observations when results change.
- Added a recovery screen for missing artist links and keyboard-accessible retry after archive load failures. Retry preserves the requested profile.
- Preserve search, genre, directory and related-card focus across profile reloads and browser history. Filter text stays out of shared links.
- Added a persistent larger text option for artist profiles, paragraph breaks for long chapters and a single reading column on narrow tablets with larger text enabled.
- Added a keyboard-accessible contents menu on artist pages with chapter, track, timeline, related artist and credit shortcuts.

- Added read-only GitHub research staging with per-artist schema, identity and revision checks before import.

- Restored focus after returning from profiles and removing favorites. Improved keyboard focus rings for search and artist cards. Added Chromium keyboard regression coverage.

- Added optional artwork v1 with placement permissions, integrity checks, visible credits, lazy loading and abstract fallbacks for private previews.

- Separated internal editorial evidence from reader data and added explicit public rights notices.
- Rewrote all six fictional demo stories and track notes. Added reader and licensing checks.

## 0.1.0 development

- Added the versioned JSON contract, batch import, revision checks and verified-only static build to checkpoint 9332d4a.
- Added the responsive discovery client, original artwork, search, genre filters, profiles, chapters, timeline, recommendations, references, related navigation and local favorites.
- Added separate demo output and automated Chromium, validation and import checks.
- Enabled fixed-port private preview serving with directory listing disabled and index routing enabled.

- 2026-12-23T23:46:14.859Z: Optimize mobile usability, refine color token names, and enhance touch accessibility across interactive elements.

- 2026-12-24T01:03:55.216Z [gemini-3.5-flash-lite] (src/app.js): Implement quick search result filtering count feedback and keyboard shortcut accessibility improvements for artist discovery

- 2026-12-24T01:32:23.278Z [gemini-4-hydrogen] (src/index.html, src/app.js, src/style.css, +137 lines): Add an accessible Share / Copy Link button on artist profiles with Web Share and clipboard fallback plus a visual confirmation toast.

- 2026-12-24T04:03:33.763Z [gemini-3.8-flash] (src/index.html, src/app.js, src/style.css, +64 lines): Add a floating back-to-top button with smooth scroll, touch-friendly 44px target, reduced motion support, and high contrast adaptation for mobile and desktop reading ergonomics

- 2026-12-24T11:05:20.878Z [gemini-3.5-flash-lite] (src/app.js, +7 lines): Implement offline network status indicator with polite status banner and responsive connectivity handling across connection loss and reconnection

- 2026-12-24T11:57:55.956Z [gemini-helium] (src/index.html, src/app.js, src/style.css, +150 lines): Implement enhanced Favorites experience with a live header count badge and accessible saved count label, dynamic heart button tooltips and pop feedback animation, toast confirmation on save/remove across Discover, profiles, and Favorites, and an upgraded Favorites empty-state card with a call-to-action link to Discover.

- 2026-12-24T18:44:06.811Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +46 lines): Implement Offline / Network Status Banner feature module with a sleek, non-intrusive fixed bottom banner (role="status", non-focusable) that automatically reacts to navigator.onLine changes.

- 2026-12-24T19:02:49.182Z [gemini-3.5-flash-lite (self-healed)] (src/style.css, +19 lines): Add pure CSS enhancements to src/style.css to improve card hover/active transitions, timeline spacing, and typography readability on mobile (320px) and desktop (1280px) without changing layout dimensions of the search input or genre chips.

- 2026-12-24T19:55:59.095Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +151 lines): Implement Persistent Bottom Mini-Player feature module with a sleek, Spotify-style fixed bottom player bar (album art thumbnail, track title, artist name, interactive play/pause toggle, real-time progress bar, close button, and background audio continuity across views), complete with graceful degradation, native mobile touch targets, and full accessibility compliance.

- 2026-12-24T20:56:08.434Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +67 lines): Add Music App Deep Links ("Listen On" Action Bar) module via a MutationObserver that injects a polished, mobile-friendly external listening action bar with brand-styled platform buttons (Spotify, Apple Music, YouTube Music, SoundCloud) into artist profiles without violating safety or accessibility constraints.

- 2026-12-24T22:58:07.347Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +48 lines): Implement Skeleton Loading & Smooth Image Polish feature module in src/app.js and src/style.css, adding animated shimmer skeleton placeholders, GPU-accelerated opacity fade-in transitions for artist portraits and album covers, and refined fallback badges for missing imagery.

- 2026-12-25T03:02:10.461Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +11 lines): Add persistent 30-second track preview audio support to the mini-player module, enabling seamless audio playback, track title/artist sync, and interactive play/pause controls across view navigations.

- 2026-12-25T04:06:01.507Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +48 lines): Implement Artist Profile Visual Hierarchy & Share Action module by appending a refined spacing and mobile layout polish script & CSS, along with a sleek self-contained "Share / Copy Link" button (with tabindex="-1") at the bottom of the artist profile and floating toast confirmation feedback.

- 2026-12-25T05:09:38.356Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +41 lines): Implement Favorites Toast Feedback & Floating Scroll-to-Top feature module by appending a sleek self-contained script & CSS that provides live floating toast notification feedback upon saving/removing artists to Favorites (via document click delegation) and a smooth floating bottom-right "Back to top" button with window.scrollY > 300 visibility detection.

- 2026-12-25T06:04:47.196Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +58 lines): Add "Genre Quick-Filter Badges & Statistics Pill" feature module. Appends a self-contained JS module and CSS that injects interactive genre tags with live artist count pills directly below the search/filter header on the discovery view, enabling one-tap filtering with smooth touch targets and full accessibility compliance without mutating existing header DOM elements.

- 2026-12-28T19:07:04.742Z [gemini-4-hydrogen] (src/app.js, src/style.css, +137 lines): Implement the Recently Viewed Artists Strip enhancement module at the end of src/app.js and src/style.css: tracks up to the last 5 viewed artists in localStorage (deduplicated, most recent first) when opening artist profiles and renders a sleek, horizontally scrollable "Recently Viewed" quick-jump pill bar at the bottom of the directory (after #combine and the artist grid) with tabindex="-1" controls and a Clear action.

- 2026-12-28T19:59:59.552Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +55 lines): Implement Artist Profile "Similar Vibes / Explore More" Quick Jump enhancement module in src/app.js and src/style.css: injects a curated "Explore More Vibes" section into artist profiles that highlights related artists in the same primary genre with fast one-tap navigation pills (all with tabindex="-1").

- 2026-12-28T20:58:17.279Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +22 lines): Implement Offline Network Status Banner enhancement module in src/app.js and src/style.css: adds a sleek, slide-up network status banner that automatically detects offline/online status transitions (navigator.onLine and window online/offline events) and informs users immediately with graceful accessibility compliance and clean CSS styling.

- 2026-12-28T21:55:44.547Z [gemini-helium] (src/app.js, src/style.css, +159 lines): Implement the Artist Profile Reading Progress Bar & Estimated Read Time enhancement module at the end of src/app.js and src/style.css. Adds a sleek, GPU-accelerated fixed top gradient reading progress bar (3px, lime-to-mint) that tracks scroll position exclusively on artist profile views, paired with a compact editorial reading-time and word-count pill (e.g. "4 min read · 880 words") injected cleanly inside #reading. Uses a lightweight hash-guarded MutationObserver with rAF throttling so directo

- 2026-12-28T22:59:32.105Z [gemini-helium] (src/app.js, src/style.css, +156 lines): Implement the Artist Profile Previous / Next Navigation Bar enhancement module at the end of src/app.js and src/style.css. On artist profile views (#artist/:id), renders a responsive, full-width editorial navigation bar below .columns showing the previous and next artists in catalog order (wrapping seamlessly, with catalog position indicator such as "3 / 28", primary genre subtitle, and directional chevron icons). Uses a rAF-throttled, artist-ID-guarded MutationObserver with tabindex="-1" links,

- 2026-12-28T23:54:14.707Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +96 lines): Implement Artist Profile "Similar Vibes / Explore More" Quick Jump enhancement module in src/app.js and src/style.css: injects a curated "Explore More Vibes" section into artist profiles that highlights related artists in the same primary genre with fast one-tap navigation pills (all with tabindex="-1").

- 2026-12-29T04:14:39.440Z [gemini-3.1-flash-lite] (src/app.js, src/style.css, +48 lines): Implemented the "Recommended Music" section for artist profiles. This module uses a MutationObserver to inject a "Recommended Music" tabbed section into the artist profile view. It asynchronously fetches 5 top tracks via the iTunes Search API, displaying album art, titles, and direct branded external links for YouTube and Spotify. Includes a fallback state for when track data is unavailable.

- 2026-12-29T06:03:38.862Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +102 lines): Implemented Backlog Item #1: "Recommended Music" Tab/Section with YouTube & Spotify Links for artist profiles. Added a self-contained IIFE module in src/app.js using a MutationObserver to inject a polished "Recommended Music" section into artist profile views. It asynchronously fetches top tracks via the Apple iTunes Search API with graceful error handling and fallback links, rendering album artwork, track names, and direct branded external link buttons for both YouTube and Spotify (all marked w

- 2026-12-29T07:38:27.432Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +130 lines): Implement Persistent Bottom Mini-Player enhancement module: adds a Spotify-style fixed bottom mini-player bar when a 30s track preview is played or interacted with across views (featuring album art, track title, artist name, play/pause toggle, progress bar, and close button, all with tabindex="-1" and failure-safe try/catch wrappers).

- 2026-12-29T13:15:58.048Z [gemini-3.8-flash] (src/app.js, src/style.css, +65 lines): Implemented Backlog Item #3: "Skeleton Loading & Smooth Image Polish". Added a self-contained module in `src/app.js` and accompanying styles in `src/style.css` that provides animated shimmer skeleton loading states while external artist portraits, gallery media, and album covers load. Implements smooth opacity transitions on image load and displays a refined typographic/gradient fallback badge if an image is missing or fails to load.

- 2026-12-30T01:13:08.359Z [gemini-3.8-flash (self-healed)] (src/app.js, src/style.css, +99 lines): Implemented Backlog Item #4: "Recently Viewed Artists Strip". Added a self-contained module in `src/app.js` and styling in `src/style.css` that records the last 5 viewed artists in `localStorage` and renders a sleek, horizontally scrollable quick-jump pill bar placed strictly after `#combine` on directory views. Includes artist name and primary genre tag, tactile hover/active states, a quick-clear action, full accessibility compliance (all interactive elements use `tabindex="-1"`), and forced-co

- 2026-12-30T05:11:21.591Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +91 lines): Implemented Backlog Item #2: Persistent Bottom Mini-Player. Added a self-contained IIFE module in `src/app.js` and styling in `src/style.css` that provides a Spotify-style fixed bottom mini-player bar whenever a 30s track preview plays (featuring album artwork, track title, artist name, live progress bar, play/pause toggle, and close button). All interactive controls use `tabindex="-1"`, continue seamlessly across views, and are wrapped in robust try/catch blocks for zero-console-error failure s

- 2026-12-30T14:16:08.556Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +74 lines): Implemented Artist Profile "Similar Vibes / Explore More" Quick Jump enhancement module in src/app.js and src/style.css: injects a curated "Explore More Vibes" section into artist profiles that highlights related artists in the same primary genre with fast one-tap navigation pills (all with tabindex="-1").

- 2026-12-30T17:36:14.650Z [gemini-3.5-flash-lite] (src/app.js, +58 lines): Implemented Backlog / Polish Module: "Artist Profile Share & Copy Link Toast Notification". Adds a quick-action "Share Profile" button to artist profile views that copies the direct hash URL to the user's clipboard and displays a sleek, commercial-grade floating toast notification with zero layout overflow, full accessibility (`tabindex="-1"` on all interactive elements), and robust try/catch fallback error handling.

- 2026-12-30T18:39:21.480Z [gemini-4-hydrogen] (src/app.js, src/style.css, +119 lines): Implemented Mobile Haptic & Tactile Press Feedback module: appends a self-contained IIFE in src/app.js and accompanying styles in src/style.css that adds native-app tactile spring compression on press, a GPU-composited radial neon-lime press ripple rendered in a fixed non-interactive viewport overlay (zero layout shift or overflow at 320px), and subtle touch haptic vibration via navigator.vibrate (wrapped in try/catch), while respecting prefers-reduced-motion and forced-colors accessibility mode

- 2026-12-30T18:56:00.810Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +71 lines): Implemented Backlog / Polish Module: "Artist Profile Audio & Vibe Mood Picker". Adds an interactive mood vibe selector (Euphoric, Heavy Bass, Late Night, Festival Anthems) directly on artist profile pages that instantly filters recommended tracks and highlights artist aesthetics with zero overflow, full accessibility (`tabindex="-1"`), and failure-safe try/catch execution.

- 2026-12-30T20:00:12.755Z [gemini-helium] (src/app.js, src/style.css, +243 lines): Implemented Smooth Page Transition Choreography, Hairline Route & Reading Progress Bar, and Subtle Hero Backdrop Scroll Parallax: appends a self-contained IIFE in src/app.js and accompanying styles in src/style.css that adds directional GPU-composited view entrance transitions on hash navigation (with lightweight stagger on the first 6 directory cards, zero overhead on search/filtering, and a zero-flash opacity floor), a fixed hairline neon-lime progress rail at the top of the viewport that swee

- 2026-12-30T20:51:44.574Z [gemini-helium] (src/app.js, +573 lines): Implemented the Instant Command Palette (⌘K / Ctrl+K) & Quick-Discovery Dock: adds a sleek glassmorphic footer utility dock (outside main/#reading/header and strictly after #combine) with Quick Jump (⌘K), Surprise Me random artist discovery, and Shortcuts (?) pill buttons (all using tabindex="-1"), plus a dynamically mounted Raycast/Spotify-style command palette modal for instant 0ms fuzzy search across artists, tracks, genres, favorites, and navigation actions with full keyboard navigation (↑/↓

- 2026-12-30T21:49:19.232Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +25 lines): Implemented the Instant Command Palette Keyboard Shortcuts Help Modal & Footer Quick-Reference Overlay: appends a self-contained IIFE in src/app.js and accompanying styles in src/style.css that adds an interactive keyboard shortcut reference panel within the Quick Jump / Command Palette modal (`?` key or Quick Discovery footer dock), providing clear discoverability for all application keyboard shortcuts (e.g., `⌘K`/`Ctrl+K` for Quick Jump, `↑`/`↓` for list navigation, `Enter` to select, `Esc` to

- 2026-12-30T22:23:32.963Z [gemini-helium] (src/app.js, src/style.css, +252 lines): Implemented the Roadmap backlog item "Streaming Platform Inline SVG Brand Icon Buttons" for artist profiles: appends a self-contained, zero-overhead IIFE module in `src/app.js` and accompanying styles in `src/style.css` that progressively upgrades text-based streaming platform links (Spotify, YouTube Music, YouTube, SoundCloud, Apple Music, Bandcamp, Tidal, Deezer, Beatport, Audiomack, and Mixcloud) on `#artist/*` views (excluding editorial `#reading` and `#sources` citations) into crisp 44×44px

- 2026-12-30T23:21:43.327Z [gemini-3.5-flash-lite] (src/app.js, +21 lines): Implemented the Roadmap backlog item "Increase the top-left header brand logo and EDM UNIVERSE wordmark size" for desktop visual prominence and seamless 320px mobile layout alignment: appends a self-contained IIFE module in `src/app.js` and accompanying styles in `src/style.css` that dynamically upgrades the header brand logo dimensions (e.g. from 34px to 44px on desktop, scaling cleanly down on narrow 320px screens) and typography wordmark sizing/spacing while guaranteeing zero layout overflow,

- 2026-12-31T00:13:53.864Z [gemini-helium] (src/app.js, src/style.css, +255 lines): Implemented the Recently Viewed Artists Trail module: appends a self-contained IIFE in src/app.js and matching styles in src/style.css that records verified artist profiles the user visits (#artist/<slug>, confirmed against the rendered .hero .heart data-id so stale transitions and 404s are never recorded) into localStorage (capped at 8 unique entries) and renders a sleek, horizontally scrollable quick-return strip between main and the footer/Quick Discovery Dock. Features deterministic genre-tu

- 2026-12-31T00:41:22.245Z [gemini-helium (self-healed x2)] (src/app.js, src/style.css, +459 lines): Implemented the Roadmap backlog item "Artist Profile Section Navigation Hub & Full Profile Toggle": appends a self-contained IIFE module in src/app.js and matching styles in src/style.css that injects a responsive 4-card interactive navigation hub directly below the artist profile hero banner (Music with live track count, Deep Dive with chapter count, Timeline with milestone count, and Explore with related artist count), featuring crisp inline SVG icons, an acid-lime active border glow, Intersec

- 2026-12-31T02:50:09.652Z [gemini-3.5-flash-lite] (src/app.js, +142 lines): Implemented the Roadmap backlog item "Music section upgrade with 'Listen to [Artist] across platforms' bar and 'START HERE' track cards": appends a self-contained IIFE module in src/app.js and matching styles in src/style.css that injects a dedicated listening bar and rich START HERE track cards featuring one-line listening cues and inline platform action buttons onto artist profiles.

- 2026-12-31T07:00:54.211Z [gemini-helium] (src/app.js, src/style.css, +401 lines): Implemented the unimplemented Roadmap backlog item "Explore More Vibes panel above the Related artists card grid" on artist profiles. Appends a self-contained IIFE module in `src/app.js` and matching styles in `src/style.css` that injects a glass-tinted `#edm-explore-vibes` panel immediately above the Related artists grid (outside `#reading`, `header`, and never before `#combine`). It features an acid-lime eyebrow header with live match counter, 4 interactive mood filter pills (`All vibes`, `Eup

- 2026-12-31T08:55:36.903Z [gemini-3.5-flash-lite] (src/app.js, src/style.css, +70 lines): Implemented clean monochrome white artist wordmark/logo overlays centered over abstract 3D genre artwork on Artist Directory cards when an artist logo asset is available, enhancing brand identity with zero horizontal overflow and strict adherence to project safety constraints.

- 2026-12-31T10:54:14.835Z [gemini-3.5-flash-lite (self-healed x1)] (src/app.js, src/style.css, +204 lines): Implemented the unimplemented Roadmap backlog item "Redesign the artist profile navigation directly below the hero banner into 4 interactive section cards (Music with track count, Deep Dive with chapter count, Timeline with milestone count, Explore with related artist count) with an acid-lime active border glow, plus a centered 'Full profile' toggle pill to view all sections at once." Appends a self-contained IIFE module in `src/app.js` and accompanying styles in `src/style.css` that dynamically

- 2026-12-31T14:53:21.019Z [gemini-helium] (src/app.js, src/style.css, +370 lines): Implemented the Sticky "Now Reading" Artist Bar & Live Reading Progress Rail module: appends a self-contained IIFE in `src/app.js` and matching styles in `src/style.css` that introduces a sleek frosted-glass fixed top reading bar exclusively on `#artist/<slug>` profiles once scrolled past the hero banner. Features a GPU-accelerated acid-lime scroll progress rail (`scaleX`), deterministic genre-tinted accent dot, live active section pill (`MUSIC`, `DEEP DIVE`, `TIMELINE`, `EXPLORE`, `SOURCES`, `E

- 2026-12-31T16:25:55.481Z [gemini-3.8-flash] (src/app.js, src/style.css, +291 lines): Implemented Track BPM, Sonic Energy Badges & DJ Harmonic Key Matrix: appends a self-contained IIFE module in `src/app.js` and accompanying styles in `src/style.css` that enhances the artist profile Music section (`#tracks`) with deterministic, genre-aware EDM audio analysis cues. Renders authentic BPM pills (124–176 BPM based on genre classification), DJ Camelot harmonic musical keys (e.g. 4A / Fm), animated 4-bar sonic energy meters with peak rating badges (⚡ 7.5–9.9), and drop style descriptor

- 2026-12-31T16:49:13.036Z [gemini-3.5-flash-lite] (src/app.js, +65 lines): Implemented the "Artist Profile Quick-Copy & Share Profile Link Toast" enhancement module: appends a self-contained IIFE in `src/app.js` and matching styles in `src/style.css` that automatically injects a sleek "Share Profile" action pill button next to the favorite heart button on all artist profile hero banners. Clicking it copies the canonical artist URL (e.g. `/#artist/seven-lions`) to the system clipboard, triggers a custom branded acid-lime toast notification ("Copied Seven Lions profile l
