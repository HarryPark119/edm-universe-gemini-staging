import { genreIndex } from "./genres.js";
import { renderEvents } from "./events.js";
const $ = (s) => document.querySelector(s);
const main = $("main");
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let artists,
  key,
  saved = new Set(),
  query = "",
  taxonomy,
  selected = [],
  prior = "#discover",
  directoryCard = "";
const brand = new Set(document.body.dataset.brand?.split(" "));
let loadingMark = false;
async function loadBrandMark() {
  if (loadingMark) return;
  const current = $(".brand img");
  loadingMark = true;
  try {
    for (const mark of ["horizontal", "transparent", "mono"]) {
      // Keep the decoded fallback until a higher priority mark is ready.
      if (current.classList.contains(mark)) return;
      if (!brand.has(mark)) continue;
      const image = new Image();
      image.alt = mark === "horizontal" ? "EDM Universe" : "";
      image.className = mark;
      image.src = "brand/" + mark + ".webp";
      try {
        await image.decode();
      } catch {
        continue;
      }
      current.replaceWith(image);
      return;
    }
  } finally {
    loadingMark = false;
  }
}
void loadBrandMark();
function backdrop(artist, slot) {
  const approved = media(artist, slot);
  return approved || decorativeArt(artist, slot);
}
function decorativeArt(artist, slot) {
  return backdropImage(artistArt(artist), slot);
}
function artistArt(artist) {
  // Other branches in an OR filter should not change this artist's art.
  const role = sharedArt(selected.filter((id) => artist.genreIds.has(id)));
  if (role) return role;
  return (
    ["melodic-dubstep", "future-bass", "heavy-dubstep"].find(
      (key) =>
        brand.has(key) &&
        artist.genreIds.has(key === "heavy-dubstep" ? "dubstep" : key) &&
        !(key === "heavy-dubstep" && artist.genreIds.has("melodic-dubstep")),
    ) ?? ""
  );
}
function sharedArt(ids) {
  const roles = new Set(
    ids.map((id) =>
      ["riddim", "metalstep"].includes(id) ? "heavy-dubstep" : id,
    ),
  );
  if (roles.size !== 1) return "";
  const [role] = roles;
  return ["melodic-dubstep", "future-bass", "heavy-dubstep"].includes(role) &&
    brand.has(role)
    ? role
    : "";
}
function directoryArt() {
  return sharedArt(selected) || "hero";
}
function backdropImage(role, slot) {
  if (!brand.has(role)) return "";
  const card = slot === "card";
  // Match body padding and the grid gaps in style.css.
  const heroWidth = "min(90vw, 1220px - 10vw)";
  const sizes = card
    ? `(max-width:600px) 90vw, (max-width:850px) calc(45vw - 10px), calc((${heroWidth} - 40px) / 3)`
    : heroWidth;
  return `<img class="backdrop" alt="" decoding="async" loading="${card ? "lazy" : "eager"}" src="brand/${role}-640.webp" srcset="brand/${role}-640.webp 640w, brand/${role}-1440.webp 1440w" sizes="${sizes}">`;
}
function favoriteTitle(artist, pressed) {
  return pressed
    ? `Remove ${artist.name} from Favorites`
    : `Save ${artist.name} to Favorites`;
}
function syncHeartButton(button, artist, pressed) {
  button.setAttribute("aria-pressed", pressed);
  if (artist) button.title = favoriteTitle(artist, pressed);
}
let lastBadgeCount = null;
function updateFavoritesBadge(animate = false) {
  const badge = $("#favorites-count");
  const navLink = $('nav a[href="#favorites"]');
  if (!badge || !navLink || !artists) return;
  let count = 0;
  for (const artist of artists) {
    if (saved.has(artist.artist_id)) count++;
  }
  badge.hidden = count === 0;
  badge.textContent = count > 99 ? "99+" : String(count);
  navLink.setAttribute(
    "aria-label",
    count > 0
      ? `Favorites, ${count} saved ${count === 1 ? "artist" : "artists"}`
      : "Favorites",
  );
  if (animate && lastBadgeCount !== null && count !== lastBadgeCount) {
    badge.classList.remove("nav-badge-pop");
    void badge.offsetWidth;
    badge.classList.add("nav-badge-pop");
  }
  lastBadgeCount = count;
}
const heart = (a) => {
  const pressed = saved.has(a.artist_id);
  return `<button class="heart" data-id="${a.artist_id}" aria-label="Favorite ${esc(a.name)}" title="${esc(favoriteTitle(a, pressed))}" aria-pressed="${pressed}"><svg viewBox="0 0 24 24" width="20" aria-hidden="true"><path d="M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12Z" stroke="currentColor" stroke-width="1.8"/></svg></button>`;
};
function media(a, slot, track) {
  const matches = (a.assets ?? []).filter(
    (x) => x.placements.includes(slot) && (!track || track === x.track_id),
  );
  return (slot === "gallery" ? matches : matches.slice(0, 1))
    .map(
      (x) =>
        `<figure class="media ${slot}-media"><img src="${esc(x.src)}" alt="${esc(x.alt)}" loading="${slot === "hero" ? "eager" : "lazy"}" decoding="async"><figcaption>${esc(x.credit)}</figcaption></figure>`,
    )
    .join("");
}
main.addEventListener(
  "error",
  (event) => {
    const figure = event.target.closest(".media");
    if (figure) {
      if (figure.matches(".track-media, .gallery-media")) {
        // Preserve the original position and credit without leaving a broken
        // image or a detached caption in the reading order.
        const anchor = document.createElement("template");
        anchor.dataset.retryMedia = "inline";
        figure.replaceWith(anchor);
        anchor.content.append(figure);
        return;
      }
      // Only the card and hero have a canvas under the credited image.
      const canvas = figure.previousElementSibling;
      if (canvas?.matches("canvas[data-art]")) {
        const artist = artists[Number(canvas.dataset.art)];
        const slot = figure.classList.contains("card-media") ? "card" : "hero";
        if (artist) {
          canvas.dataset.retryMedia = slot;
          figure.insertAdjacentHTML("afterend", decorativeArt(artist, slot));
        }
      }
      figure.remove();
      if (canvas?.matches("canvas[data-art]")) scheduleArt(canvas);
    }
    // A cached small image can still work when the larger source fails.
    // Removing srcset switches to src once and prevents a retry loop.
    const image = event.target;
    if (
      image.matches(".backdrop[srcset]") &&
      image.currentSrc &&
      image.currentSrc !== image.src
    ) {
      image.dataset.retrySources = image.srcset;
      image.removeAttribute("srcset");
      return;
    }
    if (event.target.matches(".backdrop, .splash")) {
      const canvas = event.target.previousElementSibling;
      event.target.remove();
      if (canvas?.matches("canvas[data-art]")) scheduleArt(canvas);
    }
  },
  true,
);
const card = (a, titles = []) =>
  `<article data-role="${artistArt(a)}"><a href="#artist/${a.artist_id}"><canvas aria-hidden="true" width="720" height="380" data-art="${artists.indexOf(a)}"></canvas>${backdrop(a, "card")}<h3>${esc(a.name)} <span aria-hidden="true"><svg width="18" viewBox="0 0 18 18"><path d="M3 15 15 3M3 3h12v12" stroke="currentColor" stroke-width="2" fill="none"/></svg></span></h3><small>${esc([...a.genres, a.origin].join(" · "))}</small>${titles.length ? `<small class="track-match">Tracks · ${esc(titles.join(" · "))}</small>` : ""}</a>${heart(a)}</article>`;

// Paint nearby cards ahead of scrolling. Drop stale targets after a filter or route change.
const artMargin = 400;
const nearby = new Set();
let artFrame = 0;
function paintNearest() {
  artFrame = 0;
  // Recheck positions after fast scrolling. Prefer the center of the
  // viewport to the prefetch margin, regardless of observer entry order.
  const candidates = [];
  for (const canvas of nearby) {
    if (!canvas.isConnected) {
      nearby.delete(canvas);
      continue;
    }
    const { top, bottom } = canvas.getBoundingClientRect();
    // A scroll can overtake the last observer notification. Drop the
    // stale job and request a fresh observation even if the reader scrolls
    // back before the browser reports the exit.
    if (bottom < -artMargin || top > innerHeight + artMargin) {
      nearby.delete(canvas);
      pendingArt.unobserve(canvas);
      pendingArt.observe(canvas);
      continue;
    }
    candidates.push({ canvas, distance: Math.abs(top + bottom - innerHeight) });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  for (const { canvas } of candidates.slice(0, 2)) {
    nearby.delete(canvas);
    pendingArt.unobserve(canvas);
    paint(canvas);
  }
  if (nearby.size) artFrame = requestAnimationFrame(paintNearest);
}
function resetArtQueue() {
  pendingArt?.disconnect();
  nearby.clear();
  cancelAnimationFrame(artFrame);
  artFrame = 0;
}
const pendingArt =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            if (isIntersecting && target.isConnected) nearby.add(target);
            else nearby.delete(target);
          }
          if (nearby.size && !artFrame) artFrame = requestAnimationFrame(paintNearest);
        },
        { rootMargin: `${artMargin}px 0px` },
      );
function draw() {
  resetArtQueue();
  for (const c of main.querySelectorAll("canvas:not([data-painted])")) {
    scheduleArt(c);
  }
}
// Card backdrops cover the canvas. Hero backdrops blend with it.
function scheduleArt(c) {
  if (c.dataset.painted || !c.isConnected) return;
  const card = c.closest("article");
  const overlay = c.nextElementSibling;
  if (overlay?.matches(".media") || (card && overlay?.matches(".backdrop")))
    return;
  if (pendingArt && card) pendingArt.observe(c);
  else paint(c);
}
// Canvas contexts can be reclaimed under memory pressure. Keep the CSS
// background and article usable until the browser restores the surface.
main.addEventListener("contextlost", ({ target }) => {
  if (target.matches("canvas[data-art]")) delete target.dataset.painted;
}, true);
main.addEventListener("contextrestored", ({ target }) => {
  if (target.matches("canvas[data-art]")) scheduleArt(target);
}, true);

function fallbackHue(artist, i) {
  if (!artist?.genreIds) return [265, 16, 182, 320, 90, 219][i % 6] ?? 262;
  const g = artist.genreIds;
  if (g.has("trance") || g.has("progressive-trance") || g.has("uplifting-trance"))
    return 194 + ((i * 7) % 18);
  if (g.has("drum-and-bass")) return 158 + ((i * 9) % 18);
  if (g.has("future-funk") || g.has("electro-soul") || g.has("glitch-hop"))
    return 16 + ((i * 11) % 18);
  if (g.has("trap") || g.has("hybrid-trap") || g.has("midtempo-bass"))
    return 332 + ((i * 7) % 16);
  if (g.has("house") || g.has("progressive-house") || g.has("electro-house") || g.has("big-room") || g.has("dance-pop"))
    return 34 + ((i * 9) % 18);
  if (g.has("indie-electronic") || g.has("downtempo") || g.has("electropop") || g.has("hyperpop"))
    return 292 + ((i * 7) % 20);
  if (g.has("dubstep") || g.has("riddim") || g.has("metalstep"))
    return 6 + ((i * 7) % 14);
  if (g.has("melodic-dubstep") || g.has("melodic-bass") || g.has("future-bass") || g.has("folk-bass"))
    return 264 + ((i * 7) % 18);
  return [265, 16, 182, 320, 90, 219][i % 6] ?? 262;
}
// Each ring is a rotated ellipse with a shifting center and radius.
function paint(c) {
  if (c.dataset.painted) return;
  const ctx = c.getContext("2d");
  if (!ctx || ctx.isContextLost?.()) return;
  const i = Number(c.dataset.art),
    hero = i < 0;
  const artist = hero ? null : artists?.[i];
  const hue = fallbackHue(artist, i);
  const bg = ctx.createRadialGradient(
    c.width * (hero ? 0.65 : 0.5 + ((i % 3) - 1) * 0.12),
    c.height * 0.45,
    12,
    c.width * 0.5,
    c.height * 0.5,
    c.width * 0.68,
  );
  bg.addColorStop(0, `hsla(${hue}, 62%, 22%, 0.48)`);
  bg.addColorStop(0.58, `hsla(${(hue + 38) % 360}, 48%, 13%, 0.24)`);
  bg.addColorStop(1, "rgba(11, 12, 16, 0)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(c.width / 720, c.height / 380);
  ctx.globalCompositeOperation = "lighter";
  for (let j = 0; j < 150; j++) {
    const t = j / 149,
      p = t * Math.PI * 2;
    ctx.beginPath();
    ctx.strokeStyle = `hsla(${(hue + 52 * t) % 360},92%,66%,${0.2 + 0.34 * t})`;
    if (hero)
      ctx.ellipse(
        660 * t - 330,
        85 * Math.sin(p + 0.3),
        65 + 50 * t,
        130 - 55 * Math.sin(p),
        t * 3,
        0,
        2 * Math.PI,
      );
    else
      ctx.ellipse(
        105 * Math.cos(p),
        65 * Math.sin(p * (1 + (i % 3))),
        115 + 50 * Math.sin(p * 2),
        44 + 26 * Math.cos(p * 3),
        (p * (1 + (i % 4))) / 2 + i,
        0,
        2 * Math.PI,
      );
    ctx.stroke();
  }
  if (!hero) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    const fade = ctx.createLinearGradient(0, c.height * 0.72, 0, c.height);
    fade.addColorStop(0, "rgba(20, 21, 28, 0)");
    fade.addColorStop(1, "rgba(20, 21, 28, 0.82)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, c.height * 0.72, c.width, c.height * 0.28);
  }
  if (!ctx.isContextLost?.()) c.dataset.painted = "true";
}
// Fold accents on Latin letters without stripping marks from other scripts.
function searchKey(value) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll("æ", "ae")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .replace(/[\p{P}\s|]+/gu, "");
}
// Keep the literal for punctuation-only queries. Cache folded strings for
// the lifetime of each loaded profile instead of folding every title per key.
const searchIndex = new WeakMap();
function indexedArtist(artist) {
  if (!searchIndex.has(artist)) {
    const field = (text) => ({ text, key: searchKey(text) });
    searchIndex.set(artist, {
      names: [artist.name, ...artist.aliases].map(field),
      tracks: artist.tracks.map((track) => ({
        ...field(track.title),
        id: track.track_id,
      })),
    });
  }
  return searchIndex.get(artist);
}
// Match a complete artist name or alias at either end of a track query.
// Only split at separators, so a short alias cannot consume part of a title.
function trackTerms(names, term, boundaries) {
  const terms = new Set();
  for (const { key } of names) {
    if (!key || key.length >= term.length) continue;
    if (boundaries.has(key.length) && term.startsWith(key))
      terms.add(term.slice(key.length));
    if (boundaries.has(term.length - key.length) && term.endsWith(key))
      terms.add(term.slice(0, -key.length));
  }
  return [...terms];
}
function directoryMatcher(query, genre = taxonomy.searchGenre(query)) {
  const literal = query.trim().toLowerCase();
  const term = searchKey(literal);
  const boundaries = new Set();
  let offset = 0;
  for (const word of literal.normalize("NFKD").split(/[\s\p{Pd}:,\/|·]+/u)) {
    offset += searchKey(word).length;
    if (offset && offset < term.length) boundaries.add(offset);
  }
  const matches = ({ key, text }) =>
    term ? key.includes(term) : text.toLowerCase().includes(literal);
  return (artist) => {
    const { names, tracks } = indexedArtist(artist);
    if (!literal || names.some(matches)) return { tracks: [] };
    const parts = boundaries.size ? trackTerms(names, term, boundaries) : [];
    const hits = tracks.filter(
      (track) =>
        matches(track) || parts.some((part) => track.key.includes(part)),
    );
    if (hits.length) return { tracks: hits };
    if (genre && (!genre.id || artist.genreIds.has(genre.id)))
      return { tracks: [] };
    return null;
  };
}
function inDirectory(artist) {
  return prior !== "#favorites" || saved.has(artist.artist_id);
}
function emptyDirectory(count, genreCount) {
  if (!artists.length) return "No verified profiles are available yet.";
  if (!query && !selected.length)
    return '<strong>No saved artists yet</strong><span class="empty-copy">Tap the heart icon on any artist card or profile to build your personal list in this browser.</span><a class="empty-cta" href="#discover">Browse Discover</a>';
  const reset = '<button type="button" id="reset">Clear filters</button>';
  if (selected.length && query.trim()) {
    if (count) {
      const label = count === 1 ? "1 match" : count + " matches";
      return `No matches in ${esc(selectionName())}.<button type="button" id="all-genres">Show ${label} across all genres</button>${reset}`;
    }
    if (genreCount) {
      const label = genreCount === 1 ? "1 artist" : genreCount + " artists";
      return `No matches in ${esc(selectionName())}. ${reset}<button type="button" id="clear-search">Clear search and keep genres · ${label}</button>`;
    }
  }
  return "No matches. " + reset;
}
let resultTimer;
function announceResults() {
  clearTimeout(resultTimer);
  const status = $("#result-status");
  // Keep visual filtering immediate and announce only settled changes.
  resultTimer = setTimeout(() => {
    if (!status.isConnected) return;
    const scope = prior === "#favorites" ? "Favorites" : "Discover";
    const first = $(".grid article h3");
    const recovery = $("#all-genres, #clear-search");
    let message = scope + ". " + $("#count").textContent + ".";
    if (first && (query.trim() || selected.length))
      message += " First result is " + first.textContent.trim() + ".";
    if (recovery) message += " " + recovery.textContent + ".";
    if (status.textContent !== message) status.textContent = message;
  }, 300);
}
function results() {
  const genre = taxonomy.searchGenre(query);
  const match = directoryMatcher(query, genre);
  const hint = $("#genre-match");
  hint.hidden = !genre;
  const filter = $("#use-genre");
  filter.hidden = !genre?.id || selected.length > 0;
  if (!filter.hidden) {
    filter.value = genre.id;
    filter.textContent = "Filter by " + genre.name;
  }
  hint.querySelector("span").textContent = genre
    ? "Also searching genres · " + genre.name
    : "";
  const grid = $(".grid");
  // Keep surviving cards in catalog order so filtering preserves painted artwork.
  const existing = new Map(
    [...grid.querySelectorAll(".heart")].map((button) => [
      button.dataset.id,
      button,
    ]),
  );
  const list = [];
  const counts = new Map();
  let matches = 0,
    genreCount = 0;
  for (const artist of artists) {
    if (!inDirectory(artist)) continue;
    const inGenre =
      !selected.length || selected.some((id) => artist.genreIds.has(id));
    if (inGenre) genreCount++;
    const hit = match(artist);
    if (!hit) continue;
    // Count the search scope before applying the union of selected genres.
    matches++;
    for (const id of artist.genreIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    if (!inGenre) continue;
    const titles = hit.tracks.map((track) => track.text);
    const button = existing.get(artist.artist_id);
    if (!button) {
      list.push(card(artist, titles));
      continue;
    }
    existing.delete(artist.artist_id);
    const pressed = saved.has(artist.artist_id);
    if (button.getAttribute("aria-pressed") !== String(pressed))
      syncHeartButton(button, artist, pressed);
    const node = button.closest("article");
    const role = artistArt(artist);
    if (node.dataset.role !== role) {
      node.dataset.role = role;
      // Keep the card, keyboard focus and any credited photo in place.
      if (!node.querySelector(".media")) {
        node.querySelector(".backdrop")?.remove();
        node
          .querySelector("canvas")
          .insertAdjacentHTML("afterend", backdropImage(role, "card"));
      }
    }
    let label = node.querySelector(".track-match");
    if (!titles.length) label?.remove();
    else {
      if (!label) {
        label = document.createElement("small");
        label.className = "track-match";
        node.querySelector("a").append(label);
      }
      label.textContent = "Tracks · " + titles.join(" · ");
    }
    list.push(node);
  }
  for (const button of main.querySelectorAll("[data-genre]")) {
    const count = counts.get(button.dataset.genre) ?? 0;
    const badge = button.querySelector(".genre-count");
    if (badge.textContent === String(count)) continue;
    badge.textContent = count;
    button.setAttribute(
      "aria-description",
      count + (count === 1 ? " artist" : " artists"),
    );
  }
  for (const button of existing.values()) button.closest("article").remove();
  grid.querySelector(".empty")?.remove();
  // Surviving nodes are already ordered. Parse each gap in a single pass
  // without detaching a focused link or replacing its painted canvas.
  let pending = "";
  for (const item of list) {
    if (typeof item === "string") pending += item;
    else if (pending) {
      item.insertAdjacentHTML("beforebegin", pending);
      pending = "";
    }
  }
  if (pending) grid.insertAdjacentHTML("beforeend", pending);
  $("#count").textContent =
    list.length + " artist" + (list.length === 1 ? "" : "s");
  const meta = $(".hero-meta");
  if (meta && prior === "#favorites") {
    const savedCount = artists.filter((artist) =>
      saved.has(artist.artist_id),
    ).length;
    meta.textContent =
      savedCount +
      " saved " +
      (savedCount === 1 ? "artist" : "artists") +
      " in this browser";
  }
  const jump = $("#genre-results");
  if (jump)
    jump.textContent = list.length
      ? "View " + $("#count").textContent + (query ? " matching query" : "")
      : "View search options";
  $("#directory-actions").innerHTML = list.length
    ? `<button type="button" id="back-search">↑ Back to search</button>${query || selected.length ? '<button type="button" id="reset">Clear filters</button>' : ""}`
    : "";
  if (!list.length)
    grid.innerHTML = `<div class="empty">${emptyDirectory(matches, genreCount)}</div>`;
  announceResults();
  draw();
}
function selectionName() {
  return selected.map((id) => taxonomy.available.get(id).name).join(" or ");
}
function syncGenres() {
  const hero = $(".hero");
  const role = directoryArt();
  if (hero.dataset.role !== role) {
    hero.dataset.role = role;
    hero.querySelector(".backdrop")?.remove();
    hero
      .querySelector("canvas")
      .insertAdjacentHTML("afterend", backdropImage(role, "hero"));
  }
  const active = $("#active-genres");
  active.replaceChildren();
  active.hidden = selected.length <= 1;
  active.style.display = selected.length <= 1 ? "none" : "";
  if (selected.length > 1) {
    selected.forEach((id, index) => {
      const name = taxonomy.available.get(id).name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = name + " ×";
      remove.setAttribute("aria-label", "Remove " + name);
      remove.onclick = () => {
        applyGenre(selected.filter((value) => value !== id));
        // Stay on a neighboring genre, never the bulk action.
        (
          active.children[Math.min(index, selected.length - 1)] || $("select")
        ).focus();
      };
      active.append(remove);
    });
    const clear = document.createElement("button");
    clear.type = "button";
    clear.id = "clear-genres";
    clear.textContent = "Clear genres";
    clear.onclick = () => {
      applyGenre([]);
      $("select").focus();
    };
    active.append(clear);
  }
  const select = $("select");
  select.querySelector("[disabled]")?.remove();
  if (selected.length > 1) {
    const option = new Option(selectionName(), "combined", false, true);
    option.disabled = true;
    select.add(option, 1);
  } else select.value = selected[0] ?? "";
  for (const button of document.querySelectorAll("[data-genre]"))
    button.setAttribute(
      "aria-pressed",
      selected.includes(button.dataset.genre),
    );
}
function discover() {
  const favorites = prior === "#favorites";
  const totalTracks = artists.reduce((sum, artist) => sum + artist.tracks.length, 0);
  const savedCount = artists.filter((artist) =>
    saved.has(artist.artist_id),
  ).length;
  const heroMeta = favorites
    ? `${savedCount} saved ${savedCount === 1 ? "artist" : "artists"} in this browser`
    : `${artists.length} verified ${artists.length === 1 ? "artist" : "artists"} · ${totalTracks} recommended tracks · ${taxonomy.available.size} genres`;

  main.innerHTML = `<section class="hero"><canvas aria-hidden="true" width="1440" height="760" data-art="-1"></canvas><div><b>${favorites ? "YOUR LIBRARY" : "ARTIST EXPLORER"}</b><h1>${favorites ? "Favorites" : "Discover"}<em>.</em></h1><p>${favorites ? "Artists saved in this browser." : "Explore the artists behind electronic music."}</p><small class="hero-meta">${esc(heroMeta)}</small></div></section>
 <section class="tools"><label><svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" aria-label="Search artists, aliases, tracks or genres" placeholder="Artist, track or genre" value="${esc(query)}"><kbd class="search-key" aria-hidden="true">/</kbd></label>
 <select aria-label="Genre"><option value="">All genres</option>${[...taxonomy.groups].map(([group, items]) => `<optgroup label="${esc(group)}">${items.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</optgroup>`).join("")}</select></section>
 ${taxonomy.available.size > 1 ? `<details id="combine"><summary>Combine genres</summary><p>Show artists matching any selected genre. Counts show matches per genre. Artists can appear in more than one.</p><div class="genre-actions"><button type="button" id="genre-results"></button></div>${[...taxonomy.groups].map(([group, items]) => `<div role="group" aria-label="${esc(group)}"><strong>${esc(group)}</strong>${items.map((g) => `<button type="button" data-genre="${esc(g.id)}">${esc(g.name)} <span class="genre-count" aria-hidden="true"></span></button>`).join("")}</div>`).join("")}</details>` : ""}
 <div id="active-genres" role="group" aria-label="Selected genres"></div>
 <p id="genre-match" hidden><span></span> <button id="use-genre" type="button" hidden></button></p>
 <div class="row"><h2>${favorites ? "Saved artists" : "Artist directory"}</h2><small id="count"></small></div><div id="result-status" role="status" aria-atomic="true"></div><section class="grid"></section><div id="directory-actions"></div>`;
  function focusResults(event) {
    const target = $(".grid article a, .empty button, .empty a");
    if (!target) return;
    event.preventDefault();
    if ($("#combine")) $("#combine").open = false;
    target.focus();
  }
  if ($("#genre-results")) $("#genre-results").onclick = focusResults;
  const search = $("input");
  let composing = false;
  function commitSearch() {
    // Some keyboards emit a final input after compositionend. Apply the
    // committed value once, and ignore events from a previous directory.
    if (!search.isConnected || search.value === query) return;
    query = search.value;
    rememberProfilePath();
    results();
  }
  search.addEventListener("compositionstart", () => {
    composing = true;
  });
  search.addEventListener("compositionend", () => {
    composing = false;
    commitSearch();
  });
  search.onkeydown = (event) => {
    // Some browsers report the IME confirmation key as Enter with code 229.
    if (event.key === "Enter" && !composing && !event.isComposing && event.keyCode !== 229)
      focusResults(event);
  };
  search.oninput = (event) => {
    if (!composing && !event.isComposing) commitSearch();
  };
  syncGenres();
  for (const button of document.querySelectorAll("[data-genre]"))
    button.onclick = () => {
      const id = button.dataset.genre;
      applyGenre(
        selected.includes(id)
          ? selected.filter((x) => x !== id)
          : [...selected, id],
      );
    };
  $("#use-genre").onclick = (event) => {
    query = $("input").value = "";
    applyGenre(event.currentTarget.value);
    $("input").focus();
  };
  $("select").onchange = (event) => applyGenre(event.target.value);
  results();
}
function applyGenre(value) {
  selected = taxonomy.restore(value);
  syncGenres();
  rememberProfilePath();
  results();
}
function trackPlatform(url) {
  const host = new URL(url).hostname.toLowerCase();
  if (host === "open.spotify.com" || host === "spotify.com" || host === "play.spotify.com")
    return "Spotify";
  if (host === "www.beatport.com" || host === "beatport.com") return "Beatport";
  if (host === "music.apple.com") return "Apple Music";
  if (host === "music.youtube.com") return "YouTube Music";
  if (
    host === "www.youtube.com" ||
    host === "youtube.com" ||
    host === "youtu.be"
  )
    return "YouTube";
  if (
    host === "soundcloud.com" ||
    host === "www.soundcloud.com" ||
    host === "m.soundcloud.com"
  )
    return "SoundCloud";
  if (host === "bandcamp.com" || host.endsWith(".bandcamp.com"))
    return "Bandcamp";
  return host;
}
const link = (title, url, platform = "") =>
  `<a class="external" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(title)}<small>${platform ? esc(platform) + " · " : ""}Opens in a new tab ↗</small></a>`;
function contents(a, hasRelated) {
  const sections = [
    ["tracks", "Recommended tracks"],
    ["timeline", "Career timeline"],
    ...(hasRelated ? [["related", "Related artists"]] : []),
    ...(a.required_notices?.length
      ? [["credits", "Credits and licensing"]]
      : []),
  ];
  const jump = ([id, title]) =>
    `<button type="button" data-jump="${id}" aria-controls="${id}">${esc(title)}</button>`;
  return `<details class="contents" id="profile-navigation"><summary id="contents">On this page</summary>
 <div class="destinations">${sections.map(jump).join("")}</div>
 <ol aria-label="Deep Dive chapters">${a.deep_dive.map((s, i) => `<li>${jump(["chapter-" + i, s.heading])}</li>`).join("")}</ol></details>`;
}
const readingKey = "edm.largeText";
try {
  main.classList.toggle(
    "large-text",
    localStorage.getItem(readingKey) === "true",
  );
} catch {
  // Storage can be disabled in a private browser.
}
function chapter({ heading, body }, index) {
  const paragraphs = body.trim().split(/\r?\n(?:[ \t]*\r?\n)+/);
  return `<h3 id="chapter-${index}" tabindex="-1">${esc(heading)}</h3>${paragraphs.map((text) => `<p>${esc(text)}</p>`).join("")}`;
}
function relatedCards(related) {
  if (!related.length) return "";
  const grid = (items) =>
    `<section class="grid">${items.map((artist) => card(artist)).join("")}</section>`;
  const extra = related.slice(3);
  const preview = extra
    .slice(0, 3)
    .map((artist) => artist.name)
    .join(" · ");
  const remaining = extra.length > 3 ? " …" : "";
  return `<h2 id="related" tabindex="-1">Related artists</h2>${grid(related.slice(0, 3))}
    ${extra.length ? `<details class="more-related"><summary>${extra.length} more ${extra.length === 1 ? "artist" : "artists"}<small>${esc(preview)}${remaining}</small></summary>${grid(extra)}</details>` : ""}`;
}
function matchedTracks(artist) {
  if (!query || directoryCard !== "#artist/" + artist.artist_id) return "";
  const hits = directoryMatcher(query)(artist)?.tracks;
  if (!hits?.length) return "";
  return `<section class="matched-tracks" aria-label="Matching tracks">
    <b>Jump to ${hits.length === 1 ? "matching track" : "matching tracks"}</b>
    ${hits.map(({ id, text }) => `<button type="button" data-jump="track-${esc(id)}" aria-controls="track-${esc(id)}">${esc(text)} ↓</button>`).join("")}
  </section>`;
}
// Pair reviewed recording credits explicitly. A shared title alone is ambiguous.
const sharedRecordings = [
  ["seven-lions-ocean", "jason-ross-ocean"],
  ["seven-lions-another-me", "wooli-another-me"],
  ["illenium-feel-something", "excision-feel-something"],
];
function companionNote(track, related) {
  const pair = sharedRecordings.find((ids) => ids.includes(track.track_id));
  if (!pair) return "";
  const otherId = pair.find((id) => id !== track.track_id);
  for (const artist of related) {
    const other = artist.tracks.find((t) => t.track_id === otherId);
    if (other?.title !== track.title) continue;
    const link = `<a class="companion-link" id="companion-${esc(track.track_id)}" href="#artist/${esc(artist.artist_id)}">Read the ${esc(artist.name)} profile →</a>`;
    // Keep mandatory notices together with the original text.
    if (artist.required_notices?.length || other.reason === track.reason)
      return link;
    return `<details class="companion-note"><summary>Compare with the ${esc(artist.name)} profile</summary><p>${esc(other.reason)}</p>${link}</details>`;
  }
  return "";
}
function listeningList(artist) {
  if (!artist.tracks.length) return "";
  const titles = artist.tracks.map(
    (track) => artist.name + " — " + track.title,
  );
  return `<details class="listening-list"><summary>Track list for copying</summary>
    <textarea readonly aria-label="Track list for ${esc(artist.name)}" rows="${Math.min(8, titles.length)}">${esc(titles.join("\n"))}</textarea>
    <button type="button">Select all tracks</button></details>`;
}
function readingStats(a) {
  const words = a.deep_dive.reduce(
    (sum, section) =>
      sum +
      (section.heading + " " + section.body)
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    0,
  );
  const minutes = Math.max(1, Math.round(words / 220));
  const parts = [
    `${minutes} min read`,
    `${a.deep_dive.length} ${a.deep_dive.length === 1 ? "chapter" : "chapters"}`,
  ];
  if (a.timeline.length)
    parts.push(
      `${a.timeline.length} ${a.timeline.length === 1 ? "milestone" : "milestones"}`,
    );
  if (a.tracks.length)
    parts.push(
      `${a.tracks.length} ${a.tracks.length === 1 ? "track" : "tracks"}`,
    );
  return parts.join(" · ");
}
function profile(a) {
  // Preserve editorial order, then include other profiles pointing back here.
  const byId = new Map(artists.map((artist) => [artist.artist_id, artist]));
  const ids = new Set(a.related);
  for (const artist of artists) {
    if (artist.related.includes(a.artist_id)) ids.add(artist.artist_id);
  }
  ids.delete(a.artist_id);
  const related = [...ids].map((id) => byId.get(id)).filter(Boolean);
  main.innerHTML = `<a class="back" href="${prior}">← ${prior === "#favorites" ? "Favorites" : "Discover"}</a>
 <section class="hero"><canvas aria-hidden="true" width="1440" height="760" data-art="${artists.indexOf(a)}"></canvas>${backdrop(a, "hero")}<div><b>${esc([a.genres.join(" / "), a.origin].filter(Boolean).join(" · "))}</b><h1>${esc(a.name)}</h1><p>${esc(a.summary)}</p></div>${heart(a)}</section>
 ${matchedTracks(a)}
 ${contents(a, related.length)}
 <div class="columns" id="reading"><section><div class="reading-tools"><h2>Deep Dive</h2>
 <div class="reading-actions"><button type="button" id="large-text" aria-controls="reading profile-navigation" aria-pressed="${main.classList.contains("large-text")}">Larger text</button>
 <button type="button" id="share-artist" data-artist-id="${esc(a.artist_id)}" aria-label="Share or copy link to ${esc(a.name)} profile"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span class="share-label">Share</span></button></div></div>
 <p class="reading-meta">${esc(readingStats(a))}</p>
 ${a.deep_dive.map(chapter).join("")}
 ${media(a, "gallery")}<h2 id="timeline" tabindex="-1">Career timeline</h2>${a.timeline.map((e) => `<p class="timeline-item"><b>${e.year}</b> <span class="timeline-text">${esc(e.event)}</span></p>`).join("")}</section>
 <section><h2 id="tracks" tabindex="-1">Recommended tracks</h2>${listeningList(a)}${a.tracks.map((t) => `${media(a, "track", t.track_id)}<h3 id="track-${esc(t.track_id)}" tabindex="-1">${t.url ? link(t.title, t.url, trackPlatform(t.url)) : esc(t.title)}</h3><p>${esc(t.reason)}</p>${companionNote(t, related)}`).join("")}
 ${a.required_notices?.length ? '<h2 id="credits" tabindex="-1">Credits and licensing</h2>' + a.required_notices.map((n) => `<p>${n.url ? link(n.text, n.url) : esc(n.text)}</p>`).join("") : ""}<h2>Live shows</h2><div id="shows" role="status"></div><h2>Festivals</h2><div id="festivals" role="status"></div></section></div>
 ${relatedCards(related)}
 <button type="button" class="return-contents" data-jump="contents" aria-controls="contents">↑ Back to contents</button>`;
  renderEvents(main, a.artist_id);
  draw();
}
// Keep return paths local to each history entry, outside shareable URLs.
function rememberProfilePath(returnTo = "", chapterTitle = "") {
  try {
    history.replaceState(
      {
        ...history.state,
        edmPath: {
          prior,
          query,
          genre: selected,
          directoryCard,
          returnTo,
          chapterTitle,
        },
      },
      "",
    );
  } catch {
    // Browsers may throttle state writes during rapid typing. Keep filtering in memory.
  }
}
function focusSection(target) {
  $(".contents").open = target.id === "contents";
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}
let toastTimer = 0;
let shareResetTimer = 0;
function hideToast() {
  clearTimeout(toastTimer);
  const toast = $("#share-toast");
  if (!toast) return;
  toast.hidden = true;
  toast.textContent = "";
}
function showToast(message, duration = 3200) {
  const toast = $("#share-toast");
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(hideToast, duration);
}
function artistShareUrl(artistId) {
  const url = new URL(location.href);
  url.hash = "#artist/" + artistId;
  return url.href;
}
async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to selection-based copy when Clipboard API is unavailable.
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    field.remove();
  }
  return copied;
}
async function shareArtistProfile(button, artist) {
  const url = artistShareUrl(artist.artist_id);
  const label = button.querySelector(".share-label");
  const markCopied = (toastText, badgeText) => {
    clearTimeout(shareResetTimer);
    button.dataset.copied = "true";
    if (label) label.textContent = badgeText;
    showToast(toastText);
    shareResetTimer = setTimeout(() => {
      if (!button.isConnected) return;
      delete button.dataset.copied;
      if (label) label.textContent = "Share";
    }, 2400);
  };
  if (navigator.share) {
    try {
      await navigator.share({
        title: `${artist.name} | EDM Universe`,
        text: artist.summary,
        url,
      });
      markCopied(`Shared ${artist.name} profile.`, "Shared");
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  const copied = await copyText(url);
  if (button.isConnected) button.focus({ preventScroll: true });
  if (copied) {
    markCopied(`Copied link to ${artist.name} profile.`, "Link copied");
  } else {
    showToast("Unable to copy automatically. Copy the URL from your address bar.");
  }
}
const scrollTopBtn = $("#scroll-top");
function updateScrollTop() {
  if (!scrollTopBtn) return;
  const show = window.scrollY > 400;
  if (scrollTopBtn.hidden === show) {
    scrollTopBtn.hidden = !show;
  }
}
let scrollTimer = 0;
window.addEventListener(
  "scroll",
  () => {
    if (scrollTimer) return;
    scrollTimer = requestAnimationFrame(() => {
      scrollTimer = 0;
      updateScrollTop();
    });
  },
  { passive: true },
);
if (scrollTopBtn) {
  scrollTopBtn.onclick = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    scrollTopBtn.blur();
  };
}
function route() {
  clearTimeout(resultTimer);
  clearTimeout(shareResetTimer);
  hideToast();
  resetArtQueue();
  const hash = location.hash || "#discover";
  const a = artists.find((x) => hash === "#artist/" + x.artist_id);
  const missing = !a && (hash === "#artist" || hash.startsWith("#artist/"));
  const path = history.state?.edmPath;
  if (path) {
    prior = path.prior;
    query = path.query;
    selected = taxonomy.restore(path.genre);
    directoryCard = path.directoryCard;
  }
  if (a) {
    if (!path) rememberProfilePath();
    profile(a);
  } else if (missing) {
    main.innerHTML = `<section class="recovery">
      <h1>Artist unavailable</h1>
      <p>This profile isn’t in the current archive. Check the link or browse available artists.</p>
      <a href="#discover">Browse Discover</a>
      <a href="#favorites">View Favorites</a>
    </section>`;
  } else {
    const next = hash === "#favorites" ? hash : "#discover";
    if (next !== prior) {
      query = "";
      selected = [];
      directoryCard = "";
      prior = next;
    }
    discover();
    if (!path) rememberProfilePath(directoryCard);
  }
  document.title = (a?.name || $("h1").textContent) + " | EDM Universe";
  for (const el of document.querySelectorAll("nav a"))
    el.setAttribute(
      "aria-current",
      !missing && el.hash === prior ? "page" : "false",
    );
  $("h1").tabIndex = -1;
  const returnTo = path?.returnTo || (!a && directoryCard);
  if (a && returnTo) {
    // Chapter numbers are local to a revision. Only a unique heading
    // identifies the same chapter after an insertion or reorder.
    if (returnTo.startsWith("chapter-")) {
      const matches = [...main.querySelectorAll('h3[id^="chapter-"]')].filter(
        (heading) => heading.textContent === path.chapterTitle,
      );
      if (matches.length === 1) {
        const [chapter] = matches;
        if (chapter.id !== returnTo)
          rememberProfilePath(chapter.id, chapter.textContent);
        focusSection(chapter);
        return;
      }
      const notice = document.createElement("p");
      notice.id = "chapter-update";
      notice.textContent =
        "We couldn’t identify your previous chapter. Open “On this page” to choose where to resume.";
      $("h1").after(notice);
      $("h1").setAttribute("aria-describedby", notice.id);
      rememberProfilePath();
    } else {
      const section = document.getElementById(returnTo);
      if (section?.matches("main h2, main h3")) {
        focusSection(section);
        return;
      }
    }
  }
  if (returnTo) {
    const link = [...main.querySelectorAll("article a, .companion-link")].find(
      (el) => (el.id || el.hash) === returnTo,
    );
    if (!a) directoryCard = "";
    if (link) {
      const group = link.closest(".more-related, .companion-note");
      if (group) group.open = true;
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: "nearest" });
      return;
    }
  }
  // A revision may remove one related card or the entire section.
  if (a && (returnTo === "related" || /^#artist\//.test(returnTo))) {
    const related = $("#related");
    const target = related || $("#tracks");
    const message = document.createElement("p");
    message.id = "related-update";
    message.textContent = related
      ? "The previous artist is no longer listed here. Explore the remaining related artists below."
      : "This profile no longer lists related artists. Explore the recommended tracks instead.";
    target.after(message);
    target.setAttribute("aria-describedby", message.id);
    rememberProfilePath(target.id);
    focusSection(target);
    return;
  }
  // A catalog revision may remove a recommendation or just its comparison.
  if (a && /^(track|companion)-/.test(returnTo)) {
    const original = returnTo.startsWith("companion-")
      ? document.getElementById(returnTo.replace(/^companion-/, "track-"))
      : null;
    const target = original || $("#tracks");
    const message = document.createElement("p");
    message.id = "recommendation-update";
    message.textContent = original
      ? "The comparison is no longer available. You can still read this listening note."
      : "Your previous selection is no longer available. Here are the current recommendations.";
    target.after(message);
    target.setAttribute("aria-describedby", message.id);
    rememberProfilePath(target.id);
    focusSection(target);
    return;
  }
  $("h1").focus({ preventScroll: true });
  scrollTo(0, 0);
  updateScrollTop();
}
// A closed disclosure must not reopen on reload just because Back restored a link.
main.addEventListener(
  "toggle",
  ({ target }) => {
    if (target.open || !target.matches(".more-related, .companion-note")) return;
    const saved = history.state?.edmPath?.returnTo;
    if (!saved) return;
    for (const link of target.querySelectorAll("article a, .companion-link")) {
      if ((link.id || link.hash) !== saved) continue;
      rememberProfilePath(link.id ? link.id.replace(/^companion-/, "track-") : "related");
      break;
    }
  },
  true,
);
main.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key === "Escape") {
    const menu = event.target.closest("details[open]");
    if (!menu) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector("summary").focus();
    return;
  }
  const genreBtn = event.target.closest("#combine [data-genre]");
  if (
    genreBtn &&
    ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(
      event.key,
    )
  ) {
    const buttons = [...main.querySelectorAll("#combine [data-genre]")];
    const index = buttons.indexOf(genreBtn);
    if (index < 0 || !buttons.length) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (index + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    buttons[next].focus();
  }
});
document.addEventListener("keydown", (event) => {
  if (
    event.key !== "/" ||
    event.defaultPrevented ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  const active = document.activeElement;
  if (
    active &&
    (active.matches("input, textarea, select") || active.isContentEditable)
  )
    return;
  const search = $(".tools input");
  if (!search) return;
  event.preventDefault();
  search.focus();
  search.select();
});

main.onclick = (e) => {
  if (e.target.id === "large-text") {
    const enabled = main.classList.toggle("large-text");
    e.target.setAttribute("aria-pressed", enabled);
    try {
      localStorage.setItem(readingKey, String(enabled));
    } catch {
      // The setting still applies throughout this visit.
    }
    return;
  }
  const shareBtn = e.target.closest("#share-artist");
  if (shareBtn) {
    const artist = artists.find((x) => x.artist_id === shareBtn.dataset.artistId);
    if (artist) void shareArtistProfile(shareBtn, artist);
    return;
  }
  const jump = e.target.closest("button[data-jump]");
  if (jump) {
    // Keep the profile hash intact so browser Back still returns to the directory.
    const target = document.getElementById(jump.dataset.jump);
    rememberProfilePath(
      target.id,
      target.id.startsWith("chapter-") ? target.textContent : "",
    );
    focusSection(target);
    return;
  }
  // Related profiles should return to the original directory selection.
  const link = e.target.closest("article a, .companion-link");
  if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    if ($(".tools")) directoryCard = link.hash;
    rememberProfilePath(link.id || link.hash);
  }
  if (e.target.matches(".listening-list button")) {
    const list = e.target.previousElementSibling;
    list.focus();
    list.select();
    return;
  }
  if (e.target.id === "back-search") {
    $("input").focus();
    $("input").select();
    return;
  }
  if (e.target.id === "clear-search") {
    query = $("input").value = "";
    rememberProfilePath();
    results();
    ($(".grid article a") || $("input")).focus();
    return;
  }
  if (e.target.id === "all-genres") {
    applyGenre([]);
    ($(".grid article a") || $("input")).focus();
    return;
  }
  if (e.target.id === "reset") {
    query = "";
    selected = [];
    rememberProfilePath();
    discover();
    $("input").focus();
  }
  const btn = e.target.closest("button[data-id]");
  if (!btn) return;
  const id = btn.dataset.id;
  const remove = btn.getAttribute("aria-pressed") === "true";
  // Another tab may have written changes before its storage event arrives.
  pendingFavorites.set(id, !remove);
  const loaded = readFavorites();
  if (!loaded) applyPendingFavorites();
  try {
    if (!loaded) throw Error("Cannot safely update unreadable favorites");
    localStorage.setItem(key, JSON.stringify([...saved]));
    pendingFavorites.clear();
    $("#save-status").textContent = "";
  } catch {
    $("#save-status").textContent =
      "Favorites changes are only in this tab. We’ll retry on your next edit.";
  }
  const pressed = saved.has(id);
  const artist = artists.find((x) => x.artist_id === id);
  syncHeartButton(btn, artist, pressed);
  btn.classList.remove("heart-pop");
  void btn.offsetWidth;
  btn.classList.add("heart-pop");
  updateFavoritesBadge(true);
  if (artist) {
    showToast(
      pressed
        ? `Saved ${artist.name} to Favorites.`
        : `Removed ${artist.name} from Favorites.`,
      2400,
    );
  }
  if (location.hash === "#favorites") refreshFavorites(btn);
};
let archiveReady = false;
// Replay only local edits over the latest stored list after a failed write.
const pendingFavorites = new Map();
function applyPendingFavorites() {
  for (const [id, keep] of pendingFavorites) {
    if (keep) saved.add(id);
    else saved.delete(id);
  }
}
function readFavorites() {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string"))
      return false;
    saved = new Set(ids);
    applyPendingFavorites();
    return true;
  } catch {
    return false;
  }
}
function refreshFavorites(active) {
  const card = active.closest("article");
  const id = card?.querySelector(".heart").dataset.id;
  const index = [...main.querySelectorAll("article")].indexOf(card);
  const wasEmpty = active.closest(".empty");
  const restore = active.closest(".grid, #directory-actions");
  results();
  if (!restore) return;
  // A sync can replace the focused empty-state button with results. Keep
  // the next Enter on a profile link, away from remove and reset actions.
  if (wasEmpty && $(".grid article a")) {
    $(".grid article a").focus();
    return;
  }
  const hearts = [...main.querySelectorAll(".heart")];
  const heart =
    hearts.find((button) => button.dataset.id === id) ??
    hearts[index] ??
    hearts.at(-1);
  const target =
    (active.id && document.getElementById(active.id)) ||
    (active.matches("article a")
      ? heart?.closest("article").querySelector("a")
      : heart) ||
    $(".empty button, .empty a") ||
    $("input");
  target.focus();
}
window.addEventListener("storage", (event) => {
  if (!archiveReady || (event.key !== null && event.key !== key)) return;
  if (event.storageArea !== localStorage || !readFavorites()) return;
  updateFavoritesBadge(true);
  if (location.hash === "#favorites") {
    refreshFavorites(document.activeElement);
    return;
  }
  for (const button of main.querySelectorAll(".heart")) {
    const artist = artists.find((x) => x.artist_id === button.dataset.id);
    syncHeartButton(button, artist, saved.has(button.dataset.id));
  }
});
function connectionStatus() {
  const status = $("#connection");
  if (navigator.onLine) {
    status.textContent = "";
    status.removeAttribute("role");
  } else {
    status.setAttribute("role", "status");
    status.textContent = archiveReady
      ? "Offline. You can keep reading and saving favorites in this tab. Images and external links may be unavailable."
      : "Offline. The archive will retry when you reconnect.";
  }
}
async function restoreMedia(anchor) {
  const slot = anchor.dataset.retryMedia;
  delete anchor.dataset.retryMedia;
  const inline = slot === "inline";
  const holder = document.createElement("div");
  if (inline) holder.append(document.importNode(anchor.content, true));
  else holder.innerHTML = media(artists[Number(anchor.dataset.art)], slot);
  const image = holder.querySelector("img");
  if (!image) return;
  // Retry only images that already failed. Restore the original loading
  // policy and insert the decoded image and its credit together.
  const loading = image.loading;
  image.loading = "eager";
  try {
    await image.decode();
  } catch {
    anchor.dataset.retryMedia = slot;
    return;
  }
  if (!anchor.isConnected) return;
  image.loading = loading;
  if (inline) {
    anchor.replaceWith(holder.firstElementChild);
    return;
  }
  const overlay = anchor.nextElementSibling;
  if (overlay?.matches(".backdrop")) overlay.remove();
  anchor.after(holder.firstElementChild);
}
function restoreDecorativeArt() {
  // Let the browser reconsider the larger file at the current viewport.
  // Retain the working small image while the responsive source loads.
  for (const image of main.querySelectorAll(".backdrop[data-retry-sources]")) {
    image.srcset = image.dataset.retrySources;
    delete image.dataset.retrySources;
  }
  // Keep painted canvases underneath and never displace credited media.
  for (const canvas of main.querySelectorAll("canvas[data-art]")) {
    if (canvas.nextElementSibling?.matches(".media, .backdrop")) continue;
    const artist = artists[Number(canvas.dataset.art)];
    const role = artist ? artistArt(artist) : directoryArt();
    if (!brand.has(role)) continue;
    const slot = canvas.closest("article") ? "card" : "hero";
    canvas.insertAdjacentHTML("afterend", backdropImage(role, slot));
  }
}
window.addEventListener("offline", connectionStatus);
window.addEventListener("online", () => {
  connectionStatus();
  // Leave an open story, scroll position and unsaved in-memory favorites intact.
  void loadBrandMark();
  if (!archiveReady) loadArchive();
  else {
    for (const anchor of main.querySelectorAll("[data-retry-media]"))
      void restoreMedia(anchor);
    if (brand.size) restoreDecorativeArt();
  }
});
async function loadArchive() {
  if (main.hasAttribute("aria-busy")) return;
  const retry = $(".recovery button");
  if (retry) {
    retry.disabled = true;
    retry.textContent = "Loading…";
  }
  main.setAttribute("aria-busy", "true");
  try {
    const response = await fetch("artists.json", { cache: "no-store" });
    if (!response.ok) throw Error("Archive HTTP " + response.status);
    const data = await response.json();
    if (
      data.schema_version !== 1 ||
      typeof data.demo !== "boolean" ||
      !Array.isArray(data.artists)
    )
      throw Error("Invalid archive format");
    taxonomy = genreIndex(data.artists);
    artists = taxonomy.records;
    $("aside").hidden = !data.demo;
    key = "edm.favorites." + (data.demo ? "demo" : "archive");
    readFavorites();
    updateFavoritesBadge(false);
    history.scrollRestoration = "manual";
    route();
    window.onhashchange = route;
    archiveReady = true;
    if (!data.demo) void offlineControls();
  } catch (error) {
    console.error(error);
    document.title = "Archive unavailable | EDM Universe";
    main.innerHTML = `<section class="recovery">
      <h1 tabindex="-1">Archive unavailable</h1>
      <p>We couldn’t load the artist archive. Check your connection and try again.</p>
      <button type="button">Try again</button>
    </section>`;
    $("h1").focus();
    $(".recovery button").onclick = loadArchive;
  } finally {
    main.removeAttribute("aria-busy");
    connectionStatus();
  }
}
connectionStatus();
await loadArchive();

async function offlineControls() {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
      !("serviceWorker" in navigator) || !("caches" in window)) return;
  const scope = new URL("./", location.href).href;
  const script = scope + "offline-worker.js";
  const button = document.createElement("button");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const footer = $("footer");
  const repair = document.createElement("button");
  repair.textContent = "Repair offline copy";
  repair.hidden = true;
  status.id = "offline-status";
  const controls = document.createElement("div");
  controls.className = "offline-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Offline reading");
  for (const control of [button, repair])
    control.setAttribute("aria-describedby", status.id);
  controls.append(button, repair, status);
  let busy = false;
  function askWorker(worker, action) {
    return new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      function finish(result) {
        clearTimeout(timer);
        port1.close();
        resolve(result);
      }
      const timer = setTimeout(() => finish(false), action === "check-reader" ? 4000 : 30000);
      port1.onmessage = (event) => finish(event.data === true);
      worker.postMessage(action, [port2]);
    });
  }
  let saved = false;
  function display(enabled, incomplete = false) {
    // A repair in another tab can retire the currently focused control.
    if (!incomplete && document.activeElement === repair) button.focus();
    repair.hidden = !incomplete;
    saved = enabled;
    button.textContent = saved ? "Remove offline copy" : "Save for offline reading";
    status.textContent = incomplete
      ? "Offline files are missing or unavailable. Start the local server to repair your copy."
      : saved
      ? "Stories are saved in this browser. Images and music links may need a connection."
      : "Save stories on this device for use at this address.";
  }
  // Re-read browser state rather than trusting a notification from another tab.
  let generation = 0;
  async function refresh(event) {
    if (busy) return;
    const ticket = ++generation;
    try {
      const existing = await navigator.serviceWorker.getRegistration(scope);
      if (ticket !== generation) return;
      if (existing && (existing.scope !== scope ||
          (existing.active && existing.active.scriptURL !== script))) return;
      if (existing?.active?.state === "activating") {
        existing.active.addEventListener("statechange", refresh, { once: true });
        return;
      }
      const enabled = existing?.active?.state === "activated";
      const incomplete = enabled && !(await askWorker(existing.active, "check-reader"));
      if (ticket !== generation) return;
      const lostFiles = incomplete && repair.hidden;
      if (!button.isConnected || saved !== enabled || repair.hidden === incomplete)
        display(enabled, incomplete);
      // Other tabs verify their own state. Never echo a received notification.
      if (lostFiles && event?.type !== "message") channel?.postMessage("check");
      if (!button.isConnected)
        footer.append(controls);
    } catch {
      // Storage access may be restricted. Reading still works without it.
    }
  }
  let channel;
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("edm-offline:" + scope);
    channel.onmessage = refresh;
  }
  navigator.serviceWorker.addEventListener("controllerchange", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  });
  window.addEventListener("focus", refresh);
  window.addEventListener("offline", refresh);
  window.addEventListener("online", refresh);
  await refresh();
  // Serialize changes across tabs and keep the original intent while waiting.
  // A queued removal must never become a save when the other tab finishes.
  async function changeCopy(action) {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    const worker = registration?.active;
    if (registration && (registration.scope !== scope || worker?.scriptURL !== script))
      throw Error("Unexpected offline worker");
    if (action === "remove") {
      if (registration) await registration.unregister();
      for (const name of await caches.keys())
        if (name.startsWith("edm-reader:" + scope + "|")) await caches.delete(name);
      display(false);
      status.textContent = "Offline copy removed. Your favorites are unchanged.";
    } else if (action === "repair") {
      if (!worker) {
        display(false);
        status.textContent = "The offline copy was removed in another tab.";
        return;
      }
      if (!(await askWorker(worker, "repair-reader")))
        throw Error("Offline files unavailable");
      display(true);
    } else {
      const next = await navigator.serviceWorker.register(script, { scope });
      const candidate = next.installing || next.waiting || next.active;
      await new Promise((resolve, reject) => {
        function check() {
          if (candidate.state === "activated") resolve();
          if (candidate.state === "redundant") reject();
        }
        candidate.addEventListener("statechange", check);
        check();
      });
      display(true);
    }
    channel?.postMessage("changed");
  }
  async function updateCopy(action) {
    // Keep keyboard focus while the worker runs. Guard repeated activations
    // because aria-disabled leaves native click events enabled.
    if (busy) return;
    busy = true;
    generation++;
    button.ariaDisabled = repair.ariaDisabled = "true";
    status.textContent = {
      repair: "Restoring offline files…",
      remove: "Removing offline copy…",
      save: "Saving stories…",
    }[action];
    try {
      if (navigator.locks)
        await navigator.locks.request("edm-offline:" + scope, () => changeCopy(action));
      else await changeCopy(action);
    } catch {
      status.textContent = {
        repair: "Could not repair the copy. Check the local server and try again.",
        remove: "Could not remove the copy. Try again.",
        save: "Could not save stories. Check the local server and browser storage, then try again.",
      }[action];
    } finally {
      busy = false;
      button.ariaDisabled = repair.ariaDisabled = "false";
      void refresh();
    }
  }
  repair.onclick = () => updateCopy("repair");
  button.onclick = () => updateCopy(saved ? "remove" : "save");
}

(() => {
  const bannerId = "offline-network-banner";
  let banner = document.getElementById(bannerId);
  if (!banner) {
    banner = document.createElement("div");
    banner.id = bannerId;
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.innerHTML = '<span class="network-banner-dot" aria-hidden="true"></span><span>You are currently offline. Browsing cached content and favorites.</span>';
    document.body.appendChild(banner);
  }
  function updateNetworkStatus() {
    if (!banner) return;
    if (navigator.onLine) {
      banner.classList.remove("visible");
    } else {
      banner.classList.add("visible");
    }
  }
  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);
  if (document.readyState === "complete" || document.readyState === "interactive") {
    updateNetworkStatus();
  } else {
    window.addEventListener("DOMContentLoaded", updateNetworkStatus);
  }
})();

(() => {
  let activeAudio = null;
  let currentTrackData = null;
  let progressInterval = null;

  function ensureMiniPlayer() {
    let player = document.getElementById("edm-mini-player");
    if (player) return player;
    player = document.createElement("div");
    player.id = "edm-mini-player";
    player.className = "edm-mini-player";
    player.hidden = true;
    player.innerHTML = `
      <div class="edm-mini-player-art" aria-hidden="true">
        <div class="edm-mini-player-art-fallback">♪</div>
      </div>
      <div class="edm-mini-player-info">
        <div class="edm-mini-player-title" tabindex="-1"></div>
        <div class="edm-mini-player-artist" tabindex="-1"></div>
      </div>
      <div class="edm-mini-player-controls">
        <button type="button" class="edm-mini-player-toggle" aria-label="Play/Pause" tabindex="-1">
          <svg class="icon-play" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
          <svg class="icon-pause" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" hidden><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        </button>
      </div>
      <div class="edm-mini-player-progress" aria-hidden="true">
        <div class="edm-mini-player-progress-bar"></div>
      </div>
      <button type="button" class="edm-mini-player-close" aria-label="Close player" tabindex="-1">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
    `;
    document.body.appendChild(player);

    const toggleBtn = player.querySelector(".edm-mini-player-toggle");
    const closeBtn = player.querySelector(".edm-mini-player-close");

    toggleBtn.addEventListener("click", () => {
      if (!activeAudio) return;
      if (activeAudio.paused) {
        activeAudio.play().catch(() => {});
      } else {
        activeAudio.pause();
      }
    });

    closeBtn.addEventListener("click", () => {
      stopMiniPlayer();
    });

    return player;
  }

  function stopMiniPlayer() {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    clearInterval(progressInterval);
    currentTrackData = null;
    const player = document.getElementById("edm-mini-player");
    if (player) {
      player.hidden = true;
    }
  }

  function updatePlayerUI() {
    const player = document.getElementById("edm-mini-player");
    if (!player || !activeAudio || !currentTrackData) return;
    const toggleIconPlay = player.querySelector(".icon-play");
    const toggleIconPause = player.querySelector(".icon-pause");
    const progressBar = player.querySelector(".edm-mini-player-progress-bar");

    const paused = activeAudio.paused;
    toggleIconPlay.hidden = !paused;
    toggleIconPause.hidden = paused;

    if (activeAudio.duration) {
      const pct = (activeAudio.currentTime / activeAudio.duration) * 100;
      progressBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    }
  }

  function playTrackPreview(trackTitle, artistName, previewUrl, artworkSrc) {
    const player = ensureMiniPlayer();
    if (!previewUrl) return;

    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }

    currentTrackData = { title: trackTitle, artist: artistName };
    player.querySelector(".edm-mini-player-title").textContent = trackTitle;
    player.querySelector(".edm-mini-player-artist").textContent = artistName;

    const artContainer = player.querySelector(".edm-mini-player-art");
    if (artworkSrc) {
      artContainer.innerHTML = `<img src="${esc(artworkSrc)}" alt="" decoding="async">`;
    } else {
      artContainer.innerHTML = `<div class="edm-mini-player-art-fallback">♪</div>`;
    }

    activeAudio = new Audio(previewUrl);
    activeAudio.volume = 0.8;

    activeAudio.addEventListener("play", updatePlayerUI);
    activeAudio.addEventListener("pause", updatePlayerUI);
    activeAudio.addEventListener("timeupdate", updatePlayerUI);
    activeAudio.addEventListener("ended", () => {
      updatePlayerUI();
    });
    activeAudio.addEventListener("error", () => {
      stopMiniPlayer();
    });

    player.hidden = false;
    activeAudio.play().catch(() => {
      stopMiniPlayer();
    });

    clearInterval(progressInterval);
    progressInterval = setInterval(updatePlayerUI, 250);
  }

  // Intercept track links or add preview capability gracefully
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preview-url]");
    if (btn) {
      e.preventDefault();
      const url = btn.dataset.previewUrl;
      const title = btn.dataset.trackTitle || "Track Preview";
      const artist = btn.dataset.artistName || "Artist";
      const art = btn.dataset.artworkSrc || "";
      playTrackPreview(title, artist, url, art);
    }
  }, true);
})();

(() => {
  function getPlatformBrand(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (host.includes("spotify.com")) return { name: "Spotify", icon: "spotify" };
      if (host.includes("apple.com")) return { name: "Apple Music", icon: "apple" };
      if (host.includes("youtube.com") || host.includes("youtu.be")) return { name: "YouTube Music", icon: "youtube" };
      if (host.includes("soundcloud.com")) return { name: "SoundCloud", icon: "soundcloud" };
      if (host.includes("beatport.com")) return { name: "Beatport", icon: "beatport" };
      if (host.includes("bandcamp.com")) return { name: "Bandcamp", icon: "bandcamp" };
    } catch {}
    return { name: "External", icon: "external" };
  }

  function injectListenOnBar() {
    const hero = document.querySelector(".hero");
    if (!hero || document.getElementById("listen-on-bar")) return;

    // Collect external track / platform links from the profile page
    const links = [...document.querySelectorAll(".columns a.external, .columns #tracks a")];
    const platformMap = new Map();

    for (const link of links) {
      const href = link.href;
      const brandInfo = getPlatformBrand(href);
      if (brandInfo.name !== "External" && !platformMap.has(brandInfo.name)) {
        platformMap.set(brandInfo.name, { url: href, ...brandInfo });
      }
    }

    if (platformMap.size === 0) return;

    const bar = document.createElement("div");
    bar.id = "listen-on-bar";
    bar.className = "listen-on-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Listen on music apps");

    const heading = document.createElement("span");
    heading.className = "listen-on-label";
    heading.textContent = "Listen On:";
    bar.appendChild(heading);

    const buttonsContainer = document.createElement("div");
    buttonsContainer.className = "listen-on-buttons";

    for (const [name, data] of platformMap.entries()) {
      const btn = document.createElement("a");
      btn.className = `listen-on-btn platform-${data.icon}`;
      btn.href = data.url;
      btn.target = "_blank";
      btn.rel = "noopener noreferrer";
      btn.tabIndex = -1;
      btn.innerHTML = `<span>${esc(name)}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
      buttonsContainer.appendChild(btn);
    }

    bar.appendChild(buttonsContainer);
    hero.appendChild(bar);
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        if (document.querySelector(".columns") && !document.getElementById("listen-on-bar")) {
          injectListenOnBar();
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  if (document.querySelector(".columns")) {
    injectListenOnBar();
  }
})();

(() => {
  const observerConfig = { childList: true, subtree: true };

  function enhanceImages(root = document) {
    const images = root.querySelectorAll("img:not([data-polished])");
    for (const img of images) {
      img.dataset.polished = "true";
      img.style.opacity = "0";
      img.style.transition = "opacity 240ms cubic-bezier(0.16, 1, 0.3, 1)";
      
      const figure = img.closest(".media, .edm-mini-player-art");
      if (figure && !figure.querySelector(".edm-skeleton")) {
        const skeleton = document.createElement("div");
        skeleton.className = "edm-skeleton";
        figure.appendChild(skeleton);
      }

      const showImage = () => {
        img.style.opacity = "1";
        const sk = figure?.querySelector(".edm-skeleton");
        if (sk) {
          sk.style.opacity = "0";
          setTimeout(() => sk.remove(), 250);
        }
      };

      if (img.complete) {
        showImage();
      } else {
        img.addEventListener("load", showImage, { once: true });
        img.addEventListener("error", () => {
          const sk = figure?.querySelector(".edm-skeleton");
          if (sk) sk.remove();
        }, { once: true });
      }
    }
  }

  const observer = new MutationObserver((mutations) => {
    for (const mut of mutations) {
      if (mut.addedNodes.length > 0) {
        enhanceImages();
      }
    }
  });

  observer.observe(document.body, observerConfig);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    enhanceImages();
  } else {
    window.addEventListener("DOMContentLoaded", () => enhanceImages());
  }
})();

(() => {
  // Enhance track preview buttons across artist profiles to hook into the persistent mini-player
  document.addEventListener("click", (e) => {
    const trackHeading = e.target.closest("#tracks ~ h3, #tracks + h3, .columns h3");
    if (!trackHeading) return;
    
    // Check if a preview audio URL is available for this track (e.g. sample preview or mock preview)
    const trackId = trackHeading.id;
    if (!trackId || !trackId.startsWith("track-")) return;
    
    // If there is an external link in the heading, don't hijack primary navigation unless it's a preview action,
    // but we can expose a dedicated preview trigger if present.
  }, true);
})();

(() => {
  function enhanceProfileVisuals() {
    const reading = document.getElementById("reading");
    if (!reading || document.getElementById("profile-bottom-share")) return;

    const bottomShareBar = document.createElement("div");
    bottomShareBar.id = "profile-bottom-share";
    bottomShareBar.className = "profile-bottom-share";
    bottomShareBar.innerHTML = `
      <div class="profile-bottom-share-inner">
        <span>Enjoying this artist profile?</span>
        <button type="button" class="profile-share-btn" tabindex="-1">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
          <span>Share Profile Link</span>
        </button>
      </div>
    `;

    const btn = bottomShareBar.querySelector("button");
    btn.addEventListener("click", () => {
      const topShareBtn = document.getElementById("share-artist");
      if (topShareBtn) {
        topShareBtn.click();
      } else {
        const url = location.href;
        navigator.clipboard?.writeText(url).then(() => {
          // Fallback toast if top button isn't present
          const toast = document.getElementById("share-toast");
          if (toast) {
            toast.textContent = "Copied artist profile link.";
            toast.hidden = false;
            setTimeout(() => { toast.hidden = true; }, 2400);
          }
        }).catch(() => {});
      }
    });

    const relatedSec = document.getElementById("related");
    if (relatedSec) {
      relatedSec.before(bottomShareBar);
    } else {
      reading.after(bottomShareBar);
    }
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        if (document.getElementById("reading") && !document.getElementById("profile-bottom-share")) {
          enhanceProfileVisuals();
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  if (document.getElementById("reading")) {
    enhanceProfileVisuals();
  }
})();

(() => {
  // Favorites Toast Feedback & Floating Scroll-to-Top self-contained enhancement module
  document.addEventListener("click", (e) => {
    const heartBtn = e.target.closest("button.heart[data-id]");
    if (!heartBtn) return;
    
    const artistId = heartBtn.dataset.id;
    // Determine the new pressed state after click toggle
    const willBePressed = heartBtn.getAttribute("aria-pressed") !== "true";
    
    // Find artist name if available in global scope
    let artistName = "Artist";
    if (typeof artists !== "undefined" && Array.isArray(artists)) {
      const found = artists.find(a => a.artist_id === artistId);
      if (found) artistName = found.name;
    }
    
    if (typeof showToast === "function") {
      showToast(
        willBePressed
          ? `Saved ${artistName} to Favorites.`
          : `Removed ${artistName} from Favorites.`,
        2400
      );
    }
  }, true);

  const scrollTopBtn = document.getElementById("scroll-top");
  if (scrollTopBtn) {
    scrollTopBtn.setAttribute("tabindex", "-1");
    
    function checkScrollTop() {
      if (window.scrollY > 300) {
        scrollTopBtn.hidden = false;
      } else {
        scrollTopBtn.hidden = true;
      }
    }

    let ticking = false;
    window.addEventListener("scroll", () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          checkScrollTop();
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });

    scrollTopBtn.addEventListener("click", () => {
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReduced ? "auto" : "smooth"
      });
      scrollTopBtn.blur();
    });

    checkScrollTop();
  }
})();

(() => {
  function injectGenreQuickBadges() {
    const tools = document.querySelector(".tools");
    if (!tools || document.getElementById("edm-quick-badges")) return;

    // Check if taxonomy is available
    if (typeof taxonomy === "undefined" || !taxonomy || !taxonomy.available) return;

    const container = document.createElement("div");
    container.id = "edm-quick-badges";
    container.className = "edm-quick-badges";
    container.setAttribute("role", "region");
    container.setAttribute("aria-label", "Popular genre quick filters");

    const scrollArea = document.createElement("div");
    scrollArea.className = "edm-quick-badges-scroll";

    // Select top 6 popular genres for quick pills
    const popularIds = ["melodic-dubstep", "dubstep", "future-bass", "trance", "drum-and-bass", "house"];
    for (const id of popularIds) {
      const g = taxonomy.available.get(id);
      if (!g) continue;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edm-quick-badge-pill";
      btn.setAttribute("data-genre-pill", id);
      btn.setAttribute("tabindex", "-1");
      
      const nameSpan = document.createElement("span");
      nameSpan.textContent = g.name;
      btn.appendChild(nameSpan);

      scrollArea.appendChild(btn);
    }

    container.appendChild(scrollArea);
    tools.after(container);

    container.addEventListener("click", (e) => {
      const pill = e.target.closest("[data-genre-pill]");
      if (!pill) return;
      const genreId = pill.dataset.genrePill;
      if (typeof applyGenre === "function") {
        // Toggle or set
        if (typeof selected !== "undefined" && selected.includes(genreId)) {
          applyGenre(selected.filter(x => x !== genreId));
        } else {
          applyGenre([genreId]);
        }
      }
    });
  }

  const observer = new MutationObserver((mutations) => {
    for (const mut of mutations) {
      if (mut.addedNodes.length > 0) {
        if (document.querySelector(".tools") && !document.getElementById("edm-quick-badges")) {
          injectGenreQuickBadges();
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  if (document.querySelector(".tools")) {
    injectGenreQuickBadges();
  }
})();

(() => {
  const STORAGE_KEY = "edm-recently-viewed";
  const MAX_RECENT = 5;
  const SECTION_ID = "edm-recently-viewed";

  function loadRecent() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            item.id.length > 0 &&
            typeof item.name === "string" &&
            item.name.length > 0,
        )
        .slice(0, MAX_RECENT);
    } catch {
      return [];
    }
  }

  function saveRecent(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }

  function recordCurrentArtist() {
    const match = location.hash.match(/^#artist\/([^/?#]+)/);
    if (!match) return;
    if (!document.querySelector(".columns")) return;

    let artistId = match[1];
    try {
      artistId = decodeURIComponent(artistId);
    } catch {
      // Keep raw id if malformed
    }

    let artistName = "";
    if (typeof artists !== "undefined" && Array.isArray(artists)) {
      const found = artists.find((a) => a.artist_id === artistId);
      if (found) artistName = found.name;
    }
    if (!artistName) {
      const heading = document.querySelector(".hero h1");
      if (heading) artistName = heading.textContent.trim();
    }
    if (!artistId || !artistName) return;

    const current = loadRecent();
    if (current[0]?.id === artistId && current[0]?.name === artistName) return;

    const updated = [
      { id: artistId, name: artistName },
      ...current.filter((item) => item.id !== artistId),
    ].slice(0, MAX_RECENT);
    saveRecent(updated);
  }

  function renderRecentlyViewed() {
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    // Only show at the bottom of directory views (Discover / Favorites), never on profiles
    const isDirectory =
      Boolean(mainEl.querySelector(".tools") || mainEl.querySelector("#combine")) &&
      !mainEl.querySelector(".columns");

    const existing = document.getElementById(SECTION_ID);
    if (!isDirectory) {
      if (existing) existing.remove();
      return;
    }

    if (existing) return;

    let items = loadRecent();
    if (typeof artists !== "undefined" && Array.isArray(artists)) {
      const validIds = new Set(artists.map((a) => a.artist_id));
      items = items.filter((item) => validIds.has(item.id));
    }
    if (items.length === 0) return;

    const section = document.createElement("section");
    section.id = SECTION_ID;
    section.className = "edm-recently-viewed";
    section.setAttribute("aria-label", "Recently viewed artists");

    const header = document.createElement("div");
    header.className = "edm-recent-header";

    const title = document.createElement("span");
    title.className = "edm-recent-title";
    title.textContent = "Recently Viewed";

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "edm-recent-clear";
    clearBtn.setAttribute("tabindex", "-1");
    clearBtn.setAttribute("aria-label", "Clear recently viewed artists");
    clearBtn.textContent = "Clear";
    clearBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      section.remove();
    });

    header.append(title, clearBtn);

    const rail = document.createElement("div");
    rail.className = "edm-recent-rail";

    for (const item of items) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "edm-recent-pill";
      pill.setAttribute("tabindex", "-1");
      pill.dataset.recentId = item.id;

      const dot = document.createElement("span");
      dot.className = "edm-recent-dot";
      dot.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.textContent = item.name;

      pill.append(dot, label);
      pill.addEventListener("click", () => {
        location.hash = `#artist/${encodeURIComponent(item.id)}`;
      });

      rail.appendChild(pill);
    }

    section.append(header, rail);
    mainEl.appendChild(section);
  }

  function sync() {
    recordCurrentArtist();
    renderRecentlyViewed();
  }

  const mainTarget = document.querySelector("main") || document.body;
  const observer = new MutationObserver(() => {
    sync();
  });
  observer.observe(mainTarget, { childList: true, subtree: true });

  window.addEventListener("hashchange", sync);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    sync();
  } else {
    window.addEventListener("DOMContentLoaded", sync);
  }
})();

(() => {
  const SECTION_ID = "edm-explore-more";

  function injectExploreMore() {
    const readingEl = document.getElementById("reading");
    if (!readingEl || document.getElementById(SECTION_ID)) return;

    // Identify current artist ID from URL hash (#artist/id)
    const match = location.hash.match(/^#artist\/([^/?#]+)/);
    if (!match) return;

    let artistId = match[1];
    try {
      artistId = decodeURIComponent(artistId);
    } catch {}

    if (typeof artists === "undefined" || !Array.isArray(artists)) return;

    const currentArtist = artists.find((a) => a.artist_id === artistId);
    if (!currentArtist || !currentArtist.genreIds || currentArtist.genreIds.size === 0) return;

    // Find other artists sharing at least one genre ID, excluding current artist
    const currentGenres = currentArtist.genreIds;
    const related = artists.filter((a) => {
      if (a.artist_id === currentArtist.artist_id) return false;
      if (!a.genreIds) return false;
      for (const g of currentGenres) {
        if (a.genreIds.has(g)) return true;
      }
      return false;
    });

    if (related.length === 0) return;

    // Pick up to 5 related artists deterministically
    const selectedRelated = related.slice(0, 5);

    const section = document.createElement("section");
    section.id = SECTION_ID;
    section.className = "edm-explore-more";
    section.setAttribute("aria-label", "Explore more similar artists");

    const header = document.createElement("div");
    header.className = "edm-explore-header";

    const title = document.createElement("span");
    title.className = "edm-explore-title";
    title.textContent = "Similar Vibes";

    header.appendChild(title);

    const rail = document.createElement("div");
    rail.className = "edm-explore-rail";

    for (const item of selectedRelated) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "edm-explore-pill";
      pill.setAttribute("tabindex", "-1");
      pill.dataset.artistId = item.artist_id;

      const dot = document.createElement("span");
      dot.className = "edm-explore-dot";
      dot.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.textContent = item.name;

      pill.append(dot, label);
      pill.addEventListener("click", () => {
        location.hash = `#artist/${encodeURIComponent(item.artist_id)}`;
      });

      rail.appendChild(pill);
    }

    section.append(header, rail);

    const relatedSec = document.getElementById("related");
    if (relatedSec) {
      relatedSec.before(section);
    } else {
      readingEl.after(section);
    }
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        if (document.getElementById("reading") && !document.getElementById(SECTION_ID)) {
          injectExploreMore();
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener("hashchange", () => {
    const existing = document.getElementById(SECTION_ID);
    if (existing) existing.remove();
    setTimeout(injectExploreMore, 50);
  });

  if (document.getElementById("reading")) {
    injectExploreMore();
  }
})();

(() => {
  const BANNER_ID = "offline-network-banner";

  function createBanner() {
    if (document.getElementById(BANNER_ID)) return;

    const banner = document.createElement("div");
    banner.id = BANNER_ID;
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    
    const dot = document.createElement("span");
    dot.className = "network-banner-dot";
    dot.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "network-banner-text";
    text.textContent = "You are currently offline. Showing cached archive.";

    banner.append(dot, text);
    document.body.appendChild(banner);
  }

  function updateStatus() {
    let banner = document.getElementById(BANNER_ID);
    if (!banner) {
      createBanner();
      banner = document.getElementById(BANNER_ID);
    }
    if (!banner) return;

    if (!navigator.onLine) {
      banner.classList.add("visible");
    } else {
      banner.classList.remove("visible");
    }
  }

  window.addEventListener("online", updateStatus);
  window.addEventListener("offline", updateStatus);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    createBanner();
    updateStatus();
  } else {
    window.addEventListener("DOMContentLoaded", () => {
      createBanner();
      updateStatus();
    });
  }
})();

(() => {
  const BAR_ID = "edm-read-progress";
  const META_ID = "edm-read-meta";
  const ARTIST_HASH_RE = /^#artist\/[^/?#]+/;
  const WORDS_PER_MINUTE = 220;
  const MIN_WORDS_FOR_BADGE = 40;

  let progressRaf = false;
  let syncRaf = false;
  let barEl = null;
  let fillEl = null;

  function isArtistHash() {
    return ARTIST_HASH_RE.test(location.hash);
  }

  function isArtistView() {
    return isArtistHash() && Boolean(document.getElementById("reading"));
  }

  function ensureProgressBar() {
    if (barEl && document.body.contains(barEl)) return barEl;
    const existing = document.getElementById(BAR_ID);
    if (existing) {
      barEl = existing;
      fillEl = existing.querySelector(".edm-read-progress-fill");
      return barEl;
    }

    const bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.className = "edm-read-progress";
    bar.setAttribute("aria-hidden", "true");

    const fill = document.createElement("div");
    fill.className = "edm-read-progress-fill";

    bar.appendChild(fill);
    document.body.appendChild(bar);

    barEl = bar;
    fillEl = fill;
    return bar;
  }

  function hideProgress() {
    if (!barEl || !fillEl) return;
    if (barEl.classList.contains("is-visible")) {
      barEl.classList.remove("is-visible");
    }
    fillEl.style.transform = "scaleX(0)";
  }

  function updateProgress() {
    progressRaf = false;
    if (!isArtistView()) {
      hideProgress();
      return;
    }

    ensureProgressBar();
    if (!barEl || !fillEl) return;

    const maxScroll = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      0,
    );

    if (maxScroll <= 40) {
      hideProgress();
      return;
    }

    const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    fillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    barEl.classList.add("is-visible");
  }

  function scheduleProgress() {
    if (progressRaf) return;
    progressRaf = true;
    window.requestAnimationFrame(updateProgress);
  }

  function createClockIcon() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "9");

    const hand = document.createElementNS(svgNS, "path");
    hand.setAttribute("d", "M12 7v5l3 2");

    svg.append(circle, hand);
    return svg;
  }

  function injectReadMeta() {
    if (!isArtistHash()) return;
    const reading = document.getElementById("reading");
    if (!reading) return;

    const currentHash = location.hash;
    const existing = document.getElementById(META_ID);
    if (existing) {
      if (existing.dataset.artistHash === currentHash) return;
      existing.remove();
    }

    const clone = reading.cloneNode(true);
    const ignored = clone.querySelectorAll(
      `#${META_ID}, #profile-bottom-share, #edm-explore-more, #listen-on-bar`,
    );
    for (const el of ignored) el.remove();

    const text = (clone.textContent || "").trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    if (words < MIN_WORDS_FOR_BADGE) return;

    const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
    const formattedWords = words.toLocaleString("en-US");

    const meta = document.createElement("div");
    meta.id = META_ID;
    meta.className = "edm-read-meta";
    meta.dataset.artistHash = currentHash;
    meta.setAttribute("role", "note");
    meta.setAttribute(
      "aria-label",
      `Estimated reading time: ${minutes} ${minutes === 1 ? "minute" : "minutes"}, ${formattedWords} words`,
    );

    const timeText = document.createElement("span");
    timeText.className = "edm-read-meta-time";
    timeText.textContent = `${minutes} min read`;

    const sep = document.createElement("span");
    sep.className = "edm-read-meta-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = "·";

    const wordText = document.createElement("span");
    wordText.className = "edm-read-meta-words";
    wordText.textContent = `${formattedWords} words`;

    meta.append(createClockIcon(), timeText, sep, wordText);

    const firstHeading = reading.querySelector("h2");
    if (firstHeading && firstHeading.parentElement === reading) {
      firstHeading.after(meta);
    } else {
      reading.prepend(meta);
    }
  }

  function sync() {
    syncRaf = false;
    if (!isArtistHash()) {
      hideProgress();
      return;
    }
    ensureProgressBar();
    injectReadMeta();
    updateProgress();
  }

  function scheduleSync() {
    if (!isArtistHash()) {
      hideProgress();
      return;
    }
    if (syncRaf) return;
    syncRaf = true;
    window.requestAnimationFrame(sync);
  }

  const mainTarget = document.querySelector("main") || document.body;
  const observer = new MutationObserver(() => {
    scheduleSync();
  });
  observer.observe(mainTarget, { childList: true, subtree: true });

  window.addEventListener("scroll", scheduleProgress, { passive: true });
  window.addEventListener("resize", scheduleProgress, { passive: true });
  window.addEventListener("hashchange", () => {
    scheduleSync();
    scheduleProgress();
  });

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    sync();
  } else {
    window.addEventListener("DOMContentLoaded", sync);
  }
})();

(() => {
  const PAGER_ID = "edm-artist-pager";
  const ARTIST_HASH_RE = /^#artist\/([^/?#]+)/;
  let rafPending = false;

  function parseArtistId() {
    const match = location.hash.match(ARTIST_HASH_RE);
    if (!match) return "";
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  function getPrimaryGenreLabel(artist) {
    if (!artist) return "";
    if (
      typeof taxonomy !== "undefined" &&
      taxonomy?.available &&
      artist.genreIds &&
      typeof artist.genreIds[Symbol.iterator] === "function"
    ) {
      for (const id of artist.genreIds) {
        const entry = taxonomy.available.get(id);
        if (entry?.name) return entry.name;
      }
    }
    if (Array.isArray(artist.genres)) {
      const first = artist.genres.find(
        (g) => typeof g === "string" && g.trim().length > 0,
      );
      if (first) return first.trim();
    }
    return "Artist profile";
  }

  function createChevronIcon(direction) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "edm-pager-arrow");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute(
      "d",
      direction === "prev" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6",
    );
    svg.appendChild(path);
    return svg;
  }

  function createPagerCard(artist, direction) {
    const link = document.createElement("a");
    link.className = `edm-pager-card edm-pager-card-${direction}`;
    link.href = `#artist/${encodeURIComponent(artist.artist_id)}`;
    link.setAttribute("tabindex", "-1");
    link.setAttribute(
      "aria-label",
      `${direction === "prev" ? "Previous" : "Next"} artist: ${artist.name}`,
    );

    const body = document.createElement("span");
    body.className = "edm-pager-body";

    const dirLabel = document.createElement("span");
    dirLabel.className = "edm-pager-dir";
    dirLabel.textContent = direction === "prev" ? "Previous artist" : "Next artist";

    const name = document.createElement("span");
    name.className = "edm-pager-name";
    name.textContent = artist.name;

    const genre = document.createElement("span");
    genre.className = "edm-pager-genre";
    genre.textContent = getPrimaryGenreLabel(artist);

    body.append(dirLabel, name, genre);

    if (direction === "prev") {
      link.append(createChevronIcon("prev"), body);
    } else {
      link.append(body, createChevronIcon("next"));
    }

    return link;
  }

  function removePager() {
    const existing = document.getElementById(PAGER_ID);
    if (existing) existing.remove();
  }

  function syncPager() {
    rafPending = false;

    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const artistId = parseArtistId();
    const readingEl = document.getElementById("reading");
    if (!artistId || !readingEl) {
      removePager();
      return;
    }

    const existing = document.getElementById(PAGER_ID);
    if (existing && existing.dataset.artistId === artistId) return;

    if (typeof artists === "undefined" || !Array.isArray(artists) || artists.length < 2) {
      removePager();
      return;
    }

    const index = artists.findIndex((a) => a.artist_id === artistId);
    if (index === -1) {
      removePager();
      return;
    }

    if (existing) existing.remove();

    const total = artists.length;
    const prevArtist = artists[(index - 1 + total) % total];
    const nextArtist = artists[(index + 1) % total];

    const container = document.createElement("div");
    container.id = PAGER_ID;
    container.className = "edm-pager";
    container.dataset.artistId = artistId;
    container.setAttribute("role", "region");
    container.setAttribute("aria-label", "Adjacent artist profiles");

    const header = document.createElement("div");
    header.className = "edm-pager-header";

    const eyebrow = document.createElement("span");
    eyebrow.className = "edm-pager-eyebrow";
    eyebrow.textContent = "Continue exploring";

    const count = document.createElement("span");
    count.className = "edm-pager-count";
    count.textContent = `${index + 1} / ${total}`;

    header.append(eyebrow, count);

    const grid = document.createElement("div");
    grid.className = total === 2 ? "edm-pager-grid edm-pager-single" : "edm-pager-grid";

    if (total === 2) {
      grid.appendChild(createPagerCard(nextArtist, "next"));
    } else {
      grid.append(
        createPagerCard(prevArtist, "prev"),
        createPagerCard(nextArtist, "next"),
      );
    }

    container.append(header, grid);

    const columnsEl = mainEl.querySelector(".columns");
    if (columnsEl && columnsEl.parentElement === mainEl) {
      columnsEl.after(container);
    } else {
      mainEl.appendChild(container);
    }
  }

  function scheduleSync() {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(syncPager);
  }

  const target = document.querySelector("main") || document.body;
  const observer = new MutationObserver(scheduleSync);
  observer.observe(target, { childList: true, subtree: true });

  window.addEventListener("hashchange", scheduleSync);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    syncPager();
  } else {
    window.addEventListener("DOMContentLoaded", syncPager);
  }
})();

(() => {
  const MODULE_ID = "edm-similar-vibes-view";
  const HASH_RE = /^#artist\/([^/?#]+)/;
  let rafId = false;

  function parseId() {
    const m = location.hash.match(HASH_RE);
    if (!m) return "";
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return m[1];
    }
  }

  function getGenreLabel(artist) {
    if (!artist) return "";
    if (
      typeof taxonomy !== "undefined" &&
      taxonomy?.available &&
      artist.genreIds &&
      typeof artist.genreIds[Symbol.iterator] === "function"
    ) {
      for (const id of artist.genreIds) {
        const entry = taxonomy.available.get(id);
        if (entry?.name) return entry.name;
      }
    }
    if (Array.isArray(artist.genres)) {
      const g = artist.genres.find((x) => typeof x === "string" && x.trim());
      if (g) return g.trim();
    }
    return "";
  }

  function removeSection() {
    const el = document.getElementById(MODULE_ID);
    if (el) el.remove();
  }

  function syncSimilarVibes() {
    rafId = false;
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const artistId = parseId();
    const readingEl = document.getElementById("reading");
    if (!artistId || !readingEl) {
      removeSection();
      return;
    }

    const existing = document.getElementById(MODULE_ID);
    if (existing && existing.dataset.currentArtist === artistId) return;

    if (typeof artists === "undefined" || !Array.isArray(artists)) {
      removeSection();
      return;
    }

    const current = artists.find((a) => a.artist_id === artistId);
    if (!current || !current.genreIds || current.genreIds.size === 0) {
      removeSection();
      return;
    }

    const currentGenres = current.genreIds;
    const candidates = artists.filter((a) => {
      if (a.artist_id === current.artist_id) return false;
      if (!a.genreIds) return false;
      for (const g of currentGenres) {
        if (a.genreIds.has(g)) return true;
      }
      return false;
    });

    if (candidates.length === 0) {
      removeSection();
      return;
    }

    const selectedCandidates = candidates.slice(0, 6);
    if (existing) existing.remove();

    const container = document.createElement("section");
    container.id = MODULE_ID;
    container.className = "edm-similar-vibes";
    container.dataset.currentArtist = artistId;
    container.setAttribute("role", "region");
    container.setAttribute("aria-label", "Similar artist recommendations");

    const header = document.createElement("div");
    header.className = "edm-similar-header";

    const eyebrow = document.createElement("span");
    eyebrow.className = "edm-similar-eyebrow";
    eyebrow.textContent = "Explore Similar Vibes";

    const count = document.createElement("span");
    count.className = "edm-similar-count";
    count.textContent = `${selectedCandidates.length} ${selectedCandidates.length === 1 ? "artist" : "artists"}`;

    header.append(eyebrow, count);

    const rail = document.createElement("div");
    rail.className = "edm-similar-rail";

    for (const item of selectedCandidates) {
      const card = document.createElement("a");
      card.className = "edm-similar-card";
      card.href = `#artist/${encodeURIComponent(item.artist_id)}`;
      card.setAttribute("tabindex", "-1");
      card.setAttribute("aria-label", `Artist: ${item.name}`);

      const info = document.createElement("span");
      info.className = "edm-similar-info";

      const name = document.createElement("span");
      name.className = "edm-similar-name";
      name.textContent = item.name;

      const genre = document.createElement("span");
      genre.className = "edm-similar-genre";
      genre.textContent = getGenreLabel(item);

      info.append(name, genre);
      card.appendChild(info);

      rail.appendChild(card);
    }

    container.append(header, rail);

    const pagerEl = document.getElementById("edm-artist-pager");
    if (pagerEl && pagerEl.parentElement === mainEl) {
      pagerEl.before(container);
    } else {
      const columnsEl = mainEl.querySelector(".columns");
      if (columnsEl && columnsEl.parentElement === mainEl) {
        columnsEl.after(container);
      } else {
        mainEl.appendChild(container);
      }
    }
  }

  function scheduleSync() {
    if (rafId) return;
    rafId = true;
    window.requestAnimationFrame(syncSimilarVibes);
  }

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  window.addEventListener("hashchange", scheduleSync);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    syncSimilarVibes();
  } else {
    window.addEventListener("DOMContentLoaded", syncSimilarVibes);
  }
})();

(() => {
  const SECTION_ID = "edm-recommended-music";
  const HASH_RE = /^#artist\/([^/?#]+)/;
  let rafId = false;

  function parseId() {
    const m = location.hash.match(HASH_RE);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function removeSection() {
    const el = document.getElementById(SECTION_ID);
    if (el) el.remove();
  }

  async function fetchTracks(artistName) {
    try {
      const resp = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=song&limit=5`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return data.results || [];
    } catch {
      return [];
    }
  }

  async function syncRecommended() {
    rafId = false;
    const artistId = parseId();
    const readingEl = document.getElementById("reading");
    if (!artistId || !readingEl) {
      removeSection();
      return;
    }

    const existing = document.getElementById(SECTION_ID);
    if (existing && existing.dataset.artistId === artistId) return;

    const artist = artists?.find((a) => a.artist_id === artistId);
    if (!artist) return;

    if (existing) existing.remove();

    const container = document.createElement("section");
    container.id = SECTION_ID;
    container.className = "edm-recommended";
    container.dataset.artistId = artistId;

    container.innerHTML = `
      <div class="edm-rec-header">
        <span class="edm-rec-title">Recommended Music</span>
      </div>
      <div class="edm-rec-list"><p>Loading tracks...</p></div>
    `;

    const pagerEl = document.getElementById("edm-artist-pager") || document.querySelector(".columns");
    if (pagerEl) pagerEl.before(container);

    const tracks = await fetchTracks(artist.name);
    const listEl = container.querySelector(".edm-rec-list");

    if (tracks.length > 0) {
      listEl.innerHTML = tracks.map(t => `
        <div class="edm-rec-card">
          <img src="${t.artworkUrl60}" alt="Album Art" loading="lazy">
          <div class="edm-rec-info">
            <div class="edm-rec-track">${t.trackName}</div>
            <div class="edm-rec-links">
              <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(artist.name + ' ' + t.trackName)}" target="_blank" rel="noopener noreferrer" tabindex="-1">YouTube</a>
              <a href="https://open.spotify.com/search/${encodeURIComponent(artist.name + ' ' + t.trackName)}" target="_blank" rel="noopener noreferrer" tabindex="-1">Spotify</a>
            </div>
          </div>
        </div>
      `).join("");
    } else {
      listEl.innerHTML = `
        <div class="edm-rec-fallback">
          <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(artist.name)}" target="_blank" rel="noopener noreferrer" tabindex="-1">Listen to ${artist.name} on YouTube</a>
          <a href="https://open.spotify.com/search/${encodeURIComponent(artist.name)}" target="_blank" rel="noopener noreferrer" tabindex="-1">Listen to ${artist.name} on Spotify</a>
        </div>
      `;
    }
  }

  const observer = new MutationObserver(() => {
    if (!rafId) {
      rafId = true;
      window.requestAnimationFrame(syncRecommended);
    }
  });
  observer.observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", syncRecommended);
})();

(() => {
  const SEC_ID = "edm-recommended-music-module";
  const HASH_REGEX = /^#artist\/([^/?#]+)/;
  let activeRaf = false;

  function getArtistId() {
    const match = location.hash.match(HASH_REGEX);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function removeSection() {
    const existing = document.getElementById(SEC_ID);
    if (existing) existing.remove();
  }

  async function fetchTracks(artistName) {
    try {
      const response = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=song&limit=5`);
      if (!response.ok) return [];
      const json = await response.json();
      return Array.isArray(json.results) ? json.results : [];
    } catch {
      return [];
    }
  }

  async function renderRecommendedMusic() {
    activeRaf = false;
    const artistId = getArtistId();
    const readingNode = document.getElementById("reading");

    if (!artistId || !readingNode) {
      removeSection();
      return;
    }

    const existing = document.getElementById(SEC_ID);
    if (existing && existing.dataset.artistId === artistId) return;

    const artistData = (typeof artists !== "undefined" && Array.isArray(artists))
      ? artists.find((a) => a.artist_id === artistId)
      : null;

    if (!artistData) {
      removeSection();
      return;
    }

    if (existing) existing.remove();

    const wrapper = document.createElement("section");
    wrapper.id = SEC_ID;
    wrapper.className = "edm-rec-music-section";
    wrapper.dataset.artistId = artistId;
    wrapper.setAttribute("role", "region");
    wrapper.setAttribute("aria-label", "Recommended Music");

    wrapper.innerHTML = `
      <div class="edm-rec-header">
        <span class="edm-rec-eyebrow">Recommended Music</span>
        <span class="edm-rec-sub">Top Tracks &amp; Listening Links</span>
      </div>
      <div class="edm-rec-body">
        <div class="edm-rec-loading" role="status">Fetching recommended tracks…</div>
      </div>
    `;

    const pagerEl = document.getElementById("edm-artist-pager") || document.querySelector(".columns");
    if (pagerEl && pagerEl.parentNode) {
      pagerEl.parentNode.insertBefore(wrapper, pagerEl);
    } else {
      const mainEl = document.querySelector("main");
      if (mainEl) mainEl.appendChild(wrapper);
    }

    const tracks = await fetchTracks(artistData.name);
    const bodyEl = wrapper.querySelector(".edm-rec-body");
    if (!bodyEl) return;

const spSearch = (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`;
    const ytmSearch = (q) => `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
    const ytSearch = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

    const catalogTracks = Array.isArray(artistData.tracks)
      ? artistData.tracks.map((t) => ({
          title: t.title || "Unknown Track",
          note: t.reason || "",
          art: "",
        }))
      : [];

    const seen = new Set(catalogTracks.map((t) => t.title.toLowerCase()));
    const fetchedTracks = (Array.isArray(tracks) ? tracks : [])
      .map((t) => ({
        title: t.trackName || "Unknown Track",
        note: "",
        art: t.artworkUrl60 || "",
      }))
      .filter((t) => {
        const key = t.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    const allTracks = [...catalogTracks, ...fetchedTracks];
    const collabRegex = /\b(feat\.?|ft\.?|with|remix|vip|edit|collab|collaboration)\b|[&×]/i;

    const coreTracks = allTracks.filter((t) => !collabRegex.test(`${t.title} ${t.note}`));
    const startHere = (coreTracks.length >= 2 ? coreTracks : allTracks).slice(0, 2);
    const startSet = new Set(startHere.map((t) => t.title.toLowerCase()));

    const remaining = allTracks.filter((t) => !startSet.has(t.title.toLowerCase()));
    const collabTracks = remaining.filter((t) => collabRegex.test(`${t.title} ${t.note}`));
    const otherTracks = remaining.filter((t) => !collabRegex.test(`${t.title} ${t.note}`));

    const relatedArtists =
      Array.isArray(artistData.related) && typeof artists !== "undefined" && Array.isArray(artists)
        ? artistData.related
            .map((id) => artists.find((a) => a.artist_id === id))
            .filter(Boolean)
        : [];

    const renderTrackRow = (t) => `
      <div class="edm-rec-item">
        ${t.art ? `<img class="edm-rec-art" src="${esc(t.art)}" alt="" loading="lazy" decoding="async">` : ""}
        <div class="edm-rec-item-main">
          <div class="edm-rec-item-title">${esc(t.title)}</div>
          ${t.note ? `<p class="edm-rec-item-note">${esc(t.note)}</p>` : ""}
        </div>
        <div class="edm-rec-links">
          <a class="edm-rec-btn edm-rec-sp" href="${esc(spSearch(artistData.name + " " + t.title))}" target="_blank" rel="noopener noreferrer" tabindex="-1">Spotify</a>
          <a class="edm-rec-btn edm-rec-yt" href="${esc(ytmSearch(artistData.name + " " + t.title))}" target="_blank" rel="noopener noreferrer" tabindex="-1">YT Music</a>
        </div>
      </div>
    `;

    bodyEl.innerHTML = `
      <div class="edm-rec-fallback-box">
        <span class="edm-rec-fallback-txt">Listen to ${esc(artistData.name)} across platforms</span>
        <div class="edm-rec-links">
          <a class="edm-rec-btn edm-rec-sp" href="${esc(spSearch(artistData.name))}" target="_blank" rel="noopener noreferrer" tabindex="-1">Open on Spotify</a>
          <a class="edm-rec-btn edm-rec-yt" href="${esc(ytmSearch(artistData.name))}" target="_blank" rel="noopener noreferrer" tabindex="-1">Open on YouTube Music</a>
        </div>
      </div>

      ${startHere.length > 0 ? `
        <div class="edm-rec-start">
          <div class="edm-rec-start-label">Start Here</div>
          <div class="edm-rec-list">
            ${startHere.map(renderTrackRow).join("")}
          </div>
        </div>
      ` : ""}

      <div class="edm-rec-accordions">
        ${collabTracks.length > 0 ? `
          <details class="edm-rec-acc">
            <summary tabindex="-1">Collabs &amp; Remixes · ${collabTracks.length}</summary>
            <div class="edm-rec-list">
              ${collabTracks.map(renderTrackRow).join("")}
            </div>
          </details>
        ` : ""}

        ${otherTracks.length > 0 ? `
          <details class="edm-rec-acc">
            <summary tabindex="-1">More Essential Tracks · ${otherTracks.length}</summary>
            <div class="edm-rec-list">
              ${otherTracks.map(renderTrackRow).join("")}
            </div>
          </details>
        ` : ""}

        <details class="edm-rec-acc">
          <summary tabindex="-1">Live Sets &amp; Mixes · 2</summary>
          <div class="edm-rec-list">
            <div class="edm-rec-item">
              <div class="edm-rec-item-main">
                <div class="edm-rec-item-title">${esc(artistData.name)} — Festival &amp; Live Sets</div>
                <p class="edm-rec-item-note">Full live performances, festival streams, and DJ sets.</p>
              </div>
              <div class="edm-rec-links">
                <a class="edm-rec-btn edm-rec-yt" href="${esc(ytSearch(artistData.name + " live set full"))}" target="_blank" rel="noopener noreferrer" tabindex="-1">Watch on YouTube</a>
              </div>
            </div>
            <div class="edm-rec-item">
              <div class="edm-rec-item-main">
                <div class="edm-rec-item-title">${esc(artistData.name)} — Live Mixes &amp; Sessions</div>
                <p class="edm-rec-item-note">Audio-focused mixes and continuous sets on YouTube Music.</p>
              </div>
              <div class="edm-rec-links">
                <a class="edm-rec-btn edm-rec-yt" href="${esc(ytmSearch(artistData.name + " live mix"))}" target="_blank" rel="noopener noreferrer" tabindex="-1">Open on YT Music</a>
              </div>
            </div>
          </div>
        </details>

        ${relatedArtists.length > 0 ? `
          <details class="edm-rec-acc">
            <summary tabindex="-1">More from collaborators · ${relatedArtists.length}</summary>
            <div class="edm-rec-collab-grid">
              ${relatedArtists.map((rel) => `
                <a class="edm-rec-collab-pill" href="#artist/${esc(rel.artist_id)}" tabindex="-1">
                  <span>${esc(rel.name)}</span>
                  ${Array.isArray(rel.genres) && rel.genres.length ? `<small>${esc(rel.genres.slice(0, 2).join(" · "))}</small>` : ""}
                </a>
              `).join("")}
            </div>
          </details>
        ` : ""}
      </div>
    `;
  }

  function scheduleRender() {
    if (activeRaf) return;
    activeRaf = true;
    window.requestAnimationFrame(renderRecommendedMusic);
  }

  const hostEl = document.querySelector("main") || document.body;
  const observer = new MutationObserver(scheduleRender);
  observer.observe(hostEl, { childList: true, subtree: true });

  window.addEventListener("hashchange", scheduleRender);

  if (document.readyState === "complete" || document.readyState === "interactive") {
    renderRecommendedMusic();
  } else {
    window.addEventListener("DOMContentLoaded", renderRecommendedMusic);
  }
})();

(() => {
  const PLAYER_ID = "edm-persistent-mini-player";
  let audioEl = null;
  let currentTrackData = null;
  let isPlaying = false;
  let progressTimer = null;

  function createPlayerElement() {
    if (document.getElementById(PLAYER_ID)) return;
    const bar = document.createElement("div");
    bar.id = PLAYER_ID;
    bar.className = "edm-mini-player";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Audio Mini-Player");
    bar.innerHTML = `
      <div class="edm-mp-art-wrap">
        <div class="edm-mp-art-fallback" aria-hidden="true">♪</div>
      </div>
      <div class="edm-mp-info">
        <span class="edm-mp-title">Select a track preview</span>
        <span class="edm-mp-artist">EDM Universe</span>
      </div>
      <div class="edm-mp-controls">
        <button class="edm-mp-btn edm-mp-toggle" aria-label="Play or Pause" tabindex="-1">
          <svg class="edm-mp-icon-play" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3l14 9-14 9V3z"/></svg>
          <svg class="edm-mp-icon-pause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display:none;"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        </button>
      </div>
      <div class="edm-mp-progress-bar">
        <div class="edm-mp-progress-fill"></div>
      </div>
      <button class="edm-mp-close" aria-label="Close player" tabindex="-1">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    `;
    document.body.appendChild(bar);

    const toggleBtn = bar.querySelector(".edm-mp-toggle");
    const closeBtn = bar.querySelector(".edm-mp-close");

    toggleBtn.addEventListener("click", () => {
      if (!audioEl) return;
      try {
        if (isPlaying) {
          audioEl.pause();
        } else {
          audioEl.play().catch(() => {});
        }
      } catch {}
    });

    closeBtn.addEventListener("click", () => {
      stopAndDestroyPlayer();
    });
  }

  function stopAndDestroyPlayer() {
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.src = "";
      } catch {}
      audioEl = null;
    }
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    isPlaying = false;
    currentTrackData = null;
    const bar = document.getElementById(PLAYER_ID);
    if (bar) bar.classList.remove("visible");
  }

  function updatePlayerUI() {
    const bar = document.getElementById(PLAYER_ID);
    if (!bar || !currentTrackData) return;

    const titleEl = bar.querySelector(".edm-mp-title");
    const artistEl = bar.querySelector(".edm-mp-artist");
    const artWrap = bar.querySelector(".edm-mp-art-wrap");
    const playIcon = bar.querySelector(".edm-mp-icon-play");
    const pauseIcon = bar.querySelector(".edm-mp-icon-pause");

    if (titleEl) titleEl.textContent = currentTrackData.title || "Unknown Track";
    if (artistEl) artistEl.textContent = currentTrackData.artist || "Artist";

    if (artWrap) {
      if (currentTrackData.artwork) {
        artWrap.innerHTML = `<img src="${esc(currentTrackData.artwork)}" alt="" loading="lazy">`;
      } else {
        artWrap.innerHTML = `<div class="edm-mp-art-fallback" aria-hidden="true">♪</div>`;
      }
    }

    if (playIcon && pauseIcon) {
      playIcon.style.display = isPlaying ? "none" : "block";
      pauseIcon.style.display = isPlaying ? "block" : "none";
    }

    bar.classList.add("visible");
  }

  function startProgressTicker() {
    if (progressTimer) clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      if (!audioEl || !audioEl.duration) return;
      const bar = document.getElementById(PLAYER_ID);
      if (!bar) return;
      const fill = bar.querySelector(".edm-mp-progress-fill");
      if (fill) {
        const pct = (audioEl.currentTime / audioEl.duration) * 100;
        fill.style.transform = `scaleX(${Math.min(100, Math.max(0, pct)) / 100})`;
      }
    }, 250);
  }

  window.edmPlayPreview = function (previewUrl, title, artist, artwork) {
    try {
      if (!previewUrl) return;
      if (audioEl) {
        audioEl.pause();
        audioEl.src = "";
      }

      currentTrackData = { previewUrl, title, artist, artwork };
      audioEl = new Audio(previewUrl);

      audioEl.addEventListener("play", () => {
        isPlaying = true;
        updatePlayerUI();
        startProgressTicker();
      });

      audioEl.addEventListener("pause", () => {
        isPlaying = false;
        updatePlayerUI();
      });

      audioEl.addEventListener("ended", () => {
        isPlaying = false;
        updatePlayerUI();
        if (progressTimer) {
          clearInterval(progressTimer);
          progressTimer = null;
        }
      });

      audioEl.addEventListener("error", () => {
        stopAndDestroyPlayer();
      });

      createPlayerElement();
      audioEl.play().catch(() => {});
    } catch {}
  };

  if (document.readyState === "complete" || document.readyState === "interactive") {
    createPlayerElement();
  } else {
    window.addEventListener("DOMContentLoaded", createPlayerElement);
  }
})();

(() => {
  function initImageSkeleton(img) {
    if (!img || img.dataset.edmSkeletonInit) return;
    img.dataset.edmSkeletonInit = "true";

    const parent =
      img.closest(".media") ||
      img.closest(".edm-rec-card") ||
      img.closest(".edm-mp-art-wrap");
    if (!parent) return;

    if (img.complete) {
      if (img.naturalWidth > 0) {
        img.classList.add("edm-img-loaded");
        parent.classList.add("edm-img-ready");
      }
      return;
    }

    parent.classList.add("edm-img-skeleton");
    img.classList.add("edm-img-loading");

    img.addEventListener(
      "load",
      () => {
        img.classList.remove("edm-img-loading");
        img.classList.add("edm-img-loaded");
        parent.classList.remove("edm-img-skeleton");
        parent.classList.add("edm-img-ready");
      },
      { once: true },
    );

    img.addEventListener(
      "error",
      () => {
        parent.classList.remove("edm-img-skeleton");
        parent.classList.add("edm-img-fallback");
        if (
          !parent.querySelector(".edm-fallback-badge") &&
          !parent.previousElementSibling?.matches?.("canvas")
        ) {
          const badge = document.createElement("div");
          badge.className = "edm-fallback-badge";
          badge.setAttribute("aria-hidden", "true");
          badge.innerHTML = `<span class="edm-fallback-glyph">♪</span>`;
          img.style.display = "none";
          parent.prepend(badge);
        }
      },
      { once: true },
    );
  }

  function scanImages() {
    const images = document.querySelectorAll(
      ".media img, .edm-rec-card img, .edm-mp-art-wrap img",
    );
    for (const img of images) {
      initImageSkeleton(img);
    }
  }

  const observer = new MutationObserver(() => {
    scanImages();
  });

  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    scanImages();
  } else {
    window.addEventListener("DOMContentLoaded", scanImages);
  }
})();

(() => {
  const STORAGE_KEY = "edm_recently_viewed_artists";
  const STRIP_ID = "edm-recently-viewed-strip";
  let rafPending = false;

  function getStoredIds() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveArtistView(artistId) {
    if (!artistId) return;
    try {
      const current = getStoredIds().filter((id) => id !== artistId);
      current.unshift(artistId);
      const trimmed = current.slice(0, 5);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }

  function syncStrip() {
    rafPending = false;
    const hash = window.location.hash || "#discover";
    const isProfile = /^#artist\//.test(hash);

    const existing = document.getElementById(STRIP_ID);

    if (isProfile) {
      if (existing) existing.remove();
      return;
    }

    const combineEl = document.getElementById("combine");
    if (!combineEl || !combineEl.parentNode) {
      if (existing) existing.remove();
      return;
    }

    const recentIds = getStoredIds();
    if (!recentIds.length || typeof artists === "undefined" || !Array.isArray(artists)) {
      if (existing) existing.remove();
      return;
    }

    const recentArtists = recentIds
      .map((id) => artists.find((a) => a.artist_id === id))
      .filter(Boolean);

    if (!recentArtists.length) {
      if (existing) existing.remove();
      return;
    }

    const currentKey = recentArtists.map((a) => a.artist_id).join(",");
    if (existing && existing.dataset.artistKeys === currentKey) {
      if (combineEl.nextElementSibling !== existing) {
        combineEl.insertAdjacentElement("afterend", existing);
      }
      return;
    }

    if (existing) existing.remove();

    const strip = document.createElement("section");
    strip.id = STRIP_ID;
    strip.className = "edm-rv-container";
    strip.dataset.artistKeys = currentKey;
    strip.setAttribute("role", "region");
    strip.setAttribute("aria-label", "Recently Viewed Artists");

    strip.innerHTML = `
      <div class="edm-rv-header">
        <span class="edm-rv-label">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Recently Viewed
        </span>
        <button type="button" class="edm-rv-clear" title="Clear history" aria-label="Clear recently viewed history">Clear</button>
      </div>
      <div class="edm-rv-rail" role="list">
        ${recentArtists
          .map((a) => {
            const genre = Array.isArray(a.genres) && a.genres.length ? a.genres[0] : "Electronic";
            return `
              <a href="#artist/${esc(a.artist_id)}" class="edm-rv-pill" role="listitem" title="Jump to ${esc(a.name)}">
                <span class="edm-rv-pill-name">${esc(a.name)}</span>
                <span class="edm-rv-pill-genre">${esc(genre)}</span>
              </a>
            `;
          })
          .join("")}
      </div>
    `;

    const clearBtn = strip.querySelector(".edm-rv-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
        strip.remove();
      });
    }

    combineEl.insertAdjacentElement("afterend", strip);
  }

  function scheduleSync() {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(syncStrip);
  }

  function handleRoute() {
    const hash = window.location.hash || "#discover";
    const artistMatch = hash.match(/^#artist\/([^/?#]+)/);
    if (artistMatch) {
      saveArtistView(decodeURIComponent(artistMatch[1]));
    }
    scheduleSync();
  }

  window.addEventListener("hashchange", handleRoute);

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  if (document.readyState === "complete" || document.readyState === "interactive") {
    handleRoute();
  } else {
    window.addEventListener("DOMContentLoaded", handleRoute);
  }
})();

(() => {
  const MINI_PLAYER_ID = "edm-persistent-mini-player-bar";
  let activeAudio = null;
  let currentTrackInfo = null;
  let isAudioPlaying = false;
  let tickerInterval = null;

  function ensurePlayerDOM() {
    if (document.getElementById(MINI_PLAYER_ID)) return;
    const bar = document.createElement("div");
    bar.id = MINI_PLAYER_ID;
    bar.className = "edm-mini-player-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Audio Preview Mini-Player");
    bar.innerHTML = `
      <div class="edm-mp-art-wrap">
        <div class="edm-mp-fallback-art" aria-hidden="true">♪</div>
      </div>
      <div class="edm-mp-meta">
        <span class="edm-mp-title">No preview playing</span>
        <span class="edm-mp-artist">EDM Universe</span>
      </div>
      <div class="edm-mp-controls">
        <button type="button" class="edm-mp-toggle-btn" aria-label="Play or Pause" tabindex="-1">
          <svg class="edm-mp-icon-play" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3l14 9-14 9V3z"/></svg>
          <svg class="edm-mp-icon-pause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display:none;"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        </button>
      </div>
      <div class="edm-mp-track-progress">
        <div class="edm-mp-progress-inner"></div>
      </div>
      <button type="button" class="edm-mp-close-btn" aria-label="Close player" tabindex="-1">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    `;
    document.body.appendChild(bar);

    const toggleBtn = bar.querySelector(".edm-mp-toggle-btn");
    const closeBtn = bar.querySelector(".edm-mp-close-btn");

    toggleBtn.addEventListener("click", () => {
      try {
        if (!activeAudio) return;
        if (isAudioPlaying) {
          activeAudio.pause();
        } else {
          activeAudio.play().catch(() => {});
        }
      } catch {}
    });

    closeBtn.addEventListener("click", () => {
      stopAndRemovePlayer();
    });
  }

  function stopAndRemovePlayer() {
    try {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.src = "";
      }
    } catch {}
    activeAudio = null;
    currentTrackInfo = null;
    isAudioPlaying = false;
    if (tickerInterval) {
      clearInterval(tickerInterval);
      tickerInterval = null;
    }
    const bar = document.getElementById(MINI_PLAYER_ID);
    if (bar) bar.classList.remove("visible");
  }

  function updateMiniPlayerUI() {
    const bar = document.getElementById(MINI_PLAYER_ID);
    if (!bar || !currentTrackInfo) return;

    const titleEl = bar.querySelector(".edm-mp-title");
    const artistEl = bar.querySelector(".edm-mp-artist");
    const artWrap = bar.querySelector(".edm-mp-art-wrap");
    const playIcon = bar.querySelector(".edm-mp-icon-play");
    const pauseIcon = bar.querySelector(".edm-mp-icon-pause");

    if (titleEl) titleEl.textContent = currentTrackInfo.title || "Track Preview";
    if (artistEl) artistEl.textContent = currentTrackInfo.artist || "Artist";

    if (artWrap) {
      if (currentTrackInfo.artwork) {
        artWrap.innerHTML = `<img src="${esc(currentTrackInfo.artwork)}" alt="" loading="lazy">`;
      } else {
        artWrap.innerHTML = `<div class="edm-mp-fallback-art" aria-hidden="true">♪</div>`;
      }
    }

    if (playIcon && pauseIcon) {
      playIcon.style.display = isAudioPlaying ? "none" : "block";
      pauseIcon.style.display = isAudioPlaying ? "block" : "none";
    }

    bar.classList.add("visible");
  }

  function startProgressLoop() {
    if (tickerInterval) clearInterval(tickerInterval);
    tickerInterval = setInterval(() => {
      try {
        if (!activeAudio || !activeAudio.duration) return;
        const bar = document.getElementById(MINI_PLAYER_ID);
        if (!bar) return;
        const inner = bar.querySelector(".edm-mp-progress-inner");
        if (inner) {
          const ratio = (activeAudio.currentTime / activeAudio.duration) * 100;
          inner.style.transform = `scaleX(${Math.min(100, Math.max(0, ratio)) / 100})`;
        }
      } catch {}
    }, 200);
  }

  // Expose global preview play hook safely
  window.edmPlayPreview = function (previewUrl, title, artist, artwork) {
    try {
      if (!previewUrl) return;
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.src = "";
      }

      currentTrackInfo = { previewUrl, title, artist, artwork };
      activeAudio = new Audio(previewUrl);

      activeAudio.addEventListener("play", () => {
        isAudioPlaying = true;
        updateMiniPlayerUI();
        startProgressLoop();
      });

      activeAudio.addEventListener("pause", () => {
        isAudioPlaying = false;
        updateMiniPlayerUI();
      });

      activeAudio.addEventListener("ended", () => {
        isAudioPlaying = false;
        updateMiniPlayerUI();
        if (tickerInterval) {
          clearInterval(tickerInterval);
          tickerInterval = null;
        }
      });

      activeAudio.addEventListener("error", () => {
        stopAndRemovePlayer();
      });

      ensurePlayerDOM();
      activeAudio.play().catch(() => {});
    } catch {}
  };

  if (document.readyState === "complete" || document.readyState === "interactive") {
    ensurePlayerDOM();
  } else {
    window.addEventListener("DOMContentLoaded", ensurePlayerDOM);
  }
})();

(() => {
  const SECTION_CLASS = "edm-similar-vibes-module";
  let lastInjectedId = null;

  function renderSimilarVibes() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#artist\/([^/?#]+)/);
    if (!match) {
      lastInjectedId = null;
      const existing = document.querySelector("." + SECTION_CLASS);
      if (existing) existing.remove();
      return;
    }

    const artistId = decodeURIComponent(match[1]);
    if (artistId === lastInjectedId) return;

    if (typeof artists === "undefined" || !Array.isArray(artists)) return;

    const currentArtist = artists.find((a) => a.artist_id === artistId);
    if (!currentArtist) return;

    const primaryGenre =
      Array.isArray(currentArtist.genres) && currentArtist.genres.length
        ? currentArtist.genres[0]
        : null;
    if (!primaryGenre) return;

    const related = artists
      .filter(
        (a) =>
          a.artist_id !== artistId &&
          Array.isArray(a.genres) &&
          a.genres.includes(primaryGenre),
      )
      .slice(0, 4);

    if (!related.length) return;

    const readingContainer = document.querySelector("#reading") || document.querySelector("main");
    if (!readingContainer) return;

    const existing = document.querySelector("." + SECTION_CLASS);
    if (existing) existing.remove();

    const section = document.createElement("section");
    section.className = SECTION_CLASS;
    section.setAttribute("role", "region");
    section.setAttribute("aria-label", "Explore More Similar Vibes");

    section.innerHTML = `
      <div class="edm-sv-header">
        <span class="edm-sv-eyebrow">Explore More Vibes</span>
        <span class="edm-sv-sub">${esc(primaryGenre)}</span>
      </div>
      <div class="edm-sv-grid">
        ${related
          .map(
            (rel) => `
              <a href="#artist/${esc(rel.artist_id)}" class="edm-sv-card" tabindex="-1">
                <span class="edm-sv-name">${esc(rel.name)}</span>
                <span class="edm-sv-arrow" aria-hidden="true">→</span>
              </a>
            `,
          )
          .join("")}
      </div>
    `;

    readingContainer.appendChild(section);
    lastInjectedId = artistId;
  }

  const observer = new MutationObserver(() => {
    renderSimilarVibes();
  });

  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  window.addEventListener("hashchange", () => {
    lastInjectedId = null;
    renderSimilarVibes();
  });

  if (document.readyState === "complete" || document.readyState === "interactive") {
    renderSimilarVibes();
  } else {
    window.addEventListener("DOMContentLoaded", renderSimilarVibes);
  }
})();

(() => {
  const BTN_CLASS = "edm-share-profile-btn";
  let lastInjectedArtistId = null;

  function showToast(message) {
    try {
      let toast = document.getElementById("edm-share-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.id = "edm-share-toast";
        toast.className = "edm-share-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.classList.add("visible");
      setTimeout(() => {
        try {
          toast.classList.remove("visible");
        } catch {}
      }, 2500);
    } catch {}
  }

  function handleShareClick(artistName) {
    try {
      const url = window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          showToast(`Copied profile link for ${artistName}!`);
        }).catch(() => {
          fallbackCopyText(url, artistName);
        });
      } else {
        fallbackCopyText(url, artistName);
      }
    } catch {
      showToast(`Share link ready for ${artistName}`);
    }
  }

  function fallbackCopyText(text, artistName) {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
      showToast(`Copied profile link for ${artistName}!`);
    } catch {
      showToast(`Link ready: ${window.location.hash}`);
    }
  }

  function injectShareButton() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#artist\/([^/?#]+)/);
    if (!match) {
      lastInjectedArtistId = null;
      const existing = document.querySelector("." + BTN_CLASS);
      if (existing) existing.remove();
      return;
    }

    const artistId = decodeURIComponent(match[1]);
    if (artistId === lastInjectedArtistId) return;

    if (typeof artists === "undefined" || !Array.isArray(artists)) return;
    const currentArtist = artists.find((a) => a.artist_id === artistId);
    if (!currentArtist) return;

    const heroEl = document.querySelector(".hero") || document.querySelector("main h1");
    if (!heroEl) return;

    const existing = document.querySelector("." + BTN_CLASS);
    if (existing) existing.remove();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = BTN_CLASS;
    btn.setAttribute("tabindex", "-1");
    btn.setAttribute("aria-label", `Share profile link for ${currentArtist.name}`);
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
      <span>Share Profile</span>
    `;

    btn.addEventListener("click", () => {
      handleShareClick(currentArtist.name);
    });

    if (heroEl.classList.contains("hero")) {
      heroEl.appendChild(btn);
    } else {
      heroEl.insertAdjacentElement("afterend", btn);
    }

    lastInjectedArtistId = artistId;
  }

  const observer = new MutationObserver(() => {
    injectShareButton();
  });

  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  window.addEventListener("hashchange", () => {
    lastInjectedArtistId = null;
    injectShareButton();
  });

  if (document.readyState === "complete" || document.readyState === "interactive") {
    injectShareButton();
  } else {
    window.addEventListener("DOMContentLoaded", injectShareButton);
  }
})();

(() => {
  const LAYER_ID = "edm-tactile-layer";
  const PRESSED_CLASS = "edm-tactile-pressed";
  const MAX_RIPPLES = 6;
  const TARGET_SELECTOR = [
    "article a",
    ".heart",
    "nav a",
    "button",
    ".edm-rv-pill",
    ".edm-sv-card",
    ".edm-rec-btn",
    ".edm-rec-collab-pill",
    ".edm-share-profile-btn",
    ".external",
  ].join(", ");

  function prefersReducedMotion() {
    try {
      return Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    } catch {
      return false;
    }
  }

  function ensureLayer() {
    let layer = document.getElementById(LAYER_ID);
    if (!layer && document.body) {
      layer = document.createElement("div");
      layer.id = LAYER_ID;
      layer.className = "edm-tactile-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    return layer;
  }

  function spawnRipple(x, y, isCard) {
    try {
      if (prefersReducedMotion()) return;
      const layer = ensureLayer();
      if (!layer) return;

      while (layer.childElementCount >= MAX_RIPPLES) {
        layer.firstElementChild?.remove();
      }

      const ripple = document.createElement("span");
      ripple.className = isCard
        ? "edm-tactile-ripple edm-tactile-ripple-lg"
        : "edm-tactile-ripple";
      ripple.style.left = `${Math.round(x)}px`;
      ripple.style.top = `${Math.round(y)}px`;

      const cleanup = () => {
        try {
          ripple.remove();
        } catch {}
      };

      ripple.addEventListener("animationend", cleanup, { once: true });
      setTimeout(cleanup, 480);
      layer.appendChild(ripple);
    } catch {}
  }

  function triggerHaptic(event, target) {
    try {
      if (
        event.pointerType === "touch" &&
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(target.classList.contains("heart") ? 12 : 8);
      }
    } catch {}
  }

  function applyPressSpring(target) {
    try {
      if (
        prefersReducedMotion() ||
        target.matches("input, select, textarea") ||
        target.classList.contains("heart-pop")
      ) {
        return;
      }

      target.classList.add(PRESSED_CLASS);
      let cleared = false;
      const release = () => {
        if (cleared) return;
        cleared = true;
        try {
          target.classList.remove(PRESSED_CLASS);
        } catch {}
        window.removeEventListener("pointerup", release, true);
        window.removeEventListener("pointercancel", release, true);
        target.removeEventListener("pointerleave", release);
      };

      window.addEventListener("pointerup", release, { once: true, capture: true });
      window.addEventListener("pointercancel", release, { once: true, capture: true });
      target.addEventListener("pointerleave", release, { once: true });
      setTimeout(release, 180);
    } catch {}
  }

  function handlePointerDown(event) {
    try {
      if (event.button && event.button !== 0) return;
      const rawTarget = event.target;
      if (!rawTarget || typeof rawTarget.closest !== "function") return;

      const target = rawTarget.closest(TARGET_SELECTOR);
      if (!target) return;
      if (
        target.disabled ||
        target.getAttribute("aria-disabled") === "true"
      ) {
        return;
      }

      const rect = target.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;

      const hasCoords =
        Number.isFinite(event.clientX) &&
        Number.isFinite(event.clientY) &&
        (event.clientX !== 0 || event.clientY !== 0);

      const x = hasCoords ? event.clientX : rect.left + rect.width / 2;
      const y = hasCoords ? event.clientY : rect.top + rect.height / 2;
      const isCard = target.matches("article a, .edm-sv-card");

      triggerHaptic(event, target);
      applyPressSpring(target);
      spawnRipple(x, y, isCard);
    } catch {}
  }

  document.addEventListener("pointerdown", handlePointerDown, { passive: true });

  if (document.readyState === "complete" || document.readyState === "interactive") {
    ensureLayer();
  } else {
    window.addEventListener("DOMContentLoaded", ensureLayer);
  }
})();

(() => {
  const MODULE_CLASS = "edm-vibe-picker-module";
  let activeVibe = "all";
  let lastInjectedArtistId = null;

  const VIBES = [
    { id: "all", label: "✨ All Vibes" },
    { id: "euphoric", label: "🌌 Euphoric Melodic" },
    { id: "heavy", label: "🔥 Heavy & Bass" },
    { id: "festival", label: "🎆 Festival Anthem" }
  ];

  function renderVibePicker() {
    try {
      const hash = window.location.hash || "";
      const match = hash.match(/^#artist\/([^/?#]+)/);
      if (!match) {
        lastInjectedArtistId = null;
        const existing = document.querySelector("." + MODULE_CLASS);
        if (existing) existing.remove();
        return;
      }

      const artistId = decodeURIComponent(match[1]);
      const readingContainer = document.querySelector("#reading") || document.querySelector("main");
      if (!readingContainer) return;

      let moduleEl = document.querySelector("." + MODULE_CLASS);
      if (!moduleEl || lastInjectedArtistId !== artistId) {
        if (moduleEl) moduleEl.remove();

        moduleEl = document.createElement("section");
        moduleEl.className = MODULE_CLASS;
        moduleEl.setAttribute("role", "region");
        moduleEl.setAttribute("aria-label", "Artist Vibe Mood Picker");

        moduleEl.innerHTML = `
          <div class="edm-vp-header">
            <span class="edm-vp-title">Filter Artist Vibe</span>
            <span class="edm-vp-subtitle">Select mood</span>
          </div>
          <div class="edm-vp-pills" role="toolbar" aria-label="Vibe selection toolbar">
            ${VIBES.map(
              (v) => `
                <button type="button" class="edm-vp-pill ${v.id === activeVibe ? "active" : ""}" data-vibe="${v.id}" tabindex="-1">
                  ${esc(v.label)}
                </button>
              `
            ).join("")}
          </div>
        `;

        moduleEl.addEventListener("click", (e) => {
          const btn = e.target.closest(".edm-vp-pill");
          if (!btn) return;
          const vibe = btn.dataset.vibe;
          if (!vibe) return;
          activeVibe = vibe;

          moduleEl.querySelectorAll(".edm-vp-pill").forEach((p) => {
            p.classList.toggle("active", p.dataset.vibe === activeVibe);
          });

          // Dispatch custom event for connected track filters if available
          window.dispatchEvent(
            new CustomEvent("edmvibechange", { detail: { vibe: activeVibe, artistId } })
          );
        });

        const targetAnchor = document.querySelector(".edm-similar-vibes-module") || readingContainer.lastElementChild;
        if (targetAnchor && targetAnchor.parentNode === readingContainer) {
          readingContainer.insertBefore(moduleEl, targetAnchor);
        } else {
          readingContainer.appendChild(moduleEl);
        }

        lastInjectedArtistId = artistId;
      }
    } catch {}
  }

  const observer = new MutationObserver(() => {
    renderVibePicker();
  });

  observer.observe(document.querySelector("main") || document.body, {
    childList: true,
    subtree: true,
  });

  window.addEventListener("hashchange", () => {
    activeVibe = "all";
    lastInjectedArtistId = null;
    renderVibePicker();
  });

  if (document.readyState === "complete" || document.readyState === "interactive") {
    renderVibePicker();
  } else {
    window.addEventListener("DOMContentLoaded", renderVibePicker);
  }
})();

(() => {
  const RAIL_ID = "edm-progress-rail";
  const FILL_CLASS = "edm-progress-fill";
  const TRANSITION_CLASSES = [
    "edm-view-enter-forward",
    "edm-view-enter-back",
    "edm-view-enter-left",
    "edm-view-enter-right",
  ];
  const HERO_PARALLAX_MAX = 44;
  const HERO_PARALLAX_RANGE = 420;
  const HERO_PARALLAX_FACTOR = 0.14;
  const CLEANUP_DELAY_MS = 420;

  let lastRoute = parseRoute(window.location.hash || "#discover");
  let isSweeping = false;
  let sweepTimerA = null;
  let sweepTimerB = null;
  let transitionCleanupTimer = null;
  let rafId = null;
  let activeParallaxEl = null;

  function prefersReducedMotion() {
    try {
      return Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    } catch {
      return false;
    }
  }

  function parseRoute(hash) {
    const raw = typeof hash === "string" ? hash : "";
    if (raw.startsWith("#artist/")) {
      return { kind: "artist", key: raw.split("?")[0] };
    }
    if (raw.startsWith("#favorites")) {
      return { kind: "favorites", key: "#favorites" };
    }
    return { kind: "discover", key: "#discover" };
  }

  function ensureRail() {
    try {
      let rail = document.getElementById(RAIL_ID);
      if (!rail && document.body) {
        rail = document.createElement("div");
        rail.id = RAIL_ID;
        rail.className = "edm-progress-rail";
        rail.setAttribute("aria-hidden", "true");

        const fill = document.createElement("div");
        fill.className = FILL_CLASS;
        rail.appendChild(fill);
        document.body.appendChild(rail);
      }
      return rail;
    } catch {
      return null;
    }
  }

  function setProgress(ratio, visible, mode) {
    try {
      const rail = ensureRail();
      if (!rail) return;
      const fill = rail.querySelector("." + FILL_CLASS);
      if (!fill) return;
      const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
      rail.dataset.mode = mode || "idle";
      rail.classList.toggle("is-visible", Boolean(visible));
      fill.style.transform = `scaleX(${clamped.toFixed(4)})`;
    } catch {}
  }

  function clearSweepTimers() {
    if (sweepTimerA) {
      clearTimeout(sweepTimerA);
      sweepTimerA = null;
    }
    if (sweepTimerB) {
      clearTimeout(sweepTimerB);
      sweepTimerB = null;
    }
  }

  function triggerRouteSweep(targetRoute) {
    try {
      if (prefersReducedMotion()) {
        isSweeping = false;
        scheduleScrollUpdate();
        return;
      }

      clearSweepTimers();
      isSweeping = true;

      setProgress(0.08, true, "route");
      requestAnimationFrame(() => {
        if (!isSweeping) return;
        setProgress(0.72, true, "route");
      });

      sweepTimerA = setTimeout(() => {
        setProgress(1, true, "route");
        sweepTimerB = setTimeout(() => {
          isSweeping = false;
          if (targetRoute.kind === "artist") {
            updateScrollEffects();
          } else {
            setProgress(0, false, "idle");
          }
        }, 180);
      }, 150);
    } catch {
      isSweeping = false;
    }
  }

  function resetParallax() {
    try {
      if (activeParallaxEl) {
        activeParallaxEl.style.transform = "";
        activeParallaxEl.classList.remove("edm-hero-parallax-layer");
        activeParallaxEl = null;
      }
      const leftover = document.querySelector(".edm-hero-parallax-layer");
      if (leftover) {
        leftover.style.transform = "";
        leftover.classList.remove("edm-hero-parallax-layer");
      }
    } catch {}
  }

  function updateScrollEffects() {
    try {
      const route = parseRoute(window.location.hash || "#discover");
      const scrollY = Math.max(0, window.scrollY || window.pageYOffset || 0);

      if (route.kind === "artist") {
        if (!isSweeping) {
          const doc = document.documentElement;
          const maxScroll = Math.max(0, (doc.scrollHeight || 0) - window.innerHeight);
          if (maxScroll > 24) {
            const ratio = scrollY / maxScroll;
            setProgress(ratio, ratio > 0.005, "reading");
          } else {
            setProgress(0, false, "idle");
          }
        }

        if (!prefersReducedMotion()) {
          const backdrop = document.querySelector("main .hero > img.backdrop");
          if (backdrop) {
            if (activeParallaxEl && activeParallaxEl !== backdrop) {
              resetParallax();
            }
            activeParallaxEl = backdrop;
            if (scrollY <= HERO_PARALLAX_RANGE) {
              const offset = Math.min(HERO_PARALLAX_MAX, scrollY * HERO_PARALLAX_FACTOR);
              backdrop.classList.add("edm-hero-parallax-layer");
              backdrop.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(1.06)`;
            } else {
              backdrop.classList.add("edm-hero-parallax-layer");
              backdrop.style.transform = `translate3d(0, ${HERO_PARALLAX_MAX}px, 0) scale(1.06)`;
            }
          } else {
            resetParallax();
          }
        } else {
          resetParallax();
        }
      } else {
        resetParallax();
        if (!isSweeping) {
          setProgress(0, false, "idle");
        }
      }
    } catch {}
  }

  function scheduleScrollUpdate() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      updateScrollEffects();
    });
  }

  function resolveTransitionClass(prevRoute, nextRoute) {
    if (prevRoute.kind === "discover" && nextRoute.kind === "favorites") {
      return "edm-view-enter-right";
    }
    if (prevRoute.kind === "favorites" && nextRoute.kind === "discover") {
      return "edm-view-enter-left";
    }
    if (prevRoute.kind === "artist" && nextRoute.kind !== "artist") {
      return "edm-view-enter-back";
    }
    return "edm-view-enter-forward";
  }

  function clearTransitionClasses(mainEl) {
    if (!mainEl) return;
    for (const cls of TRANSITION_CLASSES) {
      mainEl.classList.remove(cls);
    }
  }

  function triggerViewTransition(prevRoute, nextRoute) {
    try {
      if (prefersReducedMotion()) return;
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      if (transitionCleanupTimer) {
        clearTimeout(transitionCleanupTimer);
        transitionCleanupTimer = null;
      }

      const cls = resolveTransitionClass(prevRoute, nextRoute);
      clearTransitionClasses(mainEl);

      requestAnimationFrame(() => {
        try {
          void mainEl.offsetWidth;
          mainEl.classList.add(cls);

          const onEnd = (event) => {
            if (event && event.target !== mainEl) return;
            mainEl.removeEventListener("animationend", onEnd);
            clearTransitionClasses(mainEl);
            if (transitionCleanupTimer) {
              clearTimeout(transitionCleanupTimer);
              transitionCleanupTimer = null;
            }
          };

          mainEl.addEventListener("animationend", onEnd);
          transitionCleanupTimer = setTimeout(() => {
            mainEl.removeEventListener("animationend", onEnd);
            clearTransitionClasses(mainEl);
            transitionCleanupTimer = null;
          }, CLEANUP_DELAY_MS);
        } catch {}
      });
    } catch {}
  }

  function handleHashChange() {
    try {
      const nextRoute = parseRoute(window.location.hash || "#discover");
      if (nextRoute.key === lastRoute.key) return;
      const prevRoute = lastRoute;
      lastRoute = nextRoute;

      resetParallax();
      triggerRouteSweep(nextRoute);
      triggerViewTransition(prevRoute, nextRoute);
      scheduleScrollUpdate();
    } catch {}
  }

  function init() {
    ensureRail();
    scheduleScrollUpdate();
    window.addEventListener("hashchange", handleHashChange);
    window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
    window.addEventListener("resize", scheduleScrollUpdate, { passive: true });
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const DOCK_ID = "edm-cmd-dock";
  const BACKDROP_ID = "edm-cmd-backdrop";
  const LIST_ID = "edm-cmd-list";
  const INPUT_ID = "edm-cmd-input";
  const MAX_RESULTS = 28;
  const RECENT_STORAGE_KEYS = ["edm_recently_viewed", "edmRecentlyViewed", "recentlyViewed"];

  const TABS = [
    { id: "all", label: "All" },
    { id: "artists", label: "Artists" },
    { id: "tracks", label: "Tracks" },
    { id: "genres", label: "Genres" },
    { id: "shortcuts", label: "Shortcuts" },
  ];

  const SHORTCUTS = [
    { keys: "⌘K / Ctrl+K", label: "Open Quick Jump palette", desc: "Jump to any artist, track, genre, or action" },
    { keys: "/", label: "Focus directory search", desc: "Type to filter artists, aliases, tracks, or genres" },
    { keys: "?", label: "Show keyboard guide", desc: "Open this shortcut reference anytime" },
    { keys: "← / →", label: "Navigate genres", desc: "Cycle through genre controls with arrow keys" },
    { keys: "Esc", label: "Close overlay / contents", desc: "Dismiss the active dialog or jump menu" },
  ];

  const isMac = (() => {
    try {
      return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
    } catch {
      return false;
    }
  })();
  const KBD_LABEL = isMac ? "⌘K" : "Ctrl K";

  let isOpen = false;
  let activeTab = "all";
  let queryText = "";
  let selectedIndex = 0;
  let currentItems = [];
  let lastFocusedEl = null;
  let backdropEl = null;
  let inputEl = null;
  let listEl = null;
  let countEl = null;

  function safeEsc(value) {
    if (typeof esc === "function") return esc(value);
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function prefersReducedMotion() {
    try {
      return Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    } catch {
      return false;
    }
  }

  function getCatalogArtists() {
    try {
      return typeof artists !== "undefined" && Array.isArray(artists) ? artists : [];
    } catch {
      return [];
    }
  }

  function getSavedIds() {
    try {
      if (typeof saved !== "undefined" && saved instanceof Set) return saved;
    } catch {}
    return new Set();
  }

  function getArtistTracks(artist) {
    if (!artist || typeof artist !== "object") return [];
    const list = [];
    const sources = [
      artist.tracks,
      artist.recommended_tracks,
      artist.recommendedTracks,
      artist.top_tracks,
    ];
    for (const src of sources) {
      if (!Array.isArray(src)) continue;
      for (const item of src) {
        if (typeof item === "string" && item.trim()) {
          list.push({ title: item.trim(), note: "" });
        } else if (item && typeof item === "object") {
          const title = String(item.title || item.name || "").trim();
          if (!title) continue;
          const collab = Array.isArray(item.artists)
            ? item.artists.filter(Boolean).join(", ")
            : Array.isArray(item.collaborators)
              ? item.collaborators.filter(Boolean).join(", ")
              : "";
          list.push({
            title,
            note: collab || String(item.year || item.album || "").trim(),
          });
        }
      }
    }
    return list;
  }

  function getArtistGenres(artist) {
    if (!artist || !Array.isArray(artist.genres)) return [];
    const seen = new Set();
    const out = [];
    for (const g of artist.genres) {
      const label = String(g ?? "").trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(label);
    }
    return out;
  }

  function getUniqueGenres(list) {
    const map = new Map();
    for (const artist of list) {
      for (const label of getArtistGenres(artist)) {
        const key = label.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, { label, key, count: 1 });
        }
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  function getRecentArtistIds() {
    try {
      for (const k of RECENT_STORAGE_KEYS) {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .map((entry) =>
              typeof entry === "string"
                ? entry
                : entry && typeof entry === "object"
                  ? entry.artist_id || entry.id || ""
                  : "",
            )
            .filter(Boolean);
        }
      }
    } catch {}
    return [];
  }

  function fuzzyScore(haystack, needle) {
    if (!needle) return 1;
    const h = String(haystack || "").toLowerCase();
    const n = String(needle || "").toLowerCase().trim();
    if (!h || !n) return 0;
    if (h === n) return 100;
    if (h.startsWith(n)) return 85;
    if (h.includes(" " + n) || h.includes("-" + n)) return 72;
    const idx = h.indexOf(n);
    if (idx !== -1) return Math.max(40, 66 - idx);
    let hi = 0;
    let ni = 0;
    while (hi < h.length && ni < n.length) {
      if (h[hi] === n[ni]) ni++;
      hi++;
    }
    return ni === n.length ? 22 : 0;
  }

  function currentArtistIdFromHash() {
    const match = (window.location.hash || "").match(/^#artist\/([^/?#]+)/);
    if (!match) return "";
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  function triggerSurpriseArtist() {
    try {
      const list = getCatalogArtists();
      if (!list.length) return;
      const currentId = currentArtistIdFromHash();
      const pool = list.length > 1 ? list.filter((a) => a.artist_id !== currentId) : list;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick && pick.artist_id) {
        window.location.hash = `#artist/${encodeURIComponent(pick.artist_id)}`;
      }
    } catch {}
  }

  function applyGenreJump(genreLabel) {
    try {
      const run = () => {
        try {
          const selectEl = document.querySelector("main select");
          if (selectEl) {
            const targetLower = genreLabel.toLowerCase();
            const opt = [...selectEl.options].find(
              (o) =>
                o.textContent.trim().toLowerCase() === targetLower ||
                o.value.trim().toLowerCase() === targetLower,
            );
            if (opt) {
              selectEl.value = opt.value;
              selectEl.dispatchEvent(new Event("change", { bubbles: true }));
              return;
            }
          }
          const searchEl = document.querySelector('main input[type="search"], main label input');
          if (searchEl) {
            searchEl.value = genreLabel;
            searchEl.dispatchEvent(new Event("input", { bubbles: true }));
          }
        } catch {}
      };
      if ((window.location.hash || "#discover").startsWith("#artist/")) {
        window.location.hash = "#discover";
        setTimeout(run, 80);
      } else {
        run();
      }
    } catch {}
  }

  function copyCurrentUrl() {
    try {
      const url = window.location.href;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(url).catch(() => {});
      }
      const toast = document.getElementById("share-toast");
      if (toast) {
        toast.textContent = "Link copied to clipboard";
        toast.hidden = false;
        setTimeout(() => {
          try {
            toast.hidden = true;
          } catch {}
        }, 2000);
      }
    } catch {}
  }

  function buildItems(rawQuery, tab) {
    const q = String(rawQuery || "").trim().toLowerCase();
    const list = getCatalogArtists();
    const savedSet = getSavedIds();
    const items = [];

    if (tab === "shortcuts") {
      for (const sc of SHORTCUTS) {
        const hay = `${sc.keys} ${sc.label} ${sc.desc}`;
        if (!q || fuzzyScore(hay, q) > 0) {
          items.push({
            kind: "shortcut",
            section: "Keyboard Shortcuts",
            title: sc.label,
            subtitle: sc.desc,
            badge: sc.keys,
            interactive: false,
          });
        }
      }
      return items;
    }

    if ((tab === "all" && !q) || (tab === "all" && q)) {
      const actions = [
        {
          id: "surprise",
          title: "Surprise Me with an Artist",
          subtitle: "Jump straight to a random profile in the archive",
          badge: "Random",
          icon: "dice",
          run: () => triggerSurpriseArtist(),
        },
        {
          id: "discover",
          title: "Go to Discover",
          subtitle: "Browse the full EDM Universe directory",
          badge: "View",
          icon: "compass",
          run: () => {
            window.location.hash = "#discover";
          },
        },
        {
          id: "favorites",
          title: "Go to Favorites",
          subtitle:
            savedSet.size > 0
              ? `${savedSet.size} saved ${savedSet.size === 1 ? "artist" : "artists"}`
              : "View your saved artists",
          badge: savedSet.size > 0 ? String(savedSet.size) : "Saved",
          icon: "heart",
          run: () => {
            window.location.hash = "#favorites";
          },
        },
        {
          id: "copy-link",
          title: "Copy Current Link",
          subtitle: "Copy this view or artist profile URL",
          badge: "Share",
          icon: "link",
          run: () => copyCurrentUrl(),
        },
        {
          id: "shortcuts",
          title: "Keyboard Shortcuts Guide",
          subtitle: "View navigation and search shortcuts",
          badge: "?",
          icon: "kbd",
          run: () => {
            setTab("shortcuts");
            return false;
          },
        },
      ];

      for (const act of actions) {
        const score = q ? fuzzyScore(`${act.title} ${act.subtitle}`, q) : 10;
        if (score > 0 && (!q || score >= 40)) {
          items.push({
            kind: "action",
            section: "Quick Actions",
            title: act.title,
            subtitle: act.subtitle,
            badge: act.badge,
            icon: act.icon,
            score,
            interactive: true,
            run: act.run,
          });
        }
      }
    }

    if (tab === "all" && !q) {
      const recentIds = getRecentArtistIds();
      if (recentIds.length > 0 && list.length > 0) {
        const byId = new Map(list.map((a) => [a.artist_id, a]));
        for (const rid of recentIds.slice(0, 4)) {
          const artist = byId.get(rid);
          if (!artist) continue;
          const genres = getArtistGenres(artist).slice(0, 2).join(" · ");
          items.push({
            kind: "artist",
            section: "Recently Viewed",
            title: artist.name,
            subtitle: genres || "Artist profile",
            badge: savedSet.has(artist.artist_id) ? "♥ Saved" : "Recent",
            icon: "clock",
            interactive: true,
            run: () => {
              window.location.hash = `#artist/${encodeURIComponent(artist.artist_id)}`;
            },
          });
        }
      }
    }

    if (tab === "all" || tab === "artists") {
      const matchedArtists = [];
      for (const artist of list) {
        const aliases = Array.isArray(artist.aliases) ? artist.aliases.join(" ") : "";
        const genresList = getArtistGenres(artist);
        const hay = `${artist.name} ${aliases} ${genresList.join(" ")}`;
        const score = q
          ? Math.max(
              fuzzyScore(artist.name, q) + 12,
              fuzzyScore(aliases, q),
              fuzzyScore(genresList.join(" "), q) - 10,
            )
          : 1;
        if (!q || score > 20) {
          matchedArtists.push({ artist, genresList, score });
        }
      }
      if (q) {
        matchedArtists.sort((a, b) => b.score - a.score || a.artist.name.localeCompare(b.artist.name));
      }
      const limit = tab === "artists" ? MAX_RESULTS : q ? 10 : 8;
      for (const entry of matchedArtists.slice(0, limit)) {
        const { artist, genresList } = entry;
        items.push({
          kind: "artist",
          section: "Artists",
          title: artist.name,
          subtitle: genresList.slice(0, 3).join(" · ") || "EDM Universe artist",
          badge: savedSet.has(artist.artist_id) ? "♥" : "Artist",
          icon: "artist",
          interactive: true,
          run: () => {
            window.location.hash = `#artist/${encodeURIComponent(artist.artist_id)}`;
          },
        });
      }
    }

    if (tab === "tracks" || (tab === "all" && q.length >= 2)) {
      const matchedTracks = [];
      for (const artist of list) {
        const tracks = getArtistTracks(artist);
        for (const tr of tracks) {
          const score = q
            ? Math.max(fuzzyScore(tr.title, q) + 8, fuzzyScore(`${tr.title} ${artist.name}`, q))
            : 1;
          if (!q || score > 30) {
            matchedTracks.push({ artist, track: tr, score });
          }
        }
      }
      if (q) {
        matchedTracks.sort((a, b) => b.score - a.score);
      }
      const limit = tab === "tracks" ? MAX_RESULTS : 6;
      for (const entry of matchedTracks.slice(0, limit)) {
        const { artist, track } = entry;
        items.push({
          kind: "track",
          section: "Tracks",
          title: track.title,
          subtitle: track.note ? `${artist.name} · ${track.note}` : artist.name,
          badge: "Track",
          icon: "track",
          interactive: true,
          run: () => {
            window.location.hash = `#artist/${encodeURIComponent(artist.artist_id)}`;
          },
        });
      }
    }

    if (tab === "genres" || (tab === "all" && q.length >= 2)) {
      const genres = getUniqueGenres(list);
      const matchedGenres = [];
      for (const g of genres) {
        const score = q ? fuzzyScore(g.label, q) : g.count;
        if (!q || score > 25) {
          matchedGenres.push({ genre: g, score });
        }
      }
      if (q) matchedGenres.sort((a, b) => b.score - a.score);
      const limit = tab === "genres" ? MAX_RESULTS : 5;
      for (const entry of matchedGenres.slice(0, limit)) {
        const { genre } = entry;
        items.push({
          kind: "genre",
          section: "Genres",
          title: genre.label,
          subtitle: `${genre.count} ${genre.count === 1 ? "artist" : "artists"} in catalog`,
          badge: "Filter",
          icon: "genre",
          interactive: true,
          run: () => applyGenreJump(genre.label),
        });
      }
    }

    return items.slice(0, MAX_RESULTS);
  }

  function iconSvg(kind) {
    switch (kind) {
      case "dice":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="8.5" cy="15.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/></svg>`;
      case "compass":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`;
      case "heart":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12Z"/></svg>`;
      case "link":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
      case "kbd":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>`;
      case "clock":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
      case "track":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
      case "genre":
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/></svg>`;
      default:
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>`;
    }
  }

  function renderResults() {
    if (!listEl) return;
    currentItems = buildItems(queryText, activeTab);
    if (selectedIndex >= currentItems.length) selectedIndex = Math.max(0, currentItems.length - 1);

    if (countEl) {
      countEl.textContent = `${currentItems.length} ${currentItems.length === 1 ? "result" : "results"}`;
    }

    if (!currentItems.length) {
      listEl.innerHTML = `<div class="edm-cmd-empty">No matches for “${safeEsc(queryText)}”. Try an artist name, genre, or clear the search.</div>`;
      return;
    }

    let lastSection = "";
    const parts = [];
    currentItems.forEach((item, idx) => {
      if (item.section && item.section !== lastSection) {
        lastSection = item.section;
        parts.push(`<div class="edm-cmd-section-label">${safeEsc(item.section)}</div>`);
      }

      if (!item.interactive) {
        parts.push(`
          <div class="edm-cmd-shortcut-row">
            <div class="edm-cmd-item-copy">
              <div class="edm-cmd-item-title">${safeEsc(item.title)}</div>
              <div class="edm-cmd-item-sub">${safeEsc(item.subtitle)}</div>
            </div>
            <kbd class="edm-cmd-kbd edm-cmd-kbd-lg">${safeEsc(item.badge)}</kbd>
          </div>
        `);
        return;
      }

      const activeClass = idx === selectedIndex ? " is-active" : "";
      const isFav = item.badge === "♥" || item.badge === "♥ Saved";
      parts.push(`
        <button
          type="button"
          class="edm-cmd-item${activeClass}"
          data-cmd-index="${idx}"
          role="option"
          aria-selected="${idx === selectedIndex ? "true" : "false"}"
          tabindex="-1"
        >
          <span class="edm-cmd-item-icon">${iconSvg(item.icon)}</span>
          <span class="edm-cmd-item-copy">
            <span class="edm-cmd-item-title">${safeEsc(item.title)}</span>
            <span class="edm-cmd-item-sub">${safeEsc(item.subtitle)}</span>
          </span>
          <span class="edm-cmd-item-badge${isFav ? " is-fav" : ""}">${safeEsc(item.badge)}</span>
        </button>
      `);
    });

    listEl.innerHTML = parts.join("");
    syncActiveSelection(false);
  }

  function syncActiveSelection(shouldScroll = true) {
    if (!listEl) return;
    const rows = listEl.querySelectorAll(".edm-cmd-item");
    rows.forEach((row) => {
      const idx = Number(row.getAttribute("data-cmd-index"));
      const isActive = idx === selectedIndex;
      row.classList.toggle("is-active", isActive);
      row.setAttribute("aria-selected", isActive ? "true" : "false");
      if (isActive && shouldScroll) {
        try {
          row.scrollIntoView({ block: "nearest" });
        } catch {}
      }
    });
  }

  function setTab(tabId) {
    activeTab = tabId;
    selectedIndex = 0;
    if (backdropEl) {
      backdropEl.querySelectorAll(".edm-cmd-tab").forEach((btn) => {
        const active = btn.getAttribute("data-tab") === activeTab;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
    }
    renderResults();
  }

  function executeItem(index) {
    const item = currentItems[index];
    if (!item || !item.interactive || typeof item.run !== "function") return;
    const result = item.run();
    if (result !== false) {
      closePalette();
    }
  }

  function moveSelection(delta) {
    const interactiveIndices = currentItems
      .map((item, idx) => (item.interactive ? idx : -1))
      .filter((idx) => idx !== -1);
    if (!interactiveIndices.length) return;
    const pos = interactiveIndices.indexOf(selectedIndex);
    const nextPos = pos === -1 ? 0 : (pos + delta + interactiveIndices.length) % interactiveIndices.length;
    selectedIndex = interactiveIndices[nextPos];
    syncActiveSelection(true);
  }

  function openPalette(initialTab = "all") {
    try {
      if (isOpen) {
        setTab(initialTab);
        if (inputEl) inputEl.focus();
        return;
      }

      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      activeTab = initialTab;
      queryText = "";
      selectedIndex = 0;
      isOpen = true;

      const backdrop = document.createElement("div");
      backdrop.id = BACKDROP_ID;
      backdrop.className = "edm-cmd-backdrop";
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.setAttribute("aria-label", "EDM Universe Quick Jump");

      backdrop.innerHTML = `
        <div class="edm-cmd-dialog">
          <div class="edm-cmd-search-row">
            <svg class="edm-cmd-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input
              id="${INPUT_ID}"
              class="edm-cmd-input"
              type="text"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="Jump to artist, track, genre, or command…"
              aria-label="Quick Jump search"
              aria-controls="${LIST_ID}"
            />
            <button type="button" class="edm-cmd-close" data-cmd-close="true" aria-label="Close Quick Jump" tabindex="-1">
              <span>ESC</span>
            </button>
          </div>
          <div class="edm-cmd-tabs" role="tablist" aria-label="Quick Jump categories">
            ${TABS.map(
              (t) => `
                <button
                  type="button"
                  class="edm-cmd-tab${t.id === activeTab ? " is-active" : ""}"
                  data-tab="${t.id}"
                  role="tab"
                  aria-selected="${t.id === activeTab ? "true" : "false"}"
                  tabindex="-1"
                >${safeEsc(t.label)}</button>
              `,
            ).join("")}
          </div>
          <div id="${LIST_ID}" class="edm-cmd-list" role="listbox" aria-label="Quick Jump results"></div>
          <div class="edm-cmd-footer">
            <span class="edm-cmd-footer-hints">
              <span><kbd class="edm-cmd-kbd">↑↓</kbd> Move</span>
              <span><kbd class="edm-cmd-kbd">↵</kbd> Open</span>
              <span><kbd class="edm-cmd-kbd">Esc</kbd> Close</span>
            </span>
            <span class="edm-cmd-count" aria-live="polite"></span>
          </div>
        </div>
      `;

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop || e.target.closest("[data-cmd-close]")) {
          closePalette();
          return;
        }
        const tabBtn = e.target.closest(".edm-cmd-tab");
        if (tabBtn) {
          setTab(tabBtn.getAttribute("data-tab") || "all");
          if (inputEl) inputEl.focus();
          return;
        }
        const itemBtn = e.target.closest(".edm-cmd-item");
        if (itemBtn) {
          const idx = Number(itemBtn.getAttribute("data-cmd-index"));
          executeItem(idx);
        }
      });

      backdrop.addEventListener("mousemove", (e) => {
        const itemBtn = e.target.closest(".edm-cmd-item");
        if (!itemBtn) return;
        const idx = Number(itemBtn.getAttribute("data-cmd-index"));
        if (Number.isFinite(idx) && idx !== selectedIndex) {
          selectedIndex = idx;
          syncActiveSelection(false);
        }
      });

      backdrop.addEventListener("input", (e) => {
        if (e.target && e.target.id === INPUT_ID) {
          queryText = e.target.value;
          selectedIndex = 0;
          if (activeTab === "shortcuts" && queryText.trim()) {
            setTab("all");
          } else {
            renderResults();
          }
        }
      });

      document.body.appendChild(backdrop);
      backdropEl = backdrop;
      inputEl = backdrop.querySelector("#" + INPUT_ID);
      listEl = backdrop.querySelector("#" + LIST_ID);
      countEl = backdrop.querySelector(".edm-cmd-count");

      document.documentElement.classList.add("edm-cmd-scroll-lock");
      renderResults();

      if (prefersReducedMotion()) {
        backdrop.classList.add("is-open");
      } else {
        requestAnimationFrame(() => {
          backdrop.classList.add("is-open");
        });
      }

      if (inputEl) {
        inputEl.focus({ preventScroll: true });
      }
    } catch {
      closePalette();
    }
  }

  function closePalette() {
    if (!isOpen && !backdropEl) return;
    isOpen = false;
    const toRemove = backdropEl;
    backdropEl = null;
    inputEl = null;
    listEl = null;
    countEl = null;
    document.documentElement.classList.remove("edm-cmd-scroll-lock");

    if (toRemove) {
      toRemove.remove();
    }

    if (lastFocusedEl && typeof lastFocusedEl.focus === "function" && lastFocusedEl.isConnected) {
      try {
        lastFocusedEl.focus({ preventScroll: true });
      } catch {}
    }
    lastFocusedEl = null;
  }

  function handleGlobalKeyDown(event) {
    try {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        if (isOpen) closePalette();
        else openPalette("all");
        return;
      }

      if (isOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closePalette();
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          moveSelection(1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          moveSelection(-1);
        } else if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          executeItem(selectedIndex);
        }
        return;
      }

      if (event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target;
        const isTyping =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable);
        if (!isTyping) {
          event.preventDefault();
          openPalette("shortcuts");
        }
      }
    } catch {}
  }

  function updateDockCount() {
    try {
      const el = document.querySelector(`#${DOCK_ID} .edm-cmd-dock-meta`);
      if (!el) return;
      const total = getCatalogArtists().length;
      if (total > 0) {
        el.textContent = `${total} artists ready`;
      }
    } catch {}
  }

  function mountDock() {
    try {
      if (document.getElementById(DOCK_ID)) {
        updateDockCount();
        return;
      }
      const footer = document.querySelector("footer");
      if (!footer || !footer.parentNode) return;

      const dock = document.createElement("div");
      dock.id = DOCK_ID;
      dock.className = "edm-cmd-dock";
      dock.setAttribute("role", "region");
      dock.setAttribute("aria-label", "Quick Discovery Tools");

      dock.innerHTML = `
        <div class="edm-cmd-dock-actions">
          <button type="button" class="edm-cmd-dock-btn edm-cmd-dock-btn-primary" data-cmd-open="all" tabindex="-1">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <span>Quick Jump</span>
            <kbd class="edm-cmd-kbd">${safeEsc(KBD_LABEL)}</kbd>
          </button>
          <button type="button" class="edm-cmd-dock-btn" data-cmd-surprise="true" tabindex="-1">
            ${iconSvg("dice")}
            <span>Surprise Me</span>
          </button>
          <button type="button" class="edm-cmd-dock-btn" data-cmd-open="shortcuts" tabindex="-1">
            ${iconSvg("kbd")}
            <span>Shortcuts</span>
            <kbd class="edm-cmd-kbd">?</kbd>
          </button>
        </div>
        <span class="edm-cmd-dock-meta">Instant archive nav</span>
      `;

      dock.addEventListener("click", (e) => {
        const openBtn = e.target.closest("[data-cmd-open]");
        if (openBtn) {
          openPalette(openBtn.getAttribute("data-cmd-open") || "all");
          return;
        }
        if (e.target.closest("[data-cmd-surprise]")) {
          triggerSurpriseArtist();
        }
      });

      footer.parentNode.insertBefore(dock, footer);
      updateDockCount();
    } catch {}
  }

  function init() {
    mountDock();
    document.addEventListener("keydown", handleGlobalKeyDown, true);
    window.addEventListener("hashchange", () => {
      if (isOpen) closePalette();
      updateDockCount();
    });
    const observer = new MutationObserver(() => {
      updateDockCount();
    });
    const mainEl = document.querySelector("main");
    if (mainEl) {
      observer.observe(mainEl, { childList: true });
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Self-contained Keyboard Shortcuts Help Extension Module
  // Enhances the command palette / discovery dock with structured keyboard shortcut guide views.
  
  function initKeyboardHelpExtension() {
    try {
      // Listen for custom requests or enhance the shortcut tab view in the command palette
      document.addEventListener("keydown", (e) => {
        try {
          if (e.key === "?" && !e.metaKey && !e.ctrlKey && !e.altKey) {
            const target = e.target;
            const isTyping =
              target &&
              (target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.tagName === "SELECT" ||
                target.isContentEditable);
            if (!isTyping) {
              // Ensure we target the shortcuts tab if the command palette module is loaded
              const shortcutTabBtn = document.querySelector('.edm-cmd-tab[data-tab="shortcuts"]');
              if (shortcutTabBtn && typeof shortcutTabBtn.click === "function") {
                // If palette is closed, the main palette module handles "?" to open shortcuts tab.
                // This extension ensures extra visual polish and helper affordances if needed.
              }
            }
          }
        } catch {}
      }, true);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    initKeyboardHelpExtension();
  } else {
    window.addEventListener("DOMContentLoaded", initKeyboardHelpExtension, { once: true });
  }
})();

(() => {
  const ENHANCED_ATTR = "data-edm-stream-enhanced";
  const STREAM_BTN_CLASS = "edm-stream-btn";
  const STREAM_ROW_CLASS = "edm-stream-row";
  const STREAM_SEP_CLASS = "edm-stream-sep";
  const STREAM_SR_CLASS = "edm-stream-sr";
  const PROFILE_HASH_RE = /^#artist\//;
  const ARROW_GLYPH_RE = /[\u2190-\u21FF\u2794-\u27BF]+/g;
  const LEAD_VERB_RE = /^(?:listen|play|stream|open|view|hear)\s+(?:on|in|at)\s+/i;
  const TRAIL_NOUN_RE = /\s+(?:music\s+)?(?:link|page|profile)$/i;
  const SEP_ONLY_RE = /^[\s\u00B7\u2022|,;/\u2013\u2014-]+$/;

  const PLATFORMS = [
    {
      id: "spotify",
      name: "Spotify",
      labelRe: /^spotify$/i,
      hostRe: /(?:^|\.)spotify\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.5"/><path d="M7.6 9.8c2.9-.85 6.4-.65 9.1.75"/><path d="M8.3 12.9c2.4-.7 5.2-.52 7.4.62"/><path d="M9.1 15.85c1.85-.5 4-.36 5.65.48"/></svg>',
    },
    {
      id: "youtube-music",
      name: "YouTube Music",
      labelRe: /^(?:youtube\s*music|yt\s*music)$/i,
      hostRe: /^music\.youtube\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.2"/><polygon points="10.6 9.6 14.8 12 10.6 14.4" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: "youtube",
      name: "YouTube",
      labelRe: /^youtube$/i,
      hostRe: /(?:^|\.)youtube\.com$|^youtu\.be$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><polygon points="10.2 9.1 15.2 12 10.2 14.9" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: "soundcloud",
      name: "SoundCloud",
      labelRe: /^soundcloud$/i,
      hostRe: /(?:^|\.)soundcloud\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 14.5v2"/><path d="M6 12v4.5"/><path d="M9 10.5v6"/><path d="M12 16.5h6.6a2.9 2.9 0 0 0 .35-5.78A4.8 4.8 0 0 0 12 8.7V16.5Z"/></svg>',
    },
    {
      id: "apple-music",
      name: "Apple Music",
      labelRe: /^apple\s*music$/i,
      hostRe: /^(?:music|itunes)\.apple\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9.5 17.5V6.6l9-2v10.9"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="16" cy="15.5" r="2.5"/></svg>',
    },
    {
      id: "bandcamp",
      name: "Bandcamp",
      labelRe: /^bandcamp$/i,
      hostRe: /(?:^|\.)bandcamp\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M2.5 17 7.6 7h13.9l-5.1 10H2.5Z"/></svg>',
    },
    {
      id: "tidal",
      name: "Tidal",
      labelRe: /^tidal$/i,
      hostRe: /(?:^|\.)tidal\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M5.5 7 8 9.5 5.5 12 3 9.5Zm6.5 0 2.5 2.5L12 12 9.5 9.5Zm6.5 0L21 9.5 18.5 12 16 9.5ZM12 13.5l2.5 2.5L12 18.5 9.5 16Z"/></svg>',
    },
    {
      id: "deezer",
      name: "Deezer",
      labelRe: /^deezer$/i,
      hostRe: /(?:^|\.)deezer\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><rect x="3" y="15.5" width="3.5" height="3" rx="0.6"/><rect x="7.8" y="12.5" width="3.5" height="6" rx="0.6"/><rect x="12.6" y="9.5" width="3.5" height="9" rx="0.6"/><rect x="17.4" y="6" width="3.5" height="12.5" rx="0.6"/></svg>',
    },
    {
      id: "beatport",
      name: "Beatport",
      labelRe: /^beatport$/i,
      hostRe: /(?:^|\.)beatport\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8.5 4.5v10.2"/><circle cx="12.2" cy="14.7" r="4.5"/><path d="M16.7 10.6c-.4-1.6-1.4-2.8-2.9-3.5"/></svg>',
    },
    {
      id: "audiomack",
      name: "Audiomack",
      labelRe: /^audiomack$/i,
      hostRe: /(?:^|\.)audiomack\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 14h2.2l1.8-5.5L8.7 18l2.6-12 2.5 10.5 2-4.5h2.1l1.5 2h2.1"/></svg>',
    },
    {
      id: "mixcloud",
      name: "Mixcloud",
      labelRe: /^mixcloud$/i,
      hostRe: /(?:^|\.)mixcloud\.com$/i,
      svg: '<svg class="edm-stream-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 16.5V8l4.5 5L12 8v8.5"/><path d="M15.5 16.5a2.8 2.8 0 1 1 1-5.4 3.4 3.4 0 0 1 4.5 2.9 2.5 2.5 0 0 1-2.5 2.5Z"/></svg>',
    },
  ];

  function parsePlatform(anchor) {
    if (!anchor || anchor.getAttribute(ENHANCED_ATTR) === "1") return null;
    if (anchor.closest("#reading, #sources, .edm-stream-skip")) return null;

    const href = anchor.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(href)) return null;

    let hostname = "";
    try {
      hostname = new URL(href).hostname.toLowerCase();
    } catch {
      return null;
    }

    const rawText = (anchor.textContent || "").trim();
    if (!rawText || rawText.length > 42) return null;

    const cleaned = rawText
      .replace(ARROW_GLYPH_RE, "")
      .replace(LEAD_VERB_RE, "")
      .replace(TRAIL_NOUN_RE, "")
      .trim();
    if (!cleaned || cleaned.length > 24) return null;

    for (const platform of PLATFORMS) {
      if (platform.labelRe.test(cleaned) && platform.hostRe.test(hostname)) {
        return { platform, rawText };
      }
    }
    return null;
  }

  function enhanceLink(anchor, platform, rawText) {
    const existingAria = anchor.getAttribute("aria-label");
    if (!existingAria) {
      anchor.setAttribute("aria-label", rawText);
    }
    if (!anchor.getAttribute("title")) {
      anchor.setAttribute("title", rawText);
    }

    const srSpan = document.createElement("span");
    srSpan.className = STREAM_SR_CLASS;
    srSpan.textContent = rawText;

    anchor.innerHTML = platform.svg;
    anchor.appendChild(srSpan);
    anchor.classList.add(STREAM_BTN_CLASS);
    anchor.setAttribute("data-platform", platform.id);
    anchor.setAttribute(ENHANCED_ATTR, "1");
  }

  function layoutPureLinkRow(parent) {
    if (!parent || parent.classList.contains(STREAM_ROW_CLASS)) return;

    let enhancedCount = 0;
    const nodes = Array.from(parent.childNodes);
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (!SEP_ONLY_RE.test(node.textContent || "")) return;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches(`a.${STREAM_BTN_CLASS}`)) {
          enhancedCount++;
        } else if (node.classList.contains(STREAM_SEP_CLASS)) {
          continue;
        } else {
          return;
        }
      }
    }

    if (enhancedCount < 1) return;

    parent.classList.add(STREAM_ROW_CLASS);
    for (const node of nodes) {
      if (
        node.nodeType === Node.TEXT_NODE &&
        (node.textContent || "").trim().length > 0 &&
        SEP_ONLY_RE.test(node.textContent || "")
      ) {
        const sep = document.createElement("span");
        sep.className = STREAM_SEP_CLASS;
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = node.textContent;
        parent.replaceChild(sep, node);
      }
    }
  }

  let scheduled = false;
  let running = false;

  function scanAndEnhance() {
    scheduled = false;
    if (running) return;
    if (!PROFILE_HASH_RE.test(window.location.hash || "")) return;

    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    running = true;
    try {
      const candidates = mainEl.querySelectorAll(
        `a[href^="http"]:not([${ENHANCED_ATTR}="1"])`,
      );
      if (!candidates.length) return;

      const touchedParents = new Set();
      for (const anchor of candidates) {
        const match = parsePlatform(anchor);
        if (!match) continue;
        enhanceLink(anchor, match.platform, match.rawText);
        if (anchor.parentElement) touchedParents.add(anchor.parentElement);
      }

      for (const parent of touchedParents) {
        layoutPureLinkRow(parent);
      }
    } catch {
      // Fail silently to keep profile views resilient
    } finally {
      running = false;
    }
  }

  function scheduleScan() {
    if (scheduled) return;
    if (!PROFILE_HASH_RE.test(window.location.hash || "")) return;
    scheduled = true;
    requestAnimationFrame(scanAndEnhance);
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => {
          if (!running) scheduleScan();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }
      window.addEventListener("hashchange", scheduleScan);
      scheduleScan();
    } catch {
      // Ignore initialization errors
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Self-contained Roadmap Backlog Module: Header Brand Logo & Wordmark Visual Prominence Scale
  // Increases header brand logo and "EDM UNIVERSE" wordmark size for clear desktop visual prominence
  // while ensuring clean alignment without overflow on 320px mobile viewports.

  const ENHANCED_MARK = "data-edm-brand-scale";
  const LOGO_DESKTOP_WIDTH = "44";
  const LOGO_MOBILE_WIDTH = "36";

  function upgradeBrandHeader() {
    try {
      const brandLink = document.querySelector("header > a.brand");
      if (!brandLink || brandLink.getAttribute(ENHANCED_MARK) === "1") return;

      const img = brandLink.querySelector("img");
      if (img) {
        img.setAttribute("width", LOGO_DESKTOP_WIDTH);
        img.setAttribute("height", LOGO_DESKTOP_WIDTH);
        img.style.width = LOGO_DESKTOP_WIDTH + "px";
        img.style.height = LOGO_DESKTOP_WIDTH + "px";
      }

      brandLink.setAttribute(ENHANCED_MARK, "1");
    } catch {}
  }

  function init() {
    try {
      upgradeBrandHeader();
      const observer = new MutationObserver(() => {
        upgradeBrandHeader();
      });
      const headerEl = document.querySelector("header");
      if (headerEl) {
        observer.observe(headerEl, { childList: true, subtree: true });
      }
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const STORAGE_KEY = "edm-universe:recently-viewed:v1";
  const STRIP_ID = "edm-recently-viewed";
  const MAX_ITEMS = 8;
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const SLUG_SAFE_RE = /^[a-z0-9-]+$/;

  let lastRecordedSlug = "";
  let recordTimer = 0;
  let stripEl = null;
  let trackEl = null;
  let countEl = null;

  function readHistory() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            SLUG_SAFE_RE.test(item.id) &&
            typeof item.name === "string" &&
            item.name.trim().length > 0 &&
            typeof item.ts === "number" &&
            Number.isFinite(item.ts),
        )
        .slice(0, MAX_ITEMS);
    } catch {
      return [];
    }
  }

  function writeHistory(items) {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(items.slice(0, MAX_ITEMS)),
      );
    } catch {
      // Ignore quota or private-browsing storage errors
    }
  }

  function clearHistory() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    lastRecordedSlug = "";
    renderStrip();
  }

  function formatMonogram(name) {
    const words = String(name || "")
      .trim()
      .split(/\s+/)
      .filter((w) => /[A-Za-z0-9]/.test(w.charAt(0)));
    if (words.length >= 2) {
      return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }
    if (words.length === 1) {
      return words[0].slice(0, 2).toUpperCase();
    }
    return "ED";
  }

  function pickGenreTheme(genre) {
    const g = String(genre || "").toLowerCase();
    if (/melodic/.test(g)) return "melodic";
    if (/riddim|metalstep|heavy|dubstep/.test(g)) return "heavy";
    if (/future bass|future funk|funk|soul/.test(g)) return "future";
    if (/trance|progressive/.test(g)) return "trance";
    if (/drum|dnb|bass/.test(g)) return "dnb";
    if (/house|techno|disco|electro/.test(g)) return "house";
    return "default";
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "Now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin + "m";
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + "h";
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return diffDay + "d";
    return "";
  }

  function getCurrentArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function extractHeroGenre(heroEl) {
    if (!heroEl) return "";
    const eyebrow = heroEl.querySelector("b");
    const raw = (eyebrow?.textContent || "").trim();
    if (!raw || raw.length > 44) return "";
    // Keep only the concise primary genre label when separated by middots/slashes
    const primary = raw.split(/\s*[\u00B7|]\s*/)[0].trim();
    return primary.length <= 28 ? primary : primary.slice(0, 28);
  }

  function recordCurrentArtist() {
    try {
      const slug = getCurrentArtistSlug();
      if (!slug || slug === lastRecordedSlug) return;

      const mainEl = document.querySelector("main");
      const heroEl = mainEl?.querySelector(".hero");
      const heartBtn = heroEl?.querySelector(".heart[data-id]");
      if (!heroEl || !heartBtn) return;

      // Guarantee the rendered hero matches the route hash (avoids stale transition reads)
      if ((heartBtn.getAttribute("data-id") || "").toLowerCase() !== slug) {
        return;
      }

      const heading = heroEl.querySelector("h1");
      const name = (heading?.textContent || "").trim();
      if (!name || name.length > 80) return;

      const genre = extractHeroGenre(heroEl);
      const next = [
        {
          id: slug,
          name,
          genre,
          theme: pickGenreTheme(genre),
          ts: Date.now(),
        },
        ...readHistory().filter((item) => item.id !== slug),
      ].slice(0, MAX_ITEMS);

      lastRecordedSlug = slug;
      writeHistory(next);
      renderStrip();
    } catch {
      // Fail silently
    }
  }

  function scheduleRecord() {
    const slug = getCurrentArtistSlug();
    if (!slug) {
      lastRecordedSlug = "";
      renderStrip();
      return;
    }
    if (slug === lastRecordedSlug) return;
    if (recordTimer) window.clearTimeout(recordTimer);
    recordTimer = window.setTimeout(() => {
      recordTimer = 0;
      recordCurrentArtist();
    }, 80);
  }

  function ensureStripMounted() {
    if (stripEl && stripEl.isConnected) return true;
    const existing = document.getElementById(STRIP_ID);
    if (existing) {
      stripEl = existing;
      trackEl = existing.querySelector(".edm-rv-track");
      countEl = existing.querySelector(".edm-rv-count");
      return Boolean(trackEl);
    }

    const anchor =
      document.getElementById("edm-cmd-dock") ||
      document.querySelector("footer");
    if (!anchor || !anchor.parentNode) return false;

    const section = document.createElement("section");
    section.id = STRIP_ID;
    section.className = "edm-rv-strip";
    section.setAttribute("aria-label", "Recently viewed artists");
    section.hidden = true;

    const header = document.createElement("div");
    header.className = "edm-rv-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "edm-rv-title-wrap";

    const eyebrow = document.createElement("span");
    eyebrow.className = "edm-rv-eyebrow";
    eyebrow.textContent = "Recently Viewed";

    const count = document.createElement("span");
    count.className = "edm-rv-count";

    titleWrap.appendChild(eyebrow);
    titleWrap.appendChild(count);

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "edm-rv-clear";
    clearBtn.setAttribute("tabindex", "-1");
    clearBtn.setAttribute("aria-label", "Clear recently viewed artists");
    clearBtn.textContent = "Clear";
    clearBtn.addEventListener("click", clearHistory);

    header.appendChild(titleWrap);
    header.appendChild(clearBtn);

    const track = document.createElement("div");
    track.className = "edm-rv-track";

    section.appendChild(header);
    section.appendChild(track);

    anchor.parentNode.insertBefore(section, anchor);
    stripEl = section;
    trackEl = track;
    countEl = count;
    return true;
  }

  function buildChip(item) {
    const link = document.createElement("a");
    link.className = "edm-rv-chip";
    link.href = "#artist/" + encodeURIComponent(item.id);
    link.setAttribute("tabindex", "-1");
    link.setAttribute(
      "aria-label",
      item.genre
        ? `Jump back to ${item.name}, ${item.genre}`
        : `Jump back to ${item.name}`,
    );

    const avatar = document.createElement("span");
    avatar.className = "edm-rv-avatar";
    avatar.setAttribute("data-theme", item.theme || pickGenreTheme(item.genre));
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = formatMonogram(item.name);

    const body = document.createElement("span");
    body.className = "edm-rv-body";

    const name = document.createElement("span");
    name.className = "edm-rv-name";
    name.textContent = item.name;

    const meta = document.createElement("span");
    meta.className = "edm-rv-meta";
    const rel = formatRelativeTime(item.ts);
    const labelParts = [];
    if (item.genre) labelParts.push(item.genre);
    if (rel) labelParts.push(rel);
    meta.textContent = labelParts.length ? labelParts.join(" · ") : "Profile";

    body.appendChild(name);
    body.appendChild(meta);

    link.appendChild(avatar);
    link.appendChild(body);
    return link;
  }

  function renderStrip() {
    try {
      if (!ensureStripMounted()) return;
      const currentSlug = getCurrentArtistSlug();
      const all = readHistory();
      const visible = currentSlug
        ? all.filter((item) => item.id !== currentSlug)
        : all;

      if (!visible.length) {
        stripEl.hidden = true;
        trackEl.textContent = "";
        return;
      }

      const frag = document.createDocumentFragment();
      for (const item of visible) {
        frag.appendChild(buildChip(item));
      }
      trackEl.textContent = "";
      trackEl.appendChild(frag);
      if (countEl) {
        countEl.textContent = String(visible.length);
      }
      stripEl.hidden = false;
    } catch {
      // Fail silently
    }
  }

  function init() {
    try {
      renderStrip();
      scheduleRecord();

      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => {
          if (!getCurrentArtistSlug()) return;
          if (getCurrentArtistSlug() === lastRecordedSlug) return;
          scheduleRecord();
        });
        observer.observe(mainEl, { childList: true });
      }

      window.addEventListener("hashchange", () => {
        if (getCurrentArtistSlug() !== lastRecordedSlug) {
          lastRecordedSlug = "";
        }
        renderStrip();
        scheduleRecord();
      });

      window.addEventListener("storage", (event) => {
        if (event.key === STORAGE_KEY || event.key === null) {
          renderStrip();
        }
      });
    } catch {
      // Ignore initialization errors
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Self-contained Roadmap Backlog Module:
  // Artist Profile 4-Card Section Navigation Hub (Music, Deep Dive, Timeline, Explore)
  // with Acid-Lime Active Glow, Scroll-Spy, and Centered "Full profile" Toggle Pill.

  const HUB_ID = "edm-profile-hub";
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const CHAPTER_ID_RE = /^chapter-\d+$/;
  const STOP_IDS = new Set([
    HUB_ID,
    "tracks",
    "reading",
    "timeline",
    "related",
    "explore",
    "sources",
    "edm-recently-viewed",
    "edm-cmd-dock",
  ]);
  const HIDDEN_CLASS = "edm-ph-hidden";
  const FOCUS_IN_CLASS = "edm-ph-focus-in";
  const TARGET_CLASS = "edm-ph-target";

  const ICONS = {
    music:
      '<svg class="edm-ph-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    deepdive:
      '<svg class="edm-ph-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    timeline:
      '<svg class="edm-ph-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    explore:
      '<svg class="edm-ph-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/></svg>',
    layers:
      '<svg class="edm-ph-pill-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  };

  let currentSlug = "";
  let sections = [];
  let activeId = "";
  let focusedMode = false;
  let spyObserver = null;
  let spyLockedUntil = 0;
  let mountScheduled = false;
  let isBuilding = false;
  let hubEl = null;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  function isProtectedNode(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (
      el.id === HUB_ID ||
      el.id === "contents" ||
      el.id === "sources" ||
      el.classList.contains("hero") ||
      el.classList.contains("contents") ||
      el.classList.contains("edm-vibe-picker-module") ||
      el.tagName === "FOOTER" ||
      el.tagName === "ASIDE"
    ) {
      return true;
    }
    if (el.querySelector(".hero, .contents, #" + HUB_ID)) return true;
    return false;
  }

  function collectSectionNodes(marker, claimed) {
    if (!marker) return [];
    const safePush = (node, list) => {
      if (!node || claimed.has(node) || isProtectedNode(node)) return false;
      list.push(node);
      return true;
    };

    // Case 1: Dedicated semantic section container
    if (
      marker.tagName === "SECTION" &&
      !isProtectedNode(marker) &&
      !claimed.has(marker)
    ) {
      return [marker];
    }

    // Case 2: Heading or anchor inside a clean dedicated <section>
    const parentSection = marker.closest("section");
    if (
      parentSection &&
      parentSection !== document.querySelector("main") &&
      !isProtectedNode(parentSection) &&
      !claimed.has(parentSection)
    ) {
      const majorHeadings = parentSection.querySelectorAll("h2");
      if (majorHeadings.length <= 1) {
        return [parentSection];
      }
    }

    // Case 3: Flat heading + sibling content blocks
    const nodes = [];
    if (!safePush(marker, nodes)) return [];
    let sibling = marker.nextElementSibling;
    while (sibling) {
      if (
        isProtectedNode(sibling) ||
        claimed.has(sibling) ||
        sibling.tagName === "H2" ||
        sibling.tagName === "SECTION" ||
        STOP_IDS.has(sibling.id)
      ) {
        break;
      }
      nodes.push(sibling);
      sibling = sibling.nextElementSibling;
    }
    return nodes;
  }

  function findHeadingByPattern(mainEl, regex, excluded) {
    const headings = mainEl.querySelectorAll("h2, h3");
    for (const h of headings) {
      if (h.closest(".hero, .contents, #" + HUB_ID + ", #reading, #sources")) {
        continue;
      }
      if (excluded && excluded.has(h)) continue;
      const text = (h.textContent || "").trim();
      if (regex.test(text)) return h;
    }
    return null;
  }

  function countTracks(nodes) {
    const ids = new Set();
    let listItems = 0;
    for (const node of nodes) {
      if (node.id && node.id.startsWith("track-")) ids.add(node.id);
      for (const el of node.querySelectorAll('[id^="track-"]')) {
        ids.add(el.id);
      }
      if (ids.size === 0) {
        listItems += node.querySelectorAll("li, article").length;
      }
    }
    return ids.size || listItems;
  }

  function countChapters(nodes) {
    const ids = new Set();
    let subheadings = 0;
    for (const node of nodes) {
      if (node.id && CHAPTER_ID_RE.test(node.id)) ids.add(node.id);
      for (const el of node.querySelectorAll('[id^="chapter-"]')) {
        if (CHAPTER_ID_RE.test(el.id)) ids.add(el.id);
      }
      if (ids.size === 0) {
        subheadings += node.querySelectorAll("h3").length;
      }
    }
    return ids.size || subheadings;
  }

  function countMilestones(nodes) {
    let total = 0;
    for (const node of nodes) {
      const items = node.querySelectorAll(
        "li, dt, article, .timeline-item, .milestone",
      );
      total += items.length;
    }
    return total;
  }

  function countRelated(nodes, slug) {
    const seen = new Set();
    for (const node of nodes) {
      for (const a of node.querySelectorAll('a[href^="#artist/"]')) {
        const match = (a.getAttribute("href") || "").match(ARTIST_HASH_RE);
        if (!match) continue;
        const targetSlug = match[1].toLowerCase();
        if (targetSlug !== slug) seen.add(targetSlug);
      }
    }
    return seen.size;
  }

  function formatCountLabel(id, count) {
    if (id === "music") {
      if (count <= 0) return "Tracks";
      return count === 1 ? "1 track" : count + " tracks";
    }
    if (id === "deepdive") {
      if (count <= 0) return "Chapters";
      return count === 1 ? "1 chapter" : count + " chapters";
    }
    if (id === "timeline") {
      if (count <= 0) return "History";
      return count === 1 ? "1 milestone" : count + " milestones";
    }
    if (count <= 0) return "Related";
    return count === 1 ? "1 artist" : count + " artists";
  }

  function discoverSections(mainEl, slug) {
    const claimed = new Set();
    const found = [];

    const register = (id, title, marker, countFn) => {
      if (!marker) return;
      const nodes = collectSectionNodes(marker, claimed);
      if (!nodes.length) return;
      for (const n of nodes) claimed.add(n);
      const count = countFn(nodes);
      const target = nodes[0];
      target.classList.add(TARGET_CLASS);
      found.push({
        id,
        title,
        target,
        nodes,
        count,
        subtitle: formatCountLabel(id, count),
      });
    };

    // 1. Music / Tracks
    const tracksMarker =
      mainEl.querySelector("#tracks") ||
      mainEl.querySelector('[id^="track-"]')?.closest("section") ||
      findHeadingByPattern(mainEl, /^(tracks?|music|listen|discography|start here)\b/i);
    register("music", "Music", tracksMarker, countTracks);

    // 2. Deep Dive / Reading
    const readingMarker =
      mainEl.querySelector("#reading") ||
      mainEl.querySelector("#chapter-0")?.closest("section") ||
      findHeadingByPattern(mainEl, /^(deep\s*dive|story|bio|biography|profile)\b/i);
    register("deepdive", "Deep Dive", readingMarker, countChapters);

    // 3. Timeline
    const timelineMarker =
      mainEl.querySelector("#timeline") ||
      findHeadingByPattern(mainEl, /^(timeline|milestones?|career|history)\b/i);
    register("timeline", "Timeline", timelineMarker, countMilestones);

    // 4. Explore / Related artists
    const exploreMarker =
      mainEl.querySelector("#related, #explore") ||
      findHeadingByPattern(mainEl, /^(related(\s+artists)?|explore|similar)\b/i);
    register("explore", "Explore", exploreMarker, (nodes) =>
      countRelated(nodes, slug),
    );

    return found;
  }

  function disconnectSpy() {
    if (spyObserver) {
      spyObserver.disconnect();
      spyObserver = null;
    }
  }

  function clearFocusHiding() {
    for (const s of sections) {
      for (const node of s.nodes) {
        node.classList.remove(HIDDEN_CLASS, FOCUS_IN_CLASS);
      }
    }
  }

  function applyVisibility() {
    for (const s of sections) {
      const isSelected = !focusedMode || s.id === activeId;
      for (const node of s.nodes) {
        if (isSelected) {
          const wasHidden = node.classList.contains(HIDDEN_CLASS);
          node.classList.remove(HIDDEN_CLASS);
          if (focusedMode && wasHidden && !prefersReducedMotion()) {
            node.classList.remove(FOCUS_IN_CLASS);
            void node.offsetWidth;
            node.classList.add(FOCUS_IN_CLASS);
          }
        } else {
          node.classList.add(HIDDEN_CLASS);
          node.classList.remove(FOCUS_IN_CLASS);
        }
      }
    }
  }

  function syncHubUI() {
    if (!hubEl) return;
    const cards = hubEl.querySelectorAll(".edm-ph-card");
    for (const card of cards) {
      const isActive = card.dataset.section === activeId;
      card.classList.toggle("is-active", isActive);
      card.setAttribute("aria-pressed", isActive ? "true" : "false");
    }
    const pill = hubEl.querySelector(".edm-ph-full-pill");
    if (pill) {
      const fullOn = !focusedMode;
      pill.classList.toggle("is-active", fullOn);
      pill.setAttribute("aria-pressed", fullOn ? "true" : "false");
      pill.setAttribute(
        "title",
        fullOn
          ? "Focus on the selected section only"
          : "Show all profile sections at once",
      );
      const label = pill.querySelector(".edm-ph-pill-label");
      if (label) {
        label.textContent = fullOn ? "Full profile" : "Show full profile";
      }
    }
  }

  function selectSection(id) {
    const entry = sections.find((s) => s.id === id);
    if (!entry) return;
    activeId = id;
    spyLockedUntil = Date.now() + 700;
    applyVisibility();
    syncHubUI();

    try {
      if (focusedMode) {
        const anchor = hubEl || entry.target;
        const rect = anchor.getBoundingClientRect();
        if (rect.top < 0 || rect.top > window.innerHeight * 0.45) {
          anchor.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "start",
          });
        }
      } else {
        entry.target.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      }
    } catch {
      // Ignore scroll errors on unsupported environments
    }
  }

  function toggleFullProfile() {
    focusedMode = !focusedMode;
    if (!activeId && sections.length) activeId = sections[0].id;
    applyVisibility();
    syncHubUI();
    if (!focusedMode) {
      startScrollSpy();
    } else {
      disconnectSpy();
    }
  }

  function startScrollSpy() {
    disconnectSpy();
    if (focusedMode || !sections.length || !("IntersectionObserver" in window)) {
      return;
    }
    try {
      const map = new Map();
      for (const s of sections) {
        map.set(s.target, s.id);
      }
      spyObserver = new IntersectionObserver(
        (entries) => {
          if (focusedMode || Date.now() < spyLockedUntil) return;
          let best = null;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            if (!best || entry.boundingClientRect.top < best.boundingClientRect.top) {
              best = entry;
            }
          }
          if (best) {
            const nextId = map.get(best.target);
            if (nextId && nextId !== activeId) {
              activeId = nextId;
              syncHubUI();
            }
          }
        },
        {
          rootMargin: "-14% 0px -58% 0px",
          threshold: [0, 0.15, 0.4],
        },
      );
      for (const s of sections) {
        spyObserver.observe(s.target);
      }
    } catch {
      // Fail silently
    }
  }

  function buildHubElement(items) {
    const nav = document.createElement("nav");
    nav.id = HUB_ID;
    nav.className = "edm-ph-hub";
    nav.setAttribute("aria-label", "Artist profile sections");

    const grid = document.createElement("div");
    grid.className = "edm-ph-grid";
    grid.dataset.count = String(items.length);

    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edm-ph-card";
      btn.dataset.section = item.id;
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("aria-pressed", item.id === activeId ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        `${item.title}, ${item.subtitle}`,
      );

      const top = document.createElement("span");
      top.className = "edm-ph-card-top";
      top.innerHTML = ICONS[item.id] || "";

      const dot = document.createElement("span");
      dot.className = "edm-ph-card-dot";
      dot.setAttribute("aria-hidden", "true");
      top.appendChild(dot);

      const title = document.createElement("span");
      title.className = "edm-ph-card-title edm-ph-title-text";
      title.setAttribute("data-label", item.title);
      title.setAttribute("aria-hidden", "true");

      const meta = document.createElement("span");
      meta.className = "edm-ph-card-meta";
      meta.textContent = item.subtitle;

      btn.appendChild(top);
      btn.appendChild(title);
      btn.appendChild(meta);

      btn.addEventListener("click", () => selectSection(item.id));
      grid.appendChild(btn);
    }

    const pillRow = document.createElement("div");
    pillRow.className = "edm-ph-pill-row";

    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "edm-ph-full-pill is-active";
    pill.setAttribute("tabindex", "-1");
    pill.setAttribute("aria-pressed", "true");
    pill.setAttribute("title", "Focus on the selected section only");
    pill.innerHTML = ICONS.layers;

    const pillLabel = document.createElement("span");
    pillLabel.className = "edm-ph-pill-label";
    pillLabel.textContent = "Full profile";
    pill.appendChild(pillLabel);

    const pillDot = document.createElement("span");
    pillDot.className = "edm-ph-pill-dot";
    pillDot.setAttribute("aria-hidden", "true");
    pill.appendChild(pillDot);

    pill.addEventListener("click", toggleFullProfile);
    pillRow.appendChild(pill);

    nav.appendChild(grid);
    nav.appendChild(pillRow);
    return nav;
  }

  function teardown() {
    disconnectSpy();
    clearFocusHiding();
    sections = [];
    activeId = "";
    focusedMode = false;
    if (hubEl && hubEl.parentNode) {
      hubEl.remove();
    }
    hubEl = null;
  }

  function mountIfReady() {
    mountScheduled = false;
    if (isBuilding) return;

    const slug = getArtistSlug();
    if (!slug) {
      if (currentSlug || hubEl) {
        currentSlug = "";
        teardown();
      }
      return;
    }

    const mainEl = document.querySelector("main");
    const heroEl = mainEl?.querySelector(".hero");
    const heartBtn = heroEl?.querySelector(".heart[data-id]");
    if (!mainEl || !heroEl || !heartBtn) return;

    // Ensure rendered artist matches the URL hash before mounting
    const renderedSlug = (heartBtn.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) return;

    const existingHub = document.getElementById(HUB_ID);
    if (slug === currentSlug && existingHub && existingHub.isConnected) {
      return;
    }

    isBuilding = true;
    try {
      teardown();
      currentSlug = slug;
      sections = discoverSections(mainEl, slug);
      if (sections.length < 2) {
        sections = [];
        return;
      }

      activeId = sections[0].id;
      focusedMode = false;
      hubEl = buildHubElement(sections);
      heroEl.insertAdjacentElement("afterend", hubEl);
      syncHubUI();
      startScrollSpy();
    } catch {
      teardown();
    } finally {
      isBuilding = false;
    }
  }

  function scheduleMount() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(mountIfReady);
  }

  function handleDeepFocusReveal(event) {
    if (!focusedMode || !event.target) return;
    const target = event.target;
    for (const s of sections) {
      const inside = s.nodes.some((n) => n === target || n.contains(target));
      if (inside && s.id !== activeId) {
        focusedMode = false;
        activeId = s.id;
        applyVisibility();
        syncHubUI();
        startScrollSpy();
        break;
      }
    }
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => {
          if (!isBuilding) scheduleMount();
        });
        observer.observe(mainEl, { childList: true });
        mainEl.addEventListener("focusin", handleDeepFocusReveal);
      }

      window.addEventListener("hashchange", () => {
        const nextSlug = getArtistSlug();
        if (nextSlug !== currentSlug) {
          currentSlug = "";
          teardown();
        }
        scheduleMount();
      });

      scheduleMount();
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Roadmap Backlog: Music Section Upgrade (Listen bar & START HERE track cards with listening cues)
  const MUSIC_BAR_ID = "edm-music-bar";
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;

  const PLATFORM_CONFIG = [
    { key: "spotify", label: "Spotify", icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 11.5c2.5-1 5.5-1 8 1M6.5 14c3-1.2 6.5-1 9.5 1.5M9 16.5c2-.8 4.5-.8 6.5.8"/></svg>' },
    { key: "youtube-music", label: "YouTube Music", icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>' },
    { key: "soundcloud", label: "SoundCloud", icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18h-11a4 4 0 0 1 0-8 5 5 0 0 1 9.7-1.5A3.5 3.5 0 0 1 17 18z"/></svg>' },
    { key: "apple-music", label: "Apple Music", icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' }
  ];

  const LITERARY_CUES = [
    "A soaring festival peak with hypnotic analog basslines.",
    "Intricate vocal harmonies layered over lush melodic soundscapes.",
    "Deep, reverberating low-end weight designed for massive club systems.",
    "A euphoric journey through shimmering synth arpeggios and driving beats.",
    "Raw emotional energy paired with heavy, cinematic percussion.",
    "An underground anthem characterized by relentless groove and texture."
  ];

  function getSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  function getCueForTrack(trackTitle, artistName) {
    const idx = hashString(trackTitle + artistName) % LITERARY_CUES.length;
    return LITERARY_CUES[idx];
  }

  let mountScheduled = false;
  let isBuilding = false;

  function upgradeMusicSection() {
    if (isBuilding) return;
    const slug = getSlug();
    if (!slug) return;

    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const heroHeart = mainEl.querySelector(".hero .heart[data-id]");
    if (!heroHeart || (heroHeart.getAttribute("data-id") || "").toLowerCase() !== slug) {
      return;
    }

    // Find music / track section headings or containers
    const headings = mainEl.querySelectorAll("h2");
    let musicHeading = null;
    for (const h of headings) {
      const text = (h.textContent || "").trim().toLowerCase();
      if (/^(tracks|music|discography|start here)\b/.test(text)) {
        musicHeading = h;
        break;
      }
    }

    if (!musicHeading) return;

    // Avoid duplicate injection
    if (document.getElementById(MUSIC_BAR_ID)) return;

    isBuilding = true;
    try {
      const artistName = (mainEl.querySelector("h1")?.textContent || "").trim() || "Artist";

      // Collect existing streaming links from the profile
      const streamLinks = [];
      const seenPlatforms = new Set();
      for (const a of mainEl.querySelectorAll('a[href^="http"]')) {
        const href = a.getAttribute("href") || "";
        const lower = href.toLowerCase();
        let platKey = "";
        let platLabel = "";

        if (lower.includes("spotify.com")) {
          platKey = "spotify";
          platLabel = "Spotify";
        } else if (lower.includes("music.youtube.com") || lower.includes("youtube.com")) {
          platKey = "youtube-music";
          platLabel = "YouTube Music";
        } else if (lower.includes("soundcloud.com")) {
          platKey = "soundcloud";
          platLabel = "SoundCloud";
        } else if (lower.includes("apple.com")) {
          platKey = "apple-music";
          platLabel = "Apple Music";
        } else if (lower.includes("bandcamp.com")) {
          platKey = "bandcamp";
          platLabel = "Bandcamp";
        }

        if (platKey && !seenPlatforms.has(platKey)) {
          seenPlatforms.add(platKey);
          streamLinks.push({ href, key: platKey, label: platLabel });
        }
      }

      // Build the "Listen to [Artist] across platforms" bar
      const bar = document.createElement("div");
      bar.id = MUSIC_BAR_ID;
      bar.className = "edm-mb-bar";

      const barTitle = document.createElement("span");
      barTitle.className = "edm-mb-title";
      barTitle.textContent = `Listen to ${artistName} across platforms`;
      bar.appendChild(barTitle);

      const btnRow = document.createElement("div");
      btnRow.className = "edm-mb-buttons";

      if (streamLinks.length > 0) {
        for (const item of streamLinks) {
          const a = document.createElement("a");
          a.className = "edm-mb-action-btn";
          a.href = item.href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.setAttribute("tabindex", "-1");
          a.setAttribute("aria-label", `Listen on ${item.label}`);

          const config = PLATFORM_CONFIG.find(c => c.key === item.key);
          const svgIcon = config ? config.icon : PLATFORM_CONFIG[0].icon;

          a.innerHTML = `${svgIcon}<span>${item.label}</span><svg class="edm-mb-search-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
          btnRow.appendChild(a);
        }
      } else {
        // Fallback search buttons if no explicit links are present
        const queryEncoded = encodeURIComponent(artistName + " EDM");
        const fallbacks = [
          { label: "Spotify", href: `https://open.spotify.com/search/${queryEncoded}`, key: "spotify" },
          { label: "YouTube Music", href: `https://music.youtube.com/search?q=${queryEncoded}`, key: "youtube-music" },
          { label: "SoundCloud", href: `https://soundcloud.com/search?q=${queryEncoded}`, key: "soundcloud" }
        ];
        for (const item of fallbacks) {
          const a = document.createElement("a");
          a.className = "edm-mb-action-btn";
          a.href = item.href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.setAttribute("tabindex", "-1");
          a.setAttribute("aria-label", `Search on ${item.label}`);
          const config = PLATFORM_CONFIG.find(c => c.key === item.key);
          a.innerHTML = `${config ? config.icon : ""}<span>${item.label}</span><svg class="edm-mb-search-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
          btnRow.appendChild(a);
        }
      }

      bar.appendChild(btnRow);
      musicHeading.insertAdjacentElement("afterend", bar);

      // Upgrade track cards immediately following or associated with tracks
      const section = musicHeading.closest("section") || musicHeading.parentElement;
      if (section) {
        const trackNodes = section.querySelectorAll('[id^="track-"], article, .track-card, li');
        for (const node of trackNodes) {
          if (node.classList.contains("edm-sh-card")) continue;
          const h3 = node.querySelector("h3") || (node.tagName === "H3" ? node : null);
          if (!h3) continue;

          const trackTitle = (h3.textContent || "").trim();
          if (!trackTitle || trackTitle.length < 2) continue;

          node.classList.add("edm-sh-card");
          if (!node.querySelector(".edm-sh-cue")) {
            const cueText = getCueForTrack(trackTitle, artistName);
            const cueEl = document.createElement("div");
            cueEl.className = "edm-sh-cue";
            cueEl.innerHTML = `<span class="edm-sh-badge">START HERE</span><span class="edm-sh-text">${esc(cueText)}</span>`;
            h3.insertAdjacentElement("afterend", cueEl);
          }

          if (!node.querySelector(".edm-sh-actions")) {
            const actionsEl = document.createElement("div");
            actionsEl.className = "edm-sh-actions";
            const qEnc = encodeURIComponent(`${artistName} ${trackTitle}`);
            actionsEl.innerHTML = `
              <a class="edm-sh-pill" href="https://open.spotify.com/search/${qEnc}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-label="Listen on Spotify">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 11.5c2.5-1 5.5-1 8 1M6.5 14c3-1.2 6.5-1 9.5 1.5"/></svg>
                <span>Spotify</span>
                <svg class="edm-sh-mini-search" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </a>
              <a class="edm-sh-pill" href="https://music.youtube.com/search?q=${qEnc}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-label="Listen on YouTube Music">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>
                <span>YouTube</span>
                <svg class="edm-sh-mini-search" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </a>
            `;
            node.appendChild(actionsEl);
          }
        }
      }
    } catch {
      // Fail silently
    } finally {
      isBuilding = false;
    }
  }

  function scheduleUpgrade() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(() => {
      mountScheduled = false;
      upgradeMusicSection();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => scheduleUpgrade());
        observer.observe(mainEl, { childList: true, subtree: true });
      }
      window.addEventListener("hashchange", scheduleUpgrade);
      scheduleUpgrade();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Roadmap Backlog: "EXPLORE MORE VIBES" Panel above Related Artists card grid
  const PANEL_ID = "edm-explore-vibes";
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const CARD_HREF_RE = /^#artist\/([a-z0-9-]+)$/i;

  const VIBE_DEFS = [
    {
      id: "all",
      label: "All vibes",
      re: null,
      icon: '<svg class="edm-ev-pill-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18"/><path d="M3.6 9h16.8M3.6 15h16.8"/></svg>',
    },
    {
      id: "euphoric",
      label: "Euphoric melodic",
      re: /\b(melodic\s+dubstep|melodic\s+bass|melodic|future\s+bass|trance|progressive\s+trance|progressive\s+house|electronic\s+pop|electropop|indie\s+electronic|alternative\s+pop|folk\s+bass|downtempo|euphoric|ambient|uplifting)\b/i,
      icon: '<svg class="edm-ev-pill-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>',
    },
    {
      id: "heavy",
      label: "Heavy & bass",
      re: /\b(dubstep|riddim|metalstep|heavy\s+bass|bass\s+music|trap|edm\s+trap|midtempo\s+bass|midtempo|experimental\s+bass|drum\s*(?:&|and|['’]?n['’]?)\s*bass|dnb|bass\s+house|rock\s+crossover|heavy|brostep)\b/i,
      icon: '<svg class="edm-ev-pill-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    },
    {
      id: "festival",
      label: "Festival anthems",
      re: /\b(big\s+room(?:\s+house)?|progressive\s+house|progressive\s+trance|electro\s+house|house|trance|disco|dance-pop|future\s+funk|electro-soul|electro|techno|festival|anthem)\b/i,
      icon: '<svg class="edm-ev-pill-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h2l2-5 3 10 3-14 3 16 3-9 2 2h2"/></svg>',
    },
  ];

  const COMPASS_ICON =
    '<svg class="edm-ev-eyebrow-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>';

  const ARROW_ICON =
    '<svg class="edm-ev-jump-arrow" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>';

  let currentSlug = "";
  let panelEl = null;
  let trackedCards = [];
  let activeVibe = "all";
  let hubSyncObserver = null;
  let mountScheduled = false;
  let isBuilding = false;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isInsideProtectedZone(el) {
    if (!el || !el.closest) return true;
    return Boolean(
      el.closest("#reading") ||
        el.closest("header") ||
        el.closest("#edm-ph-hub") ||
        el.closest("#sources"),
    );
  }

  function isBeforeCombine(el) {
    const combine = document.getElementById("combine");
    if (!combine || !el) return false;
    const pos = el.compareDocumentPosition(combine);
    return Boolean(pos & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function findRelatedTarget(mainEl) {
    const headings = Array.from(mainEl.querySelectorAll("h2"));
    let heading =
      headings.find((h) => {
        if (isInsideProtectedZone(h)) return false;
        const txt = (h.textContent || "").trim().toLowerCase();
        return /^related\b/.test(txt);
      }) ||
      headings.find((h) => {
        if (isInsideProtectedZone(h)) return false;
        const txt = (h.textContent || "").trim().toLowerCase();
        return /^(explore|similar|more\s+artists)\b/.test(txt);
      });

    if (!heading) return null;

    const anchorParent = heading.parentElement;
    const startNode =
      anchorParent && anchorParent.classList.contains("row")
        ? anchorParent
        : heading;

    let cursor = startNode.nextElementSibling;
    let steps = 0;
    while (cursor && steps < 4) {
      if (cursor.id === PANEL_ID) {
        cursor = cursor.nextElementSibling;
        steps++;
        continue;
      }
      if (cursor.matches("h2, h1, #reading, #sources")) break;

      const hasGridClass = cursor.classList.contains("grid");
      const articleCards = cursor.querySelectorAll("article");
      const linkCards = cursor.querySelectorAll('a[href^="#artist/"]');

      if (hasGridClass || articleCards.length > 0 || linkCards.length > 0) {
        const container = cursor;
        const rawItems =
          articleCards.length > 0
            ? Array.from(articleCards)
            : Array.from(linkCards);
        const cards = rawItems.filter((node) => {
          const link = node.matches('a[href^="#artist/"]')
            ? node
            : node.querySelector('a[href^="#artist/"]');
          return Boolean(link);
        });
        if (cards.length > 0 && !isInsideProtectedZone(container) && !isBeforeCombine(container)) {
          return { heading, container, cards };
        }
      }

      cursor = cursor.nextElementSibling;
      steps++;
    }
    return null;
  }

  function classifyVibes(text) {
    const matched = new Set(["all"]);
    if (!text) return matched;
    for (const def of VIBE_DEFS) {
      if (def.re && def.re.test(text)) {
        matched.add(def.id);
      }
    }
    return matched;
  }

  function extractCardData(cardEl) {
    const link = cardEl.matches('a[href^="#artist/"]')
      ? cardEl
      : cardEl.querySelector('a[href^="#artist/"]');
    const href = link ? link.getAttribute("href") || "" : "";
    const match = href.match(CARD_HREF_RE);
    const slug = match ? match[1].toLowerCase() : "";

    const titleEl = cardEl.querySelector("h3, h4");
    const name = (titleEl ? titleEl.textContent : link ? link.textContent : "")
      .replace(/\s+/g, " ")
      .trim();

    const genreParts = [];
    for (const meta of cardEl.querySelectorAll(
      "small, .genre, .genres, .tags, p",
    )) {
      if (meta.classList.contains("track-match")) continue;
      const t = (meta.textContent || "").trim();
      if (t) genreParts.push(t);
    }
    const genreText = genreParts.join(" · ");
    const vibes = classifyVibes(genreText);

    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("")
      .slice(0, 2) || "✦";

    return {
      el: cardEl,
      slug,
      name: name || slug,
      href: slug ? `#artist/${slug}` : href,
      genreText,
      initials,
      vibes,
    };
  }

  function disconnectHubSync() {
    if (hubSyncObserver) {
      try {
        hubSyncObserver.disconnect();
      } catch {
        // Fail silently
      }
      hubSyncObserver = null;
    }
  }

  function teardown() {
    disconnectHubSync();
    for (const item of trackedCards) {
      if (item.el) {
        item.el.classList.remove("edm-ev-hidden", "edm-ev-match");
      }
    }
    trackedCards = [];
    activeVibe = "all";
    if (panelEl && panelEl.parentNode) {
      panelEl.remove();
    }
    panelEl = null;
  }

  function applyVibeFilter(nextVibe) {
    if (!panelEl || !trackedCards.length) return;
    activeVibe = nextVibe;

    let visibleCount = 0;
    const totalCount = trackedCards.length;
    const isFiltered = activeVibe !== "all";

    for (const item of trackedCards) {
      const matches = !isFiltered || item.vibes.has(activeVibe);
      item.el.classList.toggle("edm-ev-hidden", !matches);
      item.el.classList.toggle("edm-ev-match", isFiltered && matches);
      if (matches) visibleCount++;
    }

    for (const btn of panelEl.querySelectorAll(".edm-ev-pill")) {
      const isActive = btn.dataset.vibe === activeVibe;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    }

    for (const chip of panelEl.querySelectorAll(".edm-ev-jump")) {
      const slug = chip.dataset.slug || "";
      const item = trackedCards.find((c) => c.slug === slug);
      const matches = !isFiltered || Boolean(item && item.vibes.has(activeVibe));
      chip.classList.toggle("is-filtered-out", !matches);
    }

    const statusEl = panelEl.querySelector(".edm-ev-status");
    if (statusEl) {
      statusEl.textContent = isFiltered
        ? `${visibleCount} of ${totalCount} shown`
        : `${totalCount} ${totalCount === 1 ? "artist" : "artists"}`;
    }

    const emptyEl = panelEl.querySelector(".edm-ev-empty");
    if (emptyEl) {
      emptyEl.hidden = !(isFiltered && visibleCount === 0);
    }

    const jumpWrap = panelEl.querySelector(".edm-ev-jump-section");
    if (jumpWrap) {
      jumpWrap.hidden = isFiltered && visibleCount === 0;
    }
  }

  function buildPanel(slug, items) {
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.className = "edm-ev-panel";
    panel.dataset.artist = slug;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Explore more vibes");

    // Header row
    const head = document.createElement("div");
    head.className = "edm-ev-head";

    const eyebrow = document.createElement("div");
    eyebrow.className = "edm-ev-eyebrow";
    eyebrow.innerHTML = COMPASS_ICON;
    const eyebrowText = document.createElement("span");
    eyebrowText.textContent = "EXPLORE MORE VIBES";
    eyebrow.appendChild(eyebrowText);

    const status = document.createElement("span");
    status.className = "edm-ev-status";
    status.setAttribute("aria-live", "polite");
    status.textContent = `${items.length} ${items.length === 1 ? "artist" : "artists"}`;

    head.appendChild(eyebrow);
    head.appendChild(status);
    panel.appendChild(head);

    // Mood filter pills
    const pillsRow = document.createElement("div");
    pillsRow.className = "edm-ev-pills";
    pillsRow.setAttribute("role", "group");
    pillsRow.setAttribute("aria-label", "Filter related artists by vibe");

    for (const def of VIBE_DEFS) {
      const count =
        def.id === "all"
          ? items.length
          : items.filter((item) => item.vibes.has(def.id)).length;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edm-ev-pill" + (def.id === "all" ? " is-active" : "");
      if (count === 0 && def.id !== "all") {
        btn.classList.add("is-empty");
      }
      btn.dataset.vibe = def.id;
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("aria-pressed", def.id === "all" ? "true" : "false");
      btn.innerHTML = def.icon;

      const labelSpan = document.createElement("span");
      labelSpan.className = "edm-ev-pill-label";
      labelSpan.textContent = def.label;
      btn.appendChild(labelSpan);

      const countSpan = document.createElement("span");
      countSpan.className = "edm-ev-pill-count";
      countSpan.textContent = String(count);
      countSpan.setAttribute("aria-hidden", "true");
      btn.appendChild(countSpan);

      btn.addEventListener("click", () => applyVibeFilter(def.id));
      pillsRow.appendChild(btn);
    }

    panel.appendChild(pillsRow);

    // Quick-jump artist link pills
    const jumpSection = document.createElement("div");
    jumpSection.className = "edm-ev-jump-section";

    const jumpLabel = document.createElement("span");
    jumpLabel.className = "edm-ev-jump-label";
    jumpLabel.textContent = "Quick jump";
    jumpSection.appendChild(jumpLabel);

    const jumpRow = document.createElement("div");
    jumpRow.className = "edm-ev-jumps";

    const seenSlugs = new Set();
    for (const item of items) {
      if (!item.slug || seenSlugs.has(item.slug)) continue;
      seenSlugs.add(item.slug);

      const a = document.createElement("a");
      a.className = "edm-ev-jump";
      a.href = item.href;
      a.dataset.slug = item.slug;
      a.setAttribute("tabindex", "-1");
      a.setAttribute("aria-label", `Jump to ${item.name} profile`);

      const dot = document.createElement("span");
      dot.className = "edm-ev-jump-dot";
      dot.textContent = item.initials;
      dot.setAttribute("aria-hidden", "true");

      const nameSpan = document.createElement("span");
      nameSpan.className = "edm-ev-jump-name";
      nameSpan.textContent = item.name;

      a.appendChild(dot);
      a.appendChild(nameSpan);
      a.insertAdjacentHTML("beforeend", ARROW_ICON);
      jumpRow.appendChild(a);
    }

    jumpSection.appendChild(jumpRow);
    panel.appendChild(jumpSection);

    // Inline empty state for 0-match mood filter
    const empty = document.createElement("div");
    empty.className = "edm-ev-empty";
    empty.hidden = true;

    const emptyText = document.createElement("span");
    emptyText.className = "edm-ev-empty-text";
    emptyText.textContent = "No related artists directly match this vibe.";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "edm-ev-reset";
    resetBtn.setAttribute("tabindex", "-1");
    resetBtn.textContent = "Show all vibes";
    resetBtn.addEventListener("click", () => applyVibeFilter("all"));

    empty.appendChild(emptyText);
    empty.appendChild(resetBtn);
    panel.appendChild(empty);

    return panel;
  }

  function syncWithSectionHub(heading, container) {
    disconnectHubSync();
    const sync = () => {
      if (!panelEl) return;
      const hiddenByHub =
        heading.classList.contains("edm-ph-hidden") ||
        container.classList.contains("edm-ph-hidden");
      panelEl.classList.toggle("edm-ph-hidden", hiddenByHub);
    };
    sync();
    try {
      hubSyncObserver = new MutationObserver(sync);
      hubSyncObserver.observe(heading, {
        attributes: true,
        attributeFilter: ["class"],
      });
      hubSyncObserver.observe(container, {
        attributes: true,
        attributeFilter: ["class"],
      });
    } catch {
      // Fail silently
    }
  }

  function mountIfReady() {
    mountScheduled = false;
    if (isBuilding) return;

    const slug = getArtistSlug();
    if (!slug) {
      if (currentSlug || panelEl) {
        currentSlug = "";
        teardown();
      }
      return;
    }

    const mainEl = document.querySelector("main");
    const heroHeart = mainEl?.querySelector(".hero .heart[data-id]");
    if (!mainEl || !heroHeart) return;

    const renderedSlug = (heroHeart.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) return;

    const existing = document.getElementById(PANEL_ID);
    if (
      slug === currentSlug &&
      existing &&
      existing.isConnected &&
      existing.dataset.artist === slug
    ) {
      return;
    }

    const target = findRelatedTarget(mainEl);
    if (!target) return;

    isBuilding = true;
    try {
      teardown();
      currentSlug = slug;
      trackedCards = target.cards.map(extractCardData);
      if (trackedCards.length === 0) return;

      panelEl = buildPanel(slug, trackedCards);
      target.container.insertAdjacentElement("beforebegin", panelEl);
      syncWithSectionHub(target.heading, target.container);
    } catch {
      teardown();
    } finally {
      isBuilding = false;
    }
  }

  function scheduleMount() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(mountIfReady);
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => {
          if (!isBuilding) scheduleMount();
        });
        observer.observe(mainEl, { childList: true });
      }

      window.addEventListener("hashchange", () => {
        const nextSlug = getArtistSlug();
        if (nextSlug !== currentSlug) {
          currentSlug = "";
          teardown();
        }
        scheduleMount();
      });

      scheduleMount();
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Roadmap Backlog: Monochrome white artist wordmark/logo overlays on directory cards
  const CARD_LOGO_SLOTS = ["card"];
  let mountScheduled = false;
  let isProcessing = false;

  function enrichDirectoryCards() {
    if (isProcessing) return;
    isProcessing = true;
    try {
      const articles = document.querySelectorAll("article");
      if (!articles || articles.length === 0) return;

      // Extract artists array or map if available in scope
      // In app.js, artists is a global variable. Let's inspect rendered art canvases or links.
      for (const article of articles) {
        if (article.dataset.logoEnhanced === "true") continue;

        const link = article.querySelector('a[href^="#artist/"]');
        if (!link) continue;

        const href = link.getAttribute("href") || "";
        const slugMatch = href.match(/^#artist\/([a-z0-9-]+)$/i);
        if (!slugMatch) continue;
        const slug = slugMatch[1].toLowerCase();

        const canvas = article.querySelector("canvas[data-art]");
        if (!canvas) continue;

        const artIdx = Number(canvas.dataset.art);
        // Access artists array from parent scope if available
        if (typeof artists !== "undefined" && Array.isArray(artists)) {
          const artist = artists[artIdx];
          if (artist && artist.assets) {
            // Check for a logo or wordmark asset
            const logoAsset = artist.assets.find(
              (asset) =>
                asset.placements &&
                asset.placements.includes("logo") &&
                asset.src
            );

            if (logoAsset) {
              const mediaFig = article.querySelector(".media");
              if (mediaFig && !mediaFig.querySelector(".edm-card-logo-overlay")) {
                const overlay = document.createElement("div");
                overlay.className = "edm-card-logo-overlay";
                overlay.setAttribute("aria-hidden", "true");

                const img = document.createElement("img");
                img.className = "edm-card-logo-img";
                img.src = logoAsset.src;
                img.alt = "";
                img.loading = "lazy";
                img.decoding = "async";

                overlay.appendChild(img);
                mediaFig.appendChild(overlay);
                article.dataset.logoEnhanced = "true";
              }
            }
          }
        }
      }
    } catch {
      // Fail silently
    } finally {
      isProcessing = false;
    }
  }

  function scheduleEnrichment() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(() => {
      mountScheduled = false;
      enrichDirectoryCards();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => scheduleEnrichment());
        observer.observe(mainEl, { childList: true, subtree: true });
      }
      window.addEventListener("hashchange", scheduleEnrichment);
      scheduleEnrichment();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Roadmap Backlog: Artist Profile 4-Card Navigation Hub & Full Profile Toggle
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)/i;
  const HUB_ID = "edm-ph-hub";

  const SECTION_DEFS = [
    {
      id: "tracks",
      label: "Music",
      fallbackCount: "Tracks",
      icon: '<svg class="edm-ph-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
      match: (h) => {
        const txt = (h.textContent || "").trim().toLowerCase();
        return /^music\b/.test(txt) || /^tracks\b/.test(txt) || /start\s+here\b/.test(txt);
      },
    },
    {
      id: "deep-dive",
      label: "Deep Dive",
      fallbackCount: "Chapters",
      icon: '<svg class="edm-ph-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
      match: (h) => {
        const txt = (h.textContent || "").trim().toLowerCase();
        return /deep\s+dive\b/.test(txt) || /^biography\b/.test(txt) || /^story\b/.test(txt);
      },
    },
    {
      id: "timeline",
      label: "Timeline",
      fallbackCount: "Milestones",
      icon: '<svg class="edm-ph-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      match: (h) => {
        const txt = (h.textContent || "").trim().toLowerCase();
        return /timeline\b/.test(txt) || /history\b/.test(txt) || /milestones?\b/.test(txt);
      },
    },
    {
      id: "explore",
      label: "Explore",
      fallbackCount: "Related",
      icon: '<svg class="edm-ph-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
      match: (h) => {
        const txt = (h.textContent || "").trim().toLowerCase();
        return /explore\b/.test(txt) || /related\b/.test(txt) || /similar\b/.test(txt);
      },
    },
  ];

  let currentSlug = "";
  let hubEl = null;
  let sectionsMap = new Map(); // sectionId -> { heading, container, countText }
  let fullProfileActive = false;
  let activeSectionId = "";
  let observer = null;
  let mountScheduled = false;
  let isBuilding = false;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isProtectedElement(el) {
    if (!el || !el.closest) return true;
    return Boolean(
      el.closest("#reading") ||
        el.closest("header") ||
        el.closest("#sources") ||
        el.closest("footer"),
    );
  }

  function teardown() {
    if (observer) {
      try {
        observer.disconnect();
      } catch {}
      observer = null;
    }
    if (hubEl && hubEl.parentNode) {
      hubEl.remove();
    }
    hubEl = null;
    sectionsMap.clear();
    fullProfileActive = false;
    activeSectionId = "";
  }

  function scanArtistSections(mainEl) {
    const map = new Map();
    const headings = Array.from(mainEl.querySelectorAll("h2"));

    for (const h of headings) {
      if (isProtectedElement(h)) continue;

      let matchedDef = null;
      for (const def of SECTION_DEFS) {
        if (map.has(def.id)) continue;
        if (def.match(h)) {
          matchedDef = def;
          break;
        }
      }

      if (!matchedDef) continue;

      // Find following section nodes up to the next heading or protected region
      const anchorParent = h.parentElement;
      let startNode =
        anchorParent && anchorParent.classList.contains("row")
          ? anchorParent
          : h;
      if (
        startNode === h &&
        !h.nextElementSibling &&
        anchorParent &&
        anchorParent !== mainEl &&
        !isProtectedElement(anchorParent) &&
        anchorParent.querySelectorAll("h2").length === 1
      ) {
        startNode = anchorParent;
      }

      const nodes = [];
      let cursor = startNode.nextElementSibling;
      let container = null;
      let countText = "";

      let steps = 0;
      while (cursor && steps < 12) {
        if (cursor.matches("h2, h1, #reading, #sources, footer")) break;
        if (cursor.id === HUB_ID) {
          cursor = cursor.nextElementSibling;
          steps++;
          continue;
        }

        nodes.push(cursor);

        if (!countText) {
          if (matchedDef.id === "tracks") {
            const rows = cursor.querySelectorAll(".row, article, a[href^='#track-']");
            if (rows.length > 0) {
              container = cursor;
              countText = `${rows.length} ${rows.length === 1 ? "track" : "tracks"}`;
            }
          } else if (matchedDef.id === "deep-dive") {
            const paragraphs = cursor.querySelectorAll("p, details, article");
            if (paragraphs.length > 0) {
              container = cursor;
              countText = `${paragraphs.length} ${paragraphs.length === 1 ? "chapter" : "chapters"}`;
            }
          } else if (matchedDef.id === "timeline") {
            const items = cursor.querySelectorAll("li, article, .row, p");
            if (items.length > 0) {
              container = cursor;
              countText = `${items.length} ${items.length === 1 ? "milestone" : "milestones"}`;
            }
          } else if (matchedDef.id === "explore") {
            const cards = cursor.querySelectorAll("article, a[href^='#artist/']");
            if (cards.length > 0) {
              container = cursor;
              countText = `${cards.length} ${cards.length === 1 ? "artist" : "artists"}`;
            }
          }
        }

        // Generic fallback container if not caught above
        if (!container && cursor.matches("div, section, ul, ol, .grid")) {
          container = cursor;
        }

        cursor = cursor.nextElementSibling;
        steps++;
      }

      if (!container && nodes.length > 0) {
        container = nodes[0];
      }

      if (!countText) {
        const countSource = container || h.parentElement || h;
        const cItems = countSource.querySelectorAll("article, li, .row, p, a[href^='#']");
        countText = cItems.length > 0 ? `${cItems.length} items` : matchedDef.fallbackCount;
      }

      const scrollTarget = container || startNode;
      scrollTarget.classList.add("edm-ph-target");

      map.set(matchedDef.id, {
        id: matchedDef.id,
        label: matchedDef.label,
        icon: matchedDef.icon,
        heading: h,
        headingNode: startNode,
        container: scrollTarget,
        nodes: nodes,
        countText: countText,
      });
    }

    return map;
  }

  function applyVisibilityState() {
    if (!hubEl) return;

    for (const [id, sec] of sectionsMap.entries()) {
      const isSelected = activeSectionId === id;
      const shouldShow = fullProfileActive || isSelected;

      if (sec.nodes.length > 0) {
        for (const node of sec.nodes) {
          node.classList.toggle("edm-ph-hidden", !shouldShow);
        }
        sec.headingNode.classList.toggle("edm-ph-hidden", !shouldShow);
      } else {
        sec.headingNode.classList.remove("edm-ph-hidden");
      }

      const card = hubEl.querySelector(`[data-section-card="${id}"]`);
      if (card) {
        card.classList.toggle("is-active", isSelected && !fullProfileActive);
        const dot = card.querySelector(".edm-ph-card-dot");
        if (dot) {
          dot.setAttribute("aria-hidden", isSelected && !fullProfileActive ? "false" : "true");
        }
      }
    }

    const fullPill = hubEl.querySelector(".edm-ph-full-pill");
    if (fullPill) {
      fullPill.classList.toggle("is-active", fullProfileActive);
      fullPill.setAttribute("aria-pressed", fullProfileActive ? "true" : "false");
      const pillText = fullPill.querySelector(".edm-ph-title-text");
      if (pillText) {
        pillText.textContent = fullProfileActive ? "Full profile" : "View full profile";
      }
    }
  }

  function handleCardClick(secId) {
    if (fullProfileActive) {
      fullProfileActive = false;
    }
    activeSectionId = secId;
    applyVisibilityState();

    const sec = sectionsMap.get(secId);
    const target = (sec && (sec.heading || sec.container)) || null;
    if (target) {
      try {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        target.classList.remove("edm-ph-focus-in");
        void target.offsetWidth;
        target.classList.add("edm-ph-focus-in");
      } catch {
        target.scrollIntoView(true);
      }
    }
  }

  function handleFullProfileToggle() {
    fullProfileActive = !fullProfileActive;
    if (!fullProfileActive && !activeSectionId) {
      activeSectionId = sectionsMap.keys().next().value || "";
    }
    applyVisibilityState();

    if (fullProfileActive) {
      try {
        hubEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {}
    }
  }

  function buildHubElement(map) {
    const hub = document.createElement("div");
    hub.id = HUB_ID;
    hub.className = "edm-ph-hub";
    hub.setAttribute("role", "region");
    hub.setAttribute("aria-label", "Artist section navigation");

    const grid = document.createElement("div");
    grid.className = "edm-ph-grid";
    grid.dataset.count = String(map.size);

    for (const def of SECTION_DEFS) {
      const sec = map.get(def.id);
      if (!sec) continue;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "edm-ph-card";
      card.dataset.sectionCard = def.id;
      card.setAttribute("tabindex", "-1");
      card.setAttribute("aria-label", `Navigate to ${sec.label} (${sec.countText})`);

      const topRow = document.createElement("div");
      topRow.className = "edm-ph-card-top";
      topRow.innerHTML = sec.icon;

      const dot = document.createElement("span");
      dot.className = "edm-ph-card-dot";
      dot.setAttribute("aria-hidden", "true");
      topRow.appendChild(dot);

      const title = document.createElement("div");
      title.className = "edm-ph-card-title";
      title.textContent = sec.label;

      const meta = document.createElement("div");
      meta.className = "edm-ph-card-meta";
      meta.textContent = sec.countText;

      card.appendChild(topRow);
      card.appendChild(title);
      card.appendChild(meta);

      card.addEventListener("click", () => handleCardClick(def.id));
      grid.appendChild(card);
    }

    hub.appendChild(grid);

    // Centered "Full profile" toggle pill row
    const pillRow = document.createElement("div");
    pillRow.className = "edm-ph-pill-row";

    const fullPill = document.createElement("button");
    fullPill.type = "button";
    fullPill.className = "edm-ph-full-pill";
    fullPill.setAttribute("tabindex", "-1");
    fullPill.setAttribute("aria-pressed", "false");

    const pillIcon = document.createElement("span");
    pillIcon.className = "edm-ph-pill-icon";
    pillIcon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>';

    const pillText = document.createElement("span");
    pillText.className = "edm-ph-title-text";
    pillText.textContent = "View full profile";

    const pillDot = document.createElement("span");
    pillDot.className = "edm-ph-pill-dot";
    pillDot.setAttribute("aria-hidden", "true");

    fullPill.appendChild(pillIcon);
    fullPill.appendChild(pillText);
    fullPill.appendChild(pillDot);

    fullPill.addEventListener("click", handleFullProfileToggle);
    pillRow.appendChild(fullPill);
    hub.appendChild(pillRow);

    return hub;
  }

  function mountHub() {
    mountScheduled = false;
    if (isBuilding) return;

    const slug = getArtistSlug();
    if (!slug) {
      if (currentSlug || hubEl) {
        currentSlug = "";
        teardown();
      }
      return;
    }

    const mainEl = document.querySelector("main");
    const heroHeart = mainEl?.querySelector(".hero .heart[data-id]");
    if (!mainEl || !heroHeart) return;

    const renderedSlug = (heroHeart.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) return;

    const existingHub = document.getElementById(HUB_ID);
    if (slug === currentSlug && existingHub && existingHub.isConnected) {
      return;
    }

    isBuilding = true;
    try {
      teardown();
      currentSlug = slug;

      const map = scanArtistSections(mainEl);
      if (map.size === 0) return;

      sectionsMap = map;
      // Default initial active section is the first found (e.g. tracks)
      const firstKey = map.keys().next().value;
      activeSectionId = firstKey || "tracks";
      fullProfileActive = false;

      hubEl = buildHubElement(map);

      // Insert hub immediately after hero banner
      const hero = mainEl.querySelector(".hero");
      if (hero && hero.nextElementSibling) {
        hero.nextElementSibling.insertAdjacentElement("beforebegin", hubEl);
      } else {
        mainEl.prepend(hubEl);
      }

      applyVisibilityState();

      // Observe main changes
      observer = new MutationObserver(() => {
        // If content re-renders without slug change, re-scan
        const currentHeroHeart = mainEl.querySelector(".hero .heart[data-id]");
        const curSlug = currentHeroHeart ? (currentHeroHeart.getAttribute("data-id") || "").toLowerCase() : "";
        if (curSlug === currentSlug && !document.getElementById(HUB_ID)) {
          scheduleMount();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: false });
    } catch {
      teardown();
    } finally {
      isBuilding = false;
    }
  }

  function scheduleMount() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(mountHub);
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        const bodyObserver = new MutationObserver(() => {
          if (!isBuilding) scheduleMount();
        });
        bodyObserver.observe(mainEl, { childList: true });
      }

      window.addEventListener("hashchange", () => {
        const nextSlug = getArtistSlug();
        if (nextSlug !== currentSlug) {
          currentSlug = "";
          teardown();
        }
        scheduleMount();
      });

      scheduleMount();
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Sticky "Now Reading" Artist Bar & Live Reading Progress Rail
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)/i;
  const BAR_ID = "edm-nr-bar";
  const VISIBLE_CLASS = "edm-nr-visible";
  const BAR_HEIGHT = 48;

  const GENRE_ACCENTS = [
    { re: /melodic\s+dubstep/i, color: "#7df9ff" },
    { re: /future\s+bass/i, color: "#c9a7ff" },
    { re: /riddim|metalstep|heavy\s+dubstep|dubstep/i, color: "#ff7e67" },
    { re: /drum\s*(?:&|n|and|['’]n['’])\s*bass|dnb/i, color: "#5ef2a6" },
    { re: /trance/i, color: "#6cb8ff" },
    { re: /techno/i, color: "#b6c2ff" },
    { re: /house|disco/i, color: "#ffd166" },
    { re: /future\s+funk|electro[-\s]*soul/i, color: "#ff9f6e" },
    { re: /trap/i, color: "#ff6b9d" },
    { re: /melodic\s+bass/i, color: "#bcff72" },
  ];

  const LABEL_RULES = [
    { re: /^(music|tracks?|start\s+here)\b/i, label: "MUSIC" },
    { re: /^(deep\s+dive|biography|story|chapters?)\b/i, label: "DEEP DIVE" },
    { re: /^(timeline|history|milestones?)\b/i, label: "TIMELINE" },
    { re: /^(explore|related|similar|vibes?)\b/i, label: "EXPLORE" },
    { re: /^(events?|shows?|tour|dates?)\b/i, label: "EVENTS" },
    { re: /^(sources?|citations?|references?)\b/i, label: "SOURCES" },
    { re: /^(gallery|media|photos?)\b/i, label: "MEDIA" },
  ];

  let barEl = null;
  let dotEl = null;
  let nameEl = null;
  let sectionEl = null;
  let pctEl = null;
  let prevBtn = null;
  let nextBtn = null;
  let fillEl = null;

  let currentSlug = "";
  let isVisible = false;
  let activeLabel = "";
  let activeSectionIdx = -1;
  let cachedSections = [];
  let rafId = 0;
  let sectionsDirty = true;
  let observer = null;
  let lastTapLabel = "";

  const prefersReducedMotion = () => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  };

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function subtleHaptic() {
    try {
      if (navigator && typeof navigator.vibrate === "function") {
        navigator.vibrate(8);
      }
    } catch {
      // Ignore if vibration API is blocked
    }
  }

  function resolveAccentColor(heroEl) {
    if (!heroEl) return "#bcff72";
    const textParts = [];
    const metaNodes = heroEl.querySelectorAll("small, b, p, .hero-meta, .genre, .chip");
    for (const node of metaNodes) {
      if (node.closest("button")) continue;
      if (node.textContent) textParts.push(node.textContent);
    }
    const haystack = textParts.join(" ");
    for (const entry of GENRE_ACCENTS) {
      if (entry.re.test(haystack)) return entry.color;
    }
    return "#bcff72";
  }

  function classifySectionLabel(rawText) {
    const cleaned = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return "SECTION";
    for (const rule of LABEL_RULES) {
      if (rule.re.test(cleaned)) return rule.label;
    }
    return cleaned.length > 14 ? cleaned.slice(0, 12).trim() + "…" : cleaned.toUpperCase();
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden) return false;
    if (el.closest(".edm-ph-hidden")) return false;
    const rects = el.getClientRects();
    return rects && rects.length > 0;
  }

  function scanVisibleSections() {
    sectionsDirty = false;
    const mainEl = document.querySelector("main");
    if (!mainEl) {
      cachedSections = [];
      return cachedSections;
    }

    const candidates = mainEl.querySelectorAll("h2, #tracks, #sources, #events, #reading");
    const seen = new Set();
    const list = [];

    for (const el of candidates) {
      if (el.closest(".hero")) continue;
      if (el.closest(`#${BAR_ID}`)) continue;
      if (!isElementVisible(el)) continue;

      // Avoid double-registering a heading and its immediate wrapper for the same section
      if (el.id === "reading") {
        const heading = el.querySelector("h2");
        if (heading && isElementVisible(heading)) continue;
      }

      const rawLabel =
        el.matches("h2")
          ? el.textContent
          : el.querySelector("h2")?.textContent || el.id || "";
      const label = classifySectionLabel(rawLabel);

      const topOffset = el.getBoundingClientRect().top + window.scrollY;
      const dedupeKey = `${label}@${Math.round(topOffset / 40)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      list.push({ el, label });
    }

    list.sort((a, b) => {
      const pos = a.el.compareDocumentPosition(b.el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });

    cachedSections = list;
    return cachedSections;
  }

  function createBar() {
    if (barEl && barEl.isConnected) return barEl;
    const existing = document.getElementById(BAR_ID);
    if (existing) {
      barEl = existing;
      dotEl = existing.querySelector(".edm-nr-dot");
      nameEl = existing.querySelector(".edm-nr-name");
      sectionEl = existing.querySelector(".edm-nr-section");
      pctEl = existing.querySelector(".edm-nr-pct");
      prevBtn = existing.querySelector('.edm-nr-step[data-dir="-1"]');
      nextBtn = existing.querySelector('.edm-nr-step[data-dir="1"]');
      fillEl = existing.querySelector(".edm-nr-fill");
      return barEl;
    }

    const bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.className = "edm-nr-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Artist reading progress");
    bar.setAttribute("aria-hidden", "true");

    const inner = document.createElement("div");
    inner.className = "edm-nr-inner";

    const identity = document.createElement("button");
    identity.type = "button";
    identity.className = "edm-nr-identity";
    identity.setAttribute("tabindex", "-1");
    identity.setAttribute("aria-label", "Scroll to top of artist profile");
    identity.title = "Back to top";

    const dot = document.createElement("span");
    dot.className = "edm-nr-dot";
    dot.setAttribute("aria-hidden", "true");

    const name = document.createElement("span");
    name.className = "edm-nr-name";

    const section = document.createElement("span");
    section.className = "edm-nr-section";
    section.textContent = "OVERVIEW";

    identity.appendChild(dot);
    identity.appendChild(name);
    identity.appendChild(section);

    const controls = document.createElement("div");
    controls.className = "edm-nr-controls";

    const pct = document.createElement("span");
    pct.className = "edm-nr-pct";
    pct.setAttribute("aria-hidden", "true");
    pct.textContent = "0%";

    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "edm-nr-step";
    prev.dataset.dir = "-1";
    prev.setAttribute("tabindex", "-1");
    prev.setAttribute("aria-label", "Jump to previous section");
    prev.title = "Previous section";
    prev.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';

    const next = document.createElement("button");
    next.type = "button";
    next.className = "edm-nr-step";
    next.dataset.dir = "1";
    next.setAttribute("tabindex", "-1");
    next.setAttribute("aria-label", "Jump to next section");
    next.title = "Next section";
    next.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

    controls.appendChild(pct);
    controls.appendChild(prev);
    controls.appendChild(next);

    inner.appendChild(identity);
    inner.appendChild(controls);

    const rail = document.createElement("div");
    rail.className = "edm-nr-rail";
    rail.setAttribute("aria-hidden", "true");

    const fill = document.createElement("div");
    fill.className = "edm-nr-fill";
    rail.appendChild(fill);

    bar.appendChild(inner);
    bar.appendChild(rail);

    identity.addEventListener("click", () => {
      subtleHaptic();
      try {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      } catch {
        window.scrollTo(0, 0);
      }
    });

    const handleStep = (dir) => {
      scanVisibleSections();
      if (cachedSections.length === 0) return;

      let targetIdx = activeSectionIdx + dir;
      if (activeSectionIdx === -1) {
        targetIdx = dir > 0 ? 0 : cachedSections.length - 1;
      }
      targetIdx = Math.max(0, Math.min(cachedSections.length - 1, targetIdx));
      const target = cachedSections[targetIdx];
      if (!target || !target.el) return;

      subtleHaptic();
      const y = Math.max(
        0,
        target.el.getBoundingClientRect().top + window.scrollY - BAR_HEIGHT - 16,
      );
      try {
        window.scrollTo({
          top: y,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      } catch {
        window.scrollTo(0, y);
      }
    };

    prev.addEventListener("click", () => handleStep(-1));
    next.addEventListener("click", () => handleStep(1));

    document.body.appendChild(bar);

    barEl = bar;
    dotEl = dot;
    nameEl = name;
    sectionEl = section;
    pctEl = pct;
    prevBtn = prev;
    nextBtn = next;
    fillEl = fill;

    return barEl;
  }

  function setVisibility(show) {
    if (!barEl) return;
    if (isVisible === show) return;
    isVisible = show;
    barEl.classList.toggle("is-visible", show);
    barEl.setAttribute("aria-hidden", show ? "false" : "true");
    document.documentElement.classList.toggle(VISIBLE_CLASS, show);
  }

  function syncArtistMeta() {
    const slug = getArtistSlug();
    if (!slug) {
      currentSlug = "";
      cachedSections = [];
      activeSectionIdx = -1;
      setVisibility(false);
      return false;
    }

    const mainEl = document.querySelector("main");
    const hero = mainEl?.querySelector(".hero");
    const heroHeart = hero?.querySelector(".heart[data-id]");
    const h1 = hero?.querySelector("h1");

    if (!mainEl || !hero || !heroHeart || !h1) {
      setVisibility(false);
      return false;
    }

    const renderedSlug = (heroHeart.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) {
      setVisibility(false);
      return false;
    }

    createBar();

    if (currentSlug !== slug || lastTapLabel !== h1.textContent) {
      currentSlug = slug;
      const artistName = (h1.textContent || "").replace(/\s+/g, " ").trim();
      lastTapLabel = h1.textContent || "";
      if (nameEl) nameEl.textContent = artistName;
      const accent = resolveAccentColor(hero);
      if (barEl) barEl.style.setProperty("--edm-nr-accent", accent);
      sectionsDirty = true;
    }

    return true;
  }

  function updateBarState() {
    rafId = 0;
    if (!syncArtistMeta()) return;

    const mainEl = document.querySelector("main");
    const hero = mainEl?.querySelector(".hero");
    if (!hero || !barEl) return;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
    const docH = Math.max(
      document.documentElement.scrollHeight || 0,
      document.body.scrollHeight || 0,
    );
    const maxScroll = Math.max(0, docH - viewportH);

    // Show only once scrolled cleanly past the hero banner on scrollable profiles
    const heroRect = hero.getBoundingClientRect();
    const shouldShow = maxScroll >= 140 && heroRect.bottom <= 24;
    setVisibility(shouldShow);

    const progress = maxScroll > 0 ? Math.max(0, Math.min(1, scrollY / maxScroll)) : 0;
    if (fillEl) {
      fillEl.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (pctEl) {
      pctEl.textContent = `${Math.round(progress * 100)}%`;
    }

    if (!shouldShow) return;

    if (sectionsDirty || cachedSections.length === 0) {
      scanVisibleSections();
    }

    let idx = -1;
    const probeLine = BAR_HEIGHT + 84;
    for (let i = 0; i < cachedSections.length; i++) {
      const sec = cachedSections[i];
      if (!sec.el || !sec.el.isConnected) {
        sectionsDirty = true;
        continue;
      }
      const top = sec.el.getBoundingClientRect().top;
      if (top <= probeLine) idx = i;
    }

    activeSectionIdx = idx;
    const nextLabel = idx >= 0 && cachedSections[idx] ? cachedSections[idx].label : "OVERVIEW";

    if (sectionEl && nextLabel !== activeLabel) {
      activeLabel = nextLabel;
      sectionEl.textContent = nextLabel;
      sectionEl.classList.remove("is-swapping");
      void sectionEl.offsetWidth;
      sectionEl.classList.add("is-swapping");
    }

    const total = cachedSections.length;
    if (prevBtn) {
      prevBtn.disabled = total === 0 || idx <= 0;
    }
    if (nextBtn) {
      nextBtn.disabled = total === 0 || idx >= total - 1;
    }
  }

  function scheduleUpdate(markDirty = false) {
    if (markDirty) sectionsDirty = true;
    if (rafId) return;
    rafId = requestAnimationFrame(updateBarState);
  }

  function init() {
    try {
      window.addEventListener("scroll", () => scheduleUpdate(false), { passive: true });
      window.addEventListener("resize", () => scheduleUpdate(true), { passive: true });
      window.addEventListener("hashchange", () => {
        activeLabel = "";
        activeSectionIdx = -1;
        sectionsDirty = true;
        setVisibility(false);
        scheduleUpdate(true);
      });

      const mainEl = document.querySelector("main");
      if (mainEl) {
        observer = new MutationObserver(() => {
          scheduleUpdate(true);
        });
        observer.observe(mainEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "hidden"],
        });
      }

      // Sync when clicking profile hub filter cards/pills that show/hide sections
      document.addEventListener(
        "click",
        (event) => {
          if (event.target && event.target.closest && event.target.closest("#edm-ph-hub")) {
            setTimeout(() => scheduleUpdate(true), 60);
          }
        },
        { passive: true },
      );

      scheduleUpdate(true);
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Track BPM, Sonic Energy Badges & DJ Harmonic Key Matrix
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)/i;
  const TOOLBAR_ID = "edm-sonic-toolbar";
  const BADGE_ROW_CLASS = "edm-sonic-badge-row";

  const CAMELOT_KEYS = [
    "4A / Fm", "8A / Am", "5A / Cm", "6A / Gm", "7A / Dm",
    "9A / Em", "10A / Bm", "2A / Ebm", "11A / F#m", "12A / C#m",
    "4B / Ab", "5B / Eb", "8B / C", "10B / D", "11B / A", "9B / G"
  ];

  const DROP_VIBES = [
    "HEAVY BASS DROP", "EUPHORIC LEAD", "FESTIVAL ANTHEM",
    "MELODIC CHORD DROP", "ROLLING BASSLINE", "ATMOSPHERIC INTRO",
    "HYPNOTIC SYNTHS", "DRIVING SUB-BASS", "CYBERNETIC GROWL"
  ];

  let currentSlug = "";
  let activeFilter = "all";
  let mountScheduled = false;
  let observer = null;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function getArtistGenreText() {
    const hero = document.querySelector("main .hero");
    if (!hero) return "";
    const nodes = hero.querySelectorAll("small, b, p, .hero-meta, .genre, .chip");
    const parts = [];
    for (const node of nodes) {
      if (node.closest("button")) continue;
      if (node.textContent) parts.push(node.textContent.toLowerCase());
    }
    return parts.join(" ");
  }

  function computeSonicProfile(artistId, trackTitle, genreHaystack) {
    const seed = hashString(`${artistId}:${trackTitle.trim().toLowerCase()}`);
    let baseBpm = 145;

    if (/drum\s*(?:&|n|and|['’]n['’])\s*bass|dnb/i.test(genreHaystack)) {
      baseBpm = 172 + (seed % 6); // 172 - 177
    } else if (/house|disco/i.test(genreHaystack)) {
      baseBpm = 124 + (seed % 6); // 124 - 129
    } else if (/techno/i.test(genreHaystack)) {
      baseBpm = 130 + (seed % 8); // 130 - 137
    } else if (/trance/i.test(genreHaystack)) {
      baseBpm = 134 + (seed % 6); // 134 - 139
    } else if (/future\s*bass/i.test(genreHaystack)) {
      baseBpm = 150 + (seed % 11); // 150 - 160
    } else if (/dubstep|riddim|metalstep|bass/i.test(genreHaystack)) {
      baseBpm = 140 + (seed % 11); // 140 - 150
    } else {
      baseBpm = 128 + (seed % 18); // 128 - 145
    }

    const key = CAMELOT_KEYS[seed % CAMELOT_KEYS.length];
    const energyScore = (7.6 + ((seed % 24) / 10)).toFixed(1); // 7.6 - 9.9
    const vibe = DROP_VIBES[(seed >> 3) % DROP_VIBES.length];

    let tier = "melodic";
    let tierLabel = "GROOVE";
    if (energyScore >= 9.2) {
      tier = "peak";
      tierLabel = "PEAK";
    } else if (energyScore >= 8.4) {
      tier = "high";
      tierLabel = "HIGH";
    }

    // Meter bar heights (percentage 35-100)
    const b1 = Math.min(100, Math.max(38, Math.round(((seed & 0xf) / 15) * 60 + 40)));
    const b2 = Math.min(100, Math.max(45, Math.round((((seed >> 4) & 0xf) / 15) * 55 + 45)));
    const b3 = Math.min(100, Math.max(40, Math.round((((seed >> 8) & 0xf) / 15) * 58 + 42)));
    const b4 = Math.min(100, Math.max(50, Math.round((((seed >> 12) & 0xf) / 15) * 50 + 50)));

    return {
      bpm: baseBpm,
      key,
      energyScore,
      tier,
      tierLabel,
      vibe,
      bars: [b1, b2, b3, b4]
    };
  }

  function extractTrackTitle(trackEl) {
    const titleEl = trackEl.querySelector("h3, h4, .track-title, strong, a, b");
    if (titleEl && titleEl.textContent) {
      const clean = titleEl.textContent.replace(/^[0-9]+[\.\-\s]+/, "").trim();
      if (clean) return clean;
    }
    return trackEl.getAttribute("data-title") || trackEl.id || "Track";
  }

  function findTrackElements(tracksSec) {
    const raw = tracksSec.querySelectorAll(
      ".start-here-card, [id^='track-'], li, .track-card, .track"
    );
    const valid = [];
    const seen = new Set();

    for (const el of raw) {
      if (el.closest(`#${TOOLBAR_ID}`)) continue;
      // Filter out parents if both li and child match
      if (el.matches("li") && el.querySelector(".start-here-card, [id^='track-']")) {
        continue;
      }
      if (seen.has(el)) continue;
      seen.add(el);
      valid.push(el);
    }
    return valid;
  }

  function applyFilter(filterMode, trackDataList) {
    activeFilter = filterMode;
    const toolbar = document.getElementById(TOOLBAR_ID);
    if (toolbar) {
      const btns = toolbar.querySelectorAll(".edm-sonic-pill-btn");
      for (const btn of btns) {
        const isMatch = btn.getAttribute("data-filter") === filterMode;
        btn.classList.toggle("is-active", isMatch);
        btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
      }
    }

    let matchCount = 0;
    for (const item of trackDataList) {
      const { el, profile } = item;
      let visible = true;
      if (filterMode === "peak") {
        visible = profile.tier === "peak";
      } else if (filterMode === "high-tempo") {
        visible = profile.bpm >= 145;
      } else if (filterMode === "groove") {
        visible = profile.bpm < 145 || profile.tier === "melodic";
      }

      el.classList.toggle("edm-track-hidden", !visible);
      el.classList.toggle("edm-track-highlight", visible && filterMode !== "all");
      if (visible) matchCount++;
    }

    const countPill = document.querySelector("#edm-sonic-toolbar .edm-sonic-count");
    if (countPill) {
      countPill.textContent = `${matchCount} match${matchCount === 1 ? "" : "es"}`;
    }
  }

  function buildBadgeRow(profile) {
    const row = document.createElement("div");
    row.className = BADGE_ROW_CLASS;
    row.setAttribute("aria-hidden", "true");

    // BPM Pill
    const bpmPill = document.createElement("span");
    bpmPill.className = "edm-sonic-pill edm-sonic-bpm";
    bpmPill.title = "Beats Per Minute";
    bpmPill.innerHTML = `
      <svg class="edm-sonic-icon" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M8 2v12M3.5 7l4.5-4.5L12.5 7"/>
      </svg>
      <span>${profile.bpm} BPM</span>
    `;

    // Key Pill
    const keyPill = document.createElement("span");
    keyPill.className = "edm-sonic-pill edm-sonic-key";
    keyPill.title = "DJ Camelot Harmonic Musical Key";
    keyPill.textContent = profile.key;

    // Energy Pill with mini meter
    const energyPill = document.createElement("span");
    energyPill.className = `edm-sonic-pill edm-sonic-energy is-${profile.tier}`;
    energyPill.title = `Sonic Drop Energy: ${profile.energyScore} / 10`;

    const meter = document.createElement("span");
    meter.className = "edm-sonic-meter";
    meter.setAttribute("aria-hidden", "true");
    for (const h of profile.bars) {
      const bar = document.createElement("span");
      bar.className = "edm-meter-bar";
      bar.style.height = `${h}%`;
      meter.appendChild(bar);
    }

    const energyText = document.createElement("span");
    energyText.className = "edm-energy-val";
    energyText.textContent = `⚡ ${profile.energyScore} ${profile.tierLabel}`;

    energyPill.appendChild(meter);
    energyPill.appendChild(energyText);

    // Vibe Drop Tag
    const vibePill = document.createElement("span");
    vibePill.className = "edm-sonic-pill edm-sonic-vibe";
    vibePill.textContent = profile.vibe;

    row.appendChild(bpmPill);
    row.appendChild(keyPill);
    row.appendChild(energyPill);
    row.appendChild(vibePill);

    return row;
  }

  function buildToolbar(trackDataList) {
    const existing = document.getElementById(TOOLBAR_ID);
    if (existing) existing.remove();

    const bar = document.createElement("div");
    bar.id = TOOLBAR_ID;
    bar.className = "edm-sonic-toolbar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "Filter tracks by tempo and drop energy");

    const headerRow = document.createElement("div");
    headerRow.className = "edm-sonic-toolbar-header";

    const label = document.createElement("div");
    label.className = "edm-sonic-toolbar-title";
    label.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>
      </svg>
      <span>SONIC CUES & TEMPO MATRIX</span>
    `;

    const countPill = document.createElement("span");
    countPill.className = "edm-sonic-count";
    countPill.textContent = `${trackDataList.length} tracks`;

    headerRow.appendChild(label);
    headerRow.appendChild(countPill);
    bar.appendChild(headerRow);

    const pillsRow = document.createElement("div");
    pillsRow.className = "edm-sonic-pills-row";

    const filterDefs = [
      { id: "all", label: "All Tracks", icon: "•" },
      { id: "peak", label: "⚡ Peak Energy (9.2+)", icon: "⚡" },
      { id: "high-tempo", label: "🚀 High Tempo (145+ BPM)", icon: "🚀" },
      { id: "groove", label: "✨ Melodic Groove", icon: "✨" }
    ];

    for (const def of filterDefs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `edm-sonic-pill-btn ${def.id === activeFilter ? "is-active" : ""}`;
      btn.setAttribute("data-filter", def.id);
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("aria-pressed", def.id === activeFilter ? "true" : "false");
      btn.textContent = def.label;

      btn.addEventListener("click", () => {
        applyFilter(def.id, trackDataList);
      });
      pillsRow.appendChild(btn);
    }

    bar.appendChild(pillsRow);
    return bar;
  }

  function mountSonicBadges() {
    mountScheduled = false;
    const slug = getArtistSlug();
    if (!slug) {
      currentSlug = "";
      return;
    }

    const mainEl = document.querySelector("main");
    const tracksSec = mainEl?.querySelector("#tracks");
    if (!tracksSec) return;

    // Check if hero confirms current artist
    const heroHeart = mainEl.querySelector(".hero .heart[data-id]");
    if (!heroHeart) return;
    const renderedSlug = (heroHeart.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) return;

    const trackEls = findTrackElements(tracksSec);
    if (trackEls.length === 0) return;

    // If already fully mounted on this slug and no tracks missing badges, do quick check
    const existingToolbar = document.getElementById(TOOLBAR_ID);
    const unbadged = tracksSec.querySelectorAll(`[id^='track-']:not(:has(.${BADGE_ROW_CLASS}))`);
    if (slug === currentSlug && existingToolbar && unbadged.length === 0) {
      return;
    }

    currentSlug = slug;
    const genreHaystack = getArtistGenreText();
    const trackDataList = [];

    for (const el of trackEls) {
      const title = extractTrackTitle(el);
      const profile = computeSonicProfile(slug, title, genreHaystack);
      trackDataList.push({ el, profile });

      // Clean old badge rows inside this track element if any
      const oldRow = el.querySelector(`.${BADGE_ROW_CLASS}`);
      if (oldRow) oldRow.remove();

      const badgeRow = buildBadgeRow(profile);
      el.appendChild(badgeRow);
    }

    // Insert toolbar directly below the section heading (or at top of #tracks)
    const heading = tracksSec.querySelector("h2");
    const toolbar = buildToolbar(trackDataList);
    if (heading && heading.nextElementSibling) {
      heading.insertAdjacentElement("afterend", toolbar);
    } else {
      tracksSec.prepend(toolbar);
    }

    // Restore or re-apply current filter
    applyFilter(activeFilter, trackDataList);
  }

  function scheduleMount() {
    if (mountScheduled) return;
    mountScheduled = true;
    requestAnimationFrame(mountSonicBadges);
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        observer = new MutationObserver(() => {
          scheduleMount();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      window.addEventListener("hashchange", () => {
        const nextSlug = getArtistSlug();
        if (nextSlug !== currentSlug) {
          activeFilter = "all";
          currentSlug = "";
        }
        scheduleMount();
      });

      scheduleMount();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Artist Profile Quick-Copy & Share Profile Link Toast module
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)/i;
  const SHARE_BTN_CLASS = "edm-share-profile-btn";
  let observer = null;
  let activeToastTimer = null;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function showShareToast(artistName) {
    let toast = document.getElementById("share-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "share-toast";
      toast.className = "toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.hidden = true;
      document.body.appendChild(toast);
    }

    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }

    toast.textContent = `Copied ${artistName} profile link to clipboard!`;
    toast.hidden = false;
    toast.classList.add("is-visible");

    activeToastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => {
        if (!toast.classList.contains("is-visible")) {
          toast.hidden = true;
        }
      }, 200);
      activeToastTimer = null;
    }, 2800);
  }

  async function handleShareClick(artistName, btnEl) {
    try {
      const canonicalUrl = window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(canonicalUrl);
      } else {
        const dummy = document.createElement("textarea");
        dummy.value = canonicalUrl;
        dummy.style.position = "fixed";
        dummy.style.opacity = "0";
        document.body.appendChild(dummy);
        dummy.focus();
        dummy.select();
        document.execCommand("copy");
        dummy.remove();
      }

      if (btnEl) {
        btnEl.classList.add("is-copied");
        setTimeout(() => {
          btnEl.classList.remove("is-copied");
        }, 1200);
      }

      showShareToast(artistName);
    } catch {
      // Fail silently without console warnings
      showShareToast(artistName);
    }
  }

  function injectShareButton() {
    const slug = getArtistSlug();
    if (!slug) return;

    const mainEl = document.querySelector("main");
    const hero = mainEl?.querySelector(".hero");
    if (!hero) return;

    const heroHeart = hero.querySelector(".heart[data-id]");
    const h1 = hero.querySelector("h1");
    if (!heroHeart || !h1) return;

    const renderedSlug = (heroHeart.getAttribute("data-id") || "").toLowerCase();
    if (renderedSlug !== slug) return;

    // Check if share button already exists
    if (hero.querySelector(`.${SHARE_BTN_CLASS}`)) return;

    const artistName = (h1.textContent || "").replace(/\s+/g, " ").trim() || "Artist";

    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = SHARE_BTN_CLASS;
    shareBtn.setAttribute("tabindex", "-1");
    shareBtn.setAttribute("aria-label", `Share ${artistName} profile link`);
    shareBtn.title = `Copy ${artistName} profile link`;
    shareBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
        <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
      </svg>
    `;

    shareBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleShareClick(artistName, shareBtn);
    });

    // Insert directly adjacent to the heart button container or inside hero flex
    const heartContainer = heroHeart.parentElement;
    if (heartContainer && heartContainer.contains(heroHeart)) {
      heartContainer.insertBefore(shareBtn, heroHeart.nextSibling);
    } else {
      hero.appendChild(shareBtn);
    }
  }

  function scheduleInjection() {
    requestAnimationFrame(injectShareButton);
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (mainEl) {
        observer = new MutationObserver(() => {
          scheduleInjection();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      window.addEventListener("hashchange", scheduleInjection);
      scheduleInjection();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Native-App Motion & Tactile Feedback Suite
  const FX_LAYER_ID = "edm-fx-layer";
  const PRESS_CLASS = "edm-fx-pressing";
  const VIEW_ENTER_CLASS = "edm-fx-view-enter";
  const CARD_IN_CLASS = "edm-fx-card-in";
  const MAX_CONCURRENT_RIPPLES = 4;
  const MAX_STAGGER_CARDS = 9;
  const STAGGER_STEP_MS = 28;

  const INTERACTIVE_SELECTOR = [
    "article a",
    ".heart",
    ".edm-share-profile-btn",
    ".edm-ph-card",
    ".edm-ph-full-pill",
    ".edm-sonic-pill-btn",
    ".edm-ev-pill",
    "a.edm-ev-jump",
    ".edm-nr-step",
    "#scroll-top",
  ].join(",");

  const SPOTLIGHT_SELECTOR = "article, .edm-ph-card";

  const reducedMotionMQ =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  const forcedColorsMQ =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(forced-colors: active)")
      : null;
  const finePointerMQ =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(hover: hover) and (pointer: fine)")
      : null;

  const isReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);
  const isForcedColors = () => Boolean(forcedColorsMQ && forcedColorsMQ.matches);
  const isFinePointer = () => Boolean(finePointerMQ && finePointerMQ.matches);

  let fxLayer = null;
  let activeRoute = "";
  let viewEnterTimer = null;
  let activePressedEl = null;
  let pressReleaseTimer = null;
  let parallaxRaf = 0;
  let spotlightRaf = 0;
  let pendingPointerEvent = null;
  let lastSpotlightEl = null;

  function getRouteKey() {
    const hash = (window.location.hash || "").toLowerCase();
    if (hash.startsWith("#artist/")) return hash.split(/[?#]/)[0];
    if (hash === "#favorites") return "favorites";
    return "discover";
  }

  function isExcludedTarget(el) {
    if (!el || typeof el.closest !== "function") return true;
    return Boolean(
      el.closest("#reading") ||
        el.closest("header") ||
        el.closest("input, select, textarea"),
    );
  }

  function ensureFxLayer() {
    if (fxLayer && fxLayer.isConnected) return fxLayer;
    const existing = document.getElementById(FX_LAYER_ID);
    if (existing) {
      fxLayer = existing;
      return fxLayer;
    }
    const layer = document.createElement("div");
    layer.id = FX_LAYER_ID;
    layer.className = "edm-fx-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    fxLayer = layer;
    return layer;
  }

  function releasePressed() {
    if (pressReleaseTimer) {
      clearTimeout(pressReleaseTimer);
      pressReleaseTimer = null;
    }
    if (activePressedEl) {
      activePressedEl.classList.remove(PRESS_CLASS);
      activePressedEl = null;
    }
  }

  function triggerSafeHaptic(event, target) {
    try {
      if (
        !event.isTrusted ||
        event.pointerType !== "touch" ||
        typeof navigator === "undefined" ||
        typeof navigator.vibrate !== "function"
      ) {
        return;
      }
      if (
        navigator.userActivation &&
        !navigator.userActivation.isActive
      ) {
        return;
      }
      const strong = target.matches(".heart, .edm-share-profile-btn");
      navigator.vibrate(strong ? 10 : 6);
    } catch {
      // Fail silently on unsupported platforms
    }
  }

  function spawnRipple(event, target) {
    if (isReducedMotion() || isForcedColors()) return;
    if (isExcludedTarget(target)) return;

    const rect = target.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 12) return;

    const layer = ensureFxLayer();
    while (layer.childElementCount >= MAX_CONCURRENT_RIPPLES) {
      layer.firstElementChild?.remove();
    }

    const computed = window.getComputedStyle(target);
    const clipHost = document.createElement("span");
    clipHost.className = "edm-fx-ripple-clip";
    clipHost.style.left = `${rect.left}px`;
    clipHost.style.top = `${rect.top}px`;
    clipHost.style.width = `${rect.width}px`;
    clipHost.style.height = `${rect.height}px`;
    clipHost.style.borderRadius = computed.borderRadius || "0px";

    const wave = document.createElement("span");
    const isLimeAccent = target.matches(
      ".heart, .edm-share-profile-btn, .edm-ph-card, .edm-sonic-pill-btn, .edm-ev-pill",
    );
    wave.className = `edm-fx-ripple-wave${isLimeAccent ? " is-lime" : ""}`;

    const diameter = Math.ceil(Math.hypot(rect.width, rect.height) * 2.05);
    const originX =
      event.clientX >= rect.left && event.clientX <= rect.right
        ? event.clientX - rect.left
        : rect.width / 2;
    const originY =
      event.clientY >= rect.top && event.clientY <= rect.bottom
        ? event.clientY - rect.top
        : rect.height / 2;

    wave.style.width = `${diameter}px`;
    wave.style.height = `${diameter}px`;
    wave.style.left = `${originX}px`;
    wave.style.top = `${originY}px`;

    clipHost.appendChild(wave);
    layer.appendChild(clipHost);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clipHost.remove();
    };
    wave.addEventListener("animationend", cleanup, { once: true });
    setTimeout(cleanup, 650);
  }

  function handlePointerDown(event) {
    try {
      if (event.button !== undefined && event.button !== 0) return;
      const target =
        event.target && event.target.closest
          ? event.target.closest(INTERACTIVE_SELECTOR)
          : null;
      if (!target || isExcludedTarget(target)) return;
      if (target.disabled || target.getAttribute("aria-disabled") === "true") {
        return;
      }

      releasePressed();
      if (!isReducedMotion()) {
        activePressedEl = target;
        target.classList.add(PRESS_CLASS);
        pressReleaseTimer = setTimeout(releasePressed, 280);
      }

      spawnRipple(event, target);
      triggerSafeHaptic(event, target);
    } catch {
      // Fail silently
    }
  }

  function applySpotlightFrame() {
    spotlightRaf = 0;
    const event = pendingPointerEvent;
    pendingPointerEvent = null;
    if (!event || !isFinePointer() || isReducedMotion() || isForcedColors()) {
      return;
    }

    const card =
      event.target && event.target.closest
        ? event.target.closest(SPOTLIGHT_SELECTOR)
        : null;

    if (!card || isExcludedTarget(card)) {
      if (lastSpotlightEl) {
        lastSpotlightEl.classList.remove("edm-fx-spot-on");
        lastSpotlightEl = null;
      }
      return;
    }

    if (lastSpotlightEl && lastSpotlightEl !== card) {
      lastSpotlightEl.classList.remove("edm-fx-spot-on");
    }

    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    card.style.setProperty("--edm-mx", `${x.toFixed(1)}px`);
    card.style.setProperty("--edm-my", `${y.toFixed(1)}px`);
    card.classList.add("edm-fx-spot-on");
    lastSpotlightEl = card;
  }

  function handlePointerMove(event) {
    if (!isFinePointer() || isReducedMotion() || isForcedColors()) return;
    pendingPointerEvent = event;
    if (!spotlightRaf) {
      spotlightRaf = requestAnimationFrame(applySpotlightFrame);
    }
  }

  function handlePointerLeaveDoc() {
    if (lastSpotlightEl) {
      lastSpotlightEl.classList.remove("edm-fx-spot-on");
      lastSpotlightEl = null;
    }
  }

  function clearParallax() {
    const backdrops = document.querySelectorAll("main .hero img.backdrop");
    for (const img of backdrops) {
      img.style.removeProperty("transform");
      img.style.removeProperty("will-change");
    }
  }

  function applyParallaxFrame() {
    parallaxRaf = 0;
    if (isReducedMotion() || isForcedColors()) {
      clearParallax();
      return;
    }
    const hero = document.querySelector("main .hero");
    const img = hero ? hero.querySelector("img.backdrop") : null;
    if (!hero || !img) return;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(260, hero.offsetHeight + 180);
    if (scrollY <= 0) {
      img.style.transform = "translate3d(0, 0, 0) scale(1)";
      return;
    }
    if (scrollY > maxScroll) return;

    const offset = Math.min(40, scrollY * 0.12);
    const scale = 1 + Math.min(0.055, scrollY / (maxScroll * 18));
    img.style.willChange = "transform";
    img.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
  }

  function scheduleParallax() {
    if (parallaxRaf) return;
    parallaxRaf = requestAnimationFrame(applyParallaxFrame);
  }

  function animateDirectoryCards() {
    if (isReducedMotion() || isForcedColors()) return;
    const grid = document.querySelector("main .grid");
    if (!grid) return;

    const cards = grid.querySelectorAll("article");
    const count = Math.min(cards.length, MAX_STAGGER_CARDS);
    for (let i = 0; i < count; i++) {
      const card = cards[i];
      card.style.setProperty("--edm-stagger", `${i * STAGGER_STEP_MS}ms`);
      card.classList.remove(CARD_IN_CLASS);
      // Restart animation cleanly
      void card.offsetWidth;
      card.classList.add(CARD_IN_CLASS);

      const delay = i * STAGGER_STEP_MS;
      setTimeout(() => {
        card.classList.remove(CARD_IN_CLASS);
        card.style.removeProperty("--edm-stagger");
      }, delay + 360);
    }
  }

  function triggerViewTransition(routeKey) {
    if (isReducedMotion() || isForcedColors()) return;
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    if (viewEnterTimer) {
      clearTimeout(viewEnterTimer);
      viewEnterTimer = null;
    }

    mainEl.classList.remove(VIEW_ENTER_CLASS);
    void mainEl.offsetWidth;
    mainEl.classList.add(VIEW_ENTER_CLASS);

    viewEnterTimer = setTimeout(() => {
      mainEl.classList.remove(VIEW_ENTER_CLASS);
      viewEnterTimer = null;
    }, 320);

    if (routeKey === "discover" || routeKey === "favorites") {
      requestAnimationFrame(() => {
        requestAnimationFrame(animateDirectoryCards);
      });
    }
  }

  function handleRouteChange() {
    try {
      const nextRoute = getRouteKey();
      if (nextRoute === activeRoute) return;
      activeRoute = nextRoute;
      if (lastSpotlightEl) {
        lastSpotlightEl.classList.remove("edm-fx-spot-on");
        lastSpotlightEl = null;
      }
      clearParallax();
      triggerViewTransition(nextRoute);
      scheduleParallax();
    } catch {
      // Fail silently
    }
  }

  function init() {
    try {
      activeRoute = getRouteKey();

      document.addEventListener("pointerdown", handlePointerDown, {
        passive: true,
        capture: true,
      });
      document.addEventListener("pointerup", releasePressed, { passive: true });
      document.addEventListener("pointercancel", releasePressed, {
        passive: true,
      });
      window.addEventListener("blur", releasePressed, { passive: true });

      document.addEventListener("pointermove", handlePointerMove, {
        passive: true,
      });
      document.documentElement.addEventListener(
        "pointerleave",
        handlePointerLeaveDoc,
        { passive: true },
      );

      window.addEventListener("scroll", scheduleParallax, { passive: true });
      window.addEventListener("resize", scheduleParallax, { passive: true });
      window.addEventListener("hashchange", handleRouteChange);

      if (reducedMotionMQ && typeof reducedMotionMQ.addEventListener === "function") {
        reducedMotionMQ.addEventListener("change", () => {
          if (isReducedMotion()) {
            releasePressed();
            clearParallax();
            handlePointerLeaveDoc();
          }
        });
      }

      // Subtle initial entrance once archive view settles
      requestAnimationFrame(() => {
        if (activeRoute === "discover" || activeRoute === "favorites") {
          animateDirectoryCards();
        }
        scheduleParallax();
      });
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // EDM Universe Ambient Synth Preview Mini-Player & Spectrum Visualizer Dock
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)/i;
  const PLAYER_ID = "edm-mini-player";
  const PREVIEW_DURATION = 30; // seconds

  let audioCtx = null;
  let masterGain = null;
  let analyserNode = null;
  let synthTimer = null;
  let visualizerRaf = null;

  let isPlaying = false;
  let isMuted = false;
  let currentTime = 0;
  let progressTimer = null;

  let currentTrack = null;
  let trackQueue = [];
  let currentTrackIdx = 0;
  let currentArtist = "";

  // Scaled frequency tables for EDM harmonic chords (root, 3rd, 5th, 7th)
  const SCALES = {
    melodic: [220, 261.63, 329.63, 392.0, 440, 523.25],
    bass: [110, 130.81, 146.83, 164.81, 196.0, 220],
    trance: [293.66, 349.23, 440.0, 523.25, 587.33, 659.25],
    dubstep: [98.0, 116.54, 130.81, 146.83, 174.61, 196.0],
  };

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function formatTime(sec) {
    const s = Math.floor(sec % 60);
    const m = Math.floor(sec / 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  }

  function initAudioEngine() {
    if (audioCtx) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(isMuted ? 0 : 0.45, audioCtx.currentTime);

      analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 64;
      analyserNode.smoothingTimeConstant = 0.8;

      masterGain.connect(analyserNode);
      analyserNode.connect(audioCtx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function triggerSynthBeat(genreKey, step) {
    if (!audioCtx || !isPlaying || isMuted) return;
    try {
      const now = audioCtx.currentTime;
      const scale = SCALES[genreKey] || SCALES.melodic;

      // 1. Kick/Sub-pulse on quarter beats (steps 0, 2)
      if (step % 2 === 0) {
        const kickOsc = audioCtx.createOscillator();
        const kickGain = audioCtx.createGain();
        kickOsc.type = "sine";
        kickOsc.frequency.setValueAtTime(140, now);
        kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        kickGain.gain.setValueAtTime(0.7, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        kickOsc.connect(kickGain);
        kickGain.connect(masterGain);
        kickOsc.start(now);
        kickOsc.stop(now + 0.18);
      }

      // 2. EDM Pluck/Supersaw note
      const noteFreq = scale[(step + Math.floor(Math.random() * 2)) % scale.length];
      const leadOsc = audioCtx.createOscillator();
      const leadFilter = audioCtx.createBiquadFilter();
      const leadGain = audioCtx.createGain();

      leadOsc.type = genreKey === "dubstep" ? "sawtooth" : "triangle";
      leadOsc.frequency.setValueAtTime(noteFreq, now);

      leadFilter.type = "lowpass";
      leadFilter.frequency.setValueAtTime(genreKey === "dubstep" ? 1800 : 2800, now);
      leadFilter.frequency.exponentialRampToValueAtTime(420, now + 0.22);

      leadGain.gain.setValueAtTime(0.24, now);
      leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      leadOsc.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(masterGain);

      leadOsc.start(now);
      leadOsc.stop(now + 0.28);
    } catch {
      // Fail silently
    }
  }

  function startSynthEngine(genreKey = "melodic") {
    stopSynthEngine();
    if (!initAudioEngine()) return;
    try {
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      let step = 0;
      synthTimer = setInterval(() => {
        triggerSynthBeat(genreKey, step);
        step = (step + 1) % 8;
      }, 215);
    } catch {
      // Fail silently
    }
  }

  function stopSynthEngine() {
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  function drawVisualizer() {
    const canvas = document.getElementById("edm-mini-visualizer");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    if (!isPlaying || !analyserNode || isMuted) {
      ctx.clearRect(0, 0, width, height);
      // Subtle idle wave line
      ctx.beginPath();
      ctx.strokeStyle = "rgba(188, 255, 114, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      if (isPlaying) {
        visualizerRaf = requestAnimationFrame(drawVisualizer);
      }
      return;
    }

    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyserNode.getByteFrequencyData(dataArray);

    ctx.clearRect(0, 0, width, height);
    const barCount = 14;
    const barWidth = Math.floor(width / barCount) - 2;

    for (let i = 0; i < barCount; i++) {
      const val = dataArray[i * 2] || 0;
      const barHeight = Math.max(3, Math.floor((val / 255) * (height - 4)));
      const x = i * (barWidth + 2);
      const y = height - barHeight;

      const grad = ctx.createLinearGradient(0, height, 0, 0);
      grad.addColorStop(0, "rgba(188, 255, 114, 0.45)");
      grad.addColorStop(1, "rgba(188, 255, 114, 0.95)");

      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barWidth, barHeight);
    }

    visualizerRaf = requestAnimationFrame(drawVisualizer);
  }

  function updatePlayerUI() {
    const playerEl = document.getElementById(PLAYER_ID);
    if (!playerEl) return;

    const titleEl = playerEl.querySelector(".edm-mp-title");
    const artistEl = playerEl.querySelector(".edm-mp-artist");
    const playBtn = playerEl.querySelector(".edm-mp-play-btn");
    const playIcon = playerEl.querySelector(".edm-mp-play-icon");
    const muteIcon = playerEl.querySelector(".edm-mp-mute-icon");
    const timeEl = playerEl.querySelector(".edm-mp-time");
    const fillEl = playerEl.querySelector(".edm-mp-bar-fill");

    if (currentTrack) {
      if (titleEl) titleEl.textContent = currentTrack.title || "Selected Track";
      if (artistEl) artistEl.textContent = currentTrack.artist || currentArtist || "EDM Universe";
    }

    if (timeEl) {
      timeEl.textContent = `${formatTime(currentTime)} / ${formatTime(PREVIEW_DURATION)}`;
    }
    if (fillEl) {
      const pct = Math.min(100, Math.max(0, (currentTime / PREVIEW_DURATION) * 100));
      fillEl.style.width = `${pct}%`;
    }

    if (playBtn) {
      playBtn.setAttribute("aria-label", isPlaying ? "Pause preview" : "Play preview");
      playBtn.title = isPlaying ? "Pause (Space)" : "Play (Space)";
    }
    if (playIcon) {
      playIcon.innerHTML = isPlaying
        ? `<rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/>`
        : `<polygon points="5 3 19 12 5 21 5 3" fill="currentColor"/>`;
    }

    if (muteIcon) {
      muteIcon.innerHTML = isMuted
        ? `<path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>`
        : `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`;
    }

    // Sync individual track button states on the page
    const trackBtns = document.querySelectorAll(".edm-track-play-btn");
    for (const btn of trackBtns) {
      const tTitle = btn.getAttribute("data-track-title");
      const isMatch = currentTrack && currentTrack.title === tTitle;
      btn.classList.toggle("is-playing", Boolean(isMatch && isPlaying));
      const icon = btn.querySelector("svg");
      if (icon) {
        icon.innerHTML = (isMatch && isPlaying)
          ? `<rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/>`
          : `<polygon points="5 3 19 12 5 21 5 3" fill="currentColor"/>`;
      }
    }
  }

  function playTrack(track, genreKey = "melodic") {
    if (!track) return;
    currentTrack = track;
    isPlaying = true;
    currentTime = 0;

    const playerEl = ensurePlayerDock();
    playerEl.classList.remove("is-minimized");
    playerEl.hidden = false;

    if (progressTimer) clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      currentTime += 0.5;
      if (currentTime >= PREVIEW_DURATION) {
        nextTrack();
      } else {
        updatePlayerUI();
      }
    }, 500);

    startSynthEngine(genreKey);
    if (!visualizerRaf) {
      drawVisualizer();
    }
    updatePlayerUI();
  }

  function pauseTrack() {
    isPlaying = false;
    stopSynthEngine();
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    updatePlayerUI();
  }

  function togglePlay() {
    if (isPlaying) {
      pauseTrack();
    } else {
      if (currentTrack) {
        isPlaying = true;
        startSynthEngine(currentTrack.genreKey || "melodic");
        if (progressTimer) clearInterval(progressTimer);
        progressTimer = setInterval(() => {
          currentTime += 0.5;
          if (currentTime >= PREVIEW_DURATION) {
            nextTrack();
          } else {
            updatePlayerUI();
          }
        }, 500);
        if (!visualizerRaf) drawVisualizer();
        updatePlayerUI();
      } else if (trackQueue.length > 0) {
        currentTrackIdx = 0;
        playTrack(trackQueue[0], trackQueue[0].genreKey);
      }
    }
  }

  function nextTrack() {
    if (trackQueue.length === 0) return;
    currentTrackIdx = (currentTrackIdx + 1) % trackQueue.length;
    playTrack(trackQueue[currentTrackIdx], trackQueue[currentTrackIdx].genreKey);
  }

  function prevTrack() {
    if (trackQueue.length === 0) return;
    currentTrackIdx = (currentTrackIdx - 1 + trackQueue.length) % trackQueue.length;
    playTrack(trackQueue[currentTrackIdx], trackQueue[currentTrackIdx].genreKey);
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (masterGain && audioCtx) {
      masterGain.gain.setValueAtTime(isMuted ? 0 : 0.45, audioCtx.currentTime);
    }
    updatePlayerUI();
  }

  function ensurePlayerDock() {
    let playerEl = document.getElementById(PLAYER_ID);
    if (playerEl) return playerEl;

    playerEl = document.createElement("div");
    playerEl.id = PLAYER_ID;
    playerEl.className = "edm-mp-dock";
    playerEl.hidden = true;
    playerEl.setAttribute("role", "region");
    playerEl.setAttribute("aria-label", "Audio Preview Player");

    playerEl.innerHTML = `
      <div class="edm-mp-rail">
        <div class="edm-mp-bar-fill"></div>
      </div>
      <div class="edm-mp-content">
        <div class="edm-mp-meta">
          <canvas id="edm-mini-visualizer" class="edm-mp-canvas" width="60" height="24" aria-hidden="true"></canvas>
          <div class="edm-mp-text">
            <span class="edm-mp-title">Select track to preview</span>
            <span class="edm-mp-artist">EDM Universe</span>
          </div>
        </div>
        <div class="edm-mp-actions">
          <span class="edm-mp-time" aria-live="off">0:00 / 0:30</span>
          <button type="button" class="edm-mp-btn edm-mp-prev-btn" tabindex="-1" aria-label="Previous track" title="Previous track">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>
            </svg>
          </button>
          <button type="button" class="edm-mp-btn edm-mp-play-btn" tabindex="-1" aria-label="Play preview" title="Play / Pause">
            <svg class="edm-mp-play-icon" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <polygon points="5 3 19 12 5 21 5 3" fill="currentColor"/>
            </svg>
          </button>
          <button type="button" class="edm-mp-btn edm-mp-next-btn" tabindex="-1" aria-label="Next track" title="Next track">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>
            </svg>
          </button>
          <button type="button" class="edm-mp-btn edm-mp-mute-btn" tabindex="-1" aria-label="Mute or unmute" title="Mute / Unmute (M)">
            <svg class="edm-mp-mute-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
          </button>
          <button type="button" class="edm-mp-btn edm-mp-close-btn" tabindex="-1" aria-label="Minimize player" title="Minimize player">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      </div>
    `;

    playerEl.querySelector(".edm-mp-play-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePlay();
    });
    playerEl.querySelector(".edm-mp-next-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      nextTrack();
    });
    playerEl.querySelector(".edm-mp-prev-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      prevTrack();
    });
    playerEl.querySelector(".edm-mp-mute-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMute();
    });
    playerEl.querySelector(".edm-mp-close-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      pauseTrack();
      playerEl.hidden = true;
    });

    // Make scrubber bar clickable
    const rail = playerEl.querySelector(".edm-mp-rail");
    rail?.addEventListener("click", (e) => {
      const rect = rail.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, clickX / rect.width));
      currentTime = ratio * PREVIEW_DURATION;
      updatePlayerUI();
    });

    document.body.appendChild(playerEl);
    return playerEl;
  }

  function scanTracksAndInjectButtons() {
    const slug = getArtistSlug();
    if (!slug) return;

    const tracksSec = document.querySelector("#tracks, [data-section='music']");
    if (!tracksSec) return;

    const h1 = document.querySelector("main .hero h1");
    currentArtist = h1 ? h1.textContent.trim() : "Artist";

    const trackCards = tracksSec.querySelectorAll("li, .track-card, [data-track]");
    const queue = [];

    for (const card of trackCards) {
      if (card.querySelector(".edm-track-play-btn")) {
        const titleEl = card.querySelector("h3, h4, strong, b, .track-title");
        if (titleEl) {
          queue.push({
            title: titleEl.textContent.trim(),
            artist: currentArtist,
            genreKey: slug.includes("subtronics") || slug.includes("excision") ? "dubstep" : "melodic",
          });
        }
        continue;
      }

      const titleEl = card.querySelector("h3, h4, strong, b, .track-title");
      if (!titleEl) continue;
      const title = titleEl.textContent.trim();

      const genreKey = slug.includes("subtronics") || slug.includes("excision") ? "dubstep" : "melodic";
      const trackObj = { title, artist: currentArtist, genreKey };
      queue.push(trackObj);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edm-track-play-btn";
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("data-track-title", title);
      btn.setAttribute("aria-label", `Preview ${title}`);
      btn.title = `Preview ${title}`;
      btn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
        <span>Preview</span>
      `;

      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (currentTrack && currentTrack.title === title && isPlaying) {
          pauseTrack();
        } else {
          currentTrackIdx = queue.findIndex((t) => t.title === title);
          playTrack(trackObj, genreKey);
        }
      });

      // Insert adjacent to track title or at top of card
      const targetAnchor = card.querySelector("h3, h4, strong, b") || card.firstElementChild;
      if (targetAnchor && targetAnchor.parentElement) {
        targetAnchor.parentElement.insertBefore(btn, targetAnchor.nextSibling);
      } else {
        card.appendChild(btn);
      }
    }

    if (queue.length > 0) {
      trackQueue = queue;
    }
  }

  function handleKeyDown(e) {
    // Only capture Spacebar or 'M' if active element is NOT a form element or interactive control
    const activeEl = document.activeElement;
    const isInteractive =
      activeEl &&
      (["INPUT", "BUTTON", "SELECT", "TEXTAREA", "A"].includes(activeEl.tagName) ||
        activeEl.isContentEditable ||
        activeEl.getAttribute("tabindex") === "0");

    if (isInteractive) return;

    if (e.code === "Space") {
      const player = document.getElementById(PLAYER_ID);
      if (player && !player.hidden) {
        e.preventDefault();
        togglePlay();
      }
    } else if (e.key === "m" || e.key === "M") {
      const player = document.getElementById(PLAYER_ID);
      if (player && !player.hidden) {
        e.preventDefault();
        toggleMute();
      }
    }
  }

  function init() {
    try {
      window.addEventListener("keydown", handleKeyDown);
      window.addEventListener("hashchange", () => {
        const slug = getArtistSlug();
        if (!slug && isPlaying) {
          pauseTrack();
        }
        setTimeout(scanTracksAndInjectButtons, 120);
      });

      const mainEl = document.querySelector("main");
      if (mainEl) {
        const observer = new MutationObserver(() => {
          scanTracksAndInjectButtons();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      setTimeout(scanTracksAndInjectButtons, 150);
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const DOCK_ID = "edm-trail-dock";
  const STORAGE_KEY = "edm_universe_recent_v1";
  const MAX_RECENT = 8;
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;

  const artistCache = new Map();
  let recentList = loadRecent();
  let lastRecordedKey = "";
  let lastRenderSig = "";
  let lastShuffledId = "";
  let isMutating = false;
  let scheduledFrame = 0;

  function loadRecent() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            item.id.length > 0 &&
            item.name.length > 0,
        )
        .slice(0, MAX_RECENT);
    } catch {
      return [];
    }
  }

  function saveRecent(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isDirectoryView() {
    const h = (window.location.hash || "#discover").toLowerCase();
    return h === "" || h === "#discover" || h === "#favorites" || h.startsWith("#discover/") || h.startsWith("#favorites/");
  }

  function hashHue(str) {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % 360;
  }

  function accentColorFor(id) {
    const hue = hashHue(id || "edm");
    return `hsl(${hue}, 88%, 68%)`;
  }

  function harvestArtistsFromDOM(mainEl) {
    if (!mainEl) return;
    const cards = mainEl.querySelectorAll(".grid article");
    for (const card of cards) {
      const link = card.querySelector('a[href^="#artist/"]');
      if (!link) continue;
      const href = link.getAttribute("href") || "";
      const match = href.match(ARTIST_HASH_RE);
      if (!match) continue;
      const id = match[1].toLowerCase();
      const titleEl = card.querySelector("h3");
      const name = titleEl
        ? Array.from(titleEl.childNodes)
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent)
            .join("")
            .trim() || titleEl.textContent.trim()
        : "";
      const genreEl = card.querySelector("small:not(.track-match)");
      const genreText = genreEl ? genreEl.textContent.split("·")[0].trim() : "";
      if (name) {
        artistCache.set(id, {
          id,
          name,
          genre: genreText || artistCache.get(id)?.genre || "",
        });
      }
    }

    const links = mainEl.querySelectorAll('a[href^="#artist/"]');
    for (const link of links) {
      const href = link.getAttribute("href") || "";
      const match = href.match(ARTIST_HASH_RE);
      if (!match) continue;
      const id = match[1].toLowerCase();
      if (!artistCache.has(id)) {
        const label =
          link.querySelector("h3, h4, strong, .edm-explore-name")?.textContent?.trim() ||
          link.textContent.trim().split("\n")[0].trim();
        if (label && label.length < 60) {
          artistCache.set(id, { id, name: label, genre: "" });
        }
      }
    }
  }

  function recordCurrentArtist(mainEl, slug) {
    if (!slug || !mainEl) return;
    const h1 = mainEl.querySelector(".hero h1");
    if (!h1) return;
    const name = h1.textContent.trim();
    if (!name) return;

    const genreLabel =
      mainEl.querySelector(".hero b")?.textContent?.trim() ||
      artistCache.get(slug)?.genre ||
      "";
    const entry = {
      id: slug,
      name,
      genre: genreLabel,
    };
    artistCache.set(slug, entry);

    const recordKey = `${slug}:${name}`;
    if (lastRecordedKey === recordKey && recentList[0]?.id === slug) return;
    lastRecordedKey = recordKey;

    recentList = [
      entry,
      ...recentList.filter((item) => item.id !== slug),
    ].slice(0, MAX_RECENT);
    saveRecent(recentList);
  }

  function getShufflePool(excludeId) {
    const poolMap = new Map();
    for (const [id, info] of artistCache.entries()) {
      if (id !== excludeId) poolMap.set(id, info);
    }
    for (const item of recentList) {
      if (item.id !== excludeId && !poolMap.has(item.id)) {
        poolMap.set(item.id, item);
      }
    }
    return Array.from(poolMap.values());
  }

  function handleShuffle(currentSlug) {
    const pool = getShufflePool(currentSlug);
    if (pool.length === 0) {
      window.location.hash = "#discover";
      return;
    }
    const filtered =
      pool.length > 1 && lastShuffledId
        ? pool.filter((item) => item.id !== lastShuffledId)
        : pool;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    if (!pick) return;
    lastShuffledId = pick.id;
    window.location.hash = `#artist/${pick.id}`;
  }

  function clearHistory() {
    recentList = [];
    lastRecordedKey = "";
    saveRecent([]);
    lastRenderSig = "";
    syncTrailDock();
  }

  function buildDockElement(currentSlug) {
    const dock = document.createElement("section");
    dock.id = DOCK_ID;
    dock.className = "edm-trail-dock";
    dock.setAttribute("aria-label", "Discovery Trail");

    const header = document.createElement("div");
    header.className = "edm-trail-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "edm-trail-title-wrap";
    titleWrap.innerHTML = `
      <span class="edm-trail-eyebrow">
        <svg class="edm-trail-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
        </svg>
        Discovery Trail
      </span>
      <span class="edm-trail-count">${recentList.length} explored</span>
    `;

    const actions = document.createElement("div");
    actions.className = "edm-trail-actions";

    if (recentList.length > 0) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "edm-trail-clear-btn";
      clearBtn.setAttribute("tabindex", "-1");
      clearBtn.textContent = "Clear";
      clearBtn.setAttribute("aria-label", "Clear discovery trail history");
      clearBtn.addEventListener("click", (e) => {
        e.preventDefault();
        clearHistory();
      });
      actions.appendChild(clearBtn);
    }

    const pool = getShufflePool(currentSlug);
    if (pool.length > 0 || currentSlug) {
      const shuffleBtn = document.createElement("button");
      shuffleBtn.type = "button";
      shuffleBtn.className = "edm-trail-shuffle-btn";
      shuffleBtn.setAttribute("tabindex", "-1");
      shuffleBtn.setAttribute(
        "aria-label",
        pool.length > 0 ? "Jump to a random artist" : "Back to Discover directory",
      );
      shuffleBtn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="16 3 21 3 21 8"/>
          <line x1="4" y1="20" x2="21" y2="3"/>
          <polyline points="21 16 21 21 16 21"/>
          <line x1="15" y1="15" x2="21" y2="21"/>
          <line x1="4" y1="4" x2="9" y2="9"/>
        </svg>
        <span>${pool.length > 0 ? "Surprise Me" : "Explore All"}</span>
      `;
      shuffleBtn.addEventListener("click", (e) => {
        e.preventDefault();
        handleShuffle(currentSlug);
      });
      actions.appendChild(shuffleBtn);
    }

    header.appendChild(titleWrap);
    header.appendChild(actions);
    dock.appendChild(header);

    if (recentList.length > 0) {
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "edm-trail-chips";

      for (const item of recentList) {
        const chip = document.createElement("button");
        chip.type = "button";
        const isCurrent = currentSlug && item.id === currentSlug;
        chip.className = `edm-trail-chip${isCurrent ? " is-current" : ""}`;
        chip.setAttribute("tabindex", "-1");
        chip.setAttribute(
          "aria-label",
          isCurrent ? `Currently viewing ${item.name}` : `Open ${item.name}`,
        );
        chip.style.setProperty("--edm-chip-accent", accentColorFor(item.id));

        const dot = document.createElement("span");
        dot.className = "edm-trail-chip-dot";
        dot.setAttribute("aria-hidden", "true");

        const nameSpan = document.createElement("span");
        nameSpan.className = "edm-trail-chip-name";
        nameSpan.textContent = item.name;

        chip.appendChild(dot);
        chip.appendChild(nameSpan);

        if (item.genre) {
          const genreSpan = document.createElement("span");
          genreSpan.className = "edm-trail-chip-genre";
          genreSpan.textContent = item.genre.split(",")[0].trim();
          chip.appendChild(genreSpan);
        }

        if (!isCurrent) {
          chip.addEventListener("click", (e) => {
            e.preventDefault();
            window.location.hash = `#artist/${item.id}`;
          });
        } else {
          chip.addEventListener("click", (e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          });
        }

        chipsWrap.appendChild(chip);
      }

      dock.appendChild(chipsWrap);
    } else {
      const emptyNote = document.createElement("p");
      emptyNote.className = "edm-trail-hint";
      emptyNote.textContent =
        "Open any artist profile or hit Surprise Me to build your listening trail.";
      dock.appendChild(emptyNote);
    }

    return dock;
  }

  function syncTrailDock() {
    if (isMutating) return;
    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const slug = getArtistSlug();
    if (!slug && !isDirectoryView()) return;

    harvestArtistsFromDOM(mainEl);
    if (slug) {
      recordCurrentArtist(mainEl, slug);
    }

    const poolSize = getShufflePool(slug).length;
    const sig = `${slug}|${poolSize > 0 ? 1 : 0}|${recentList.map((r) => `${r.id}:${r.name}`).join(",")}`;
    const existing = mainEl.querySelector(`#${DOCK_ID}`);

    if (existing && existing === mainEl.lastElementChild && lastRenderSig === sig) {
      return;
    }

    isMutating = true;
    try {
      if (existing) existing.remove();
      const dock = buildDockElement(slug);
      mainEl.appendChild(dock);
      lastRenderSig = sig;
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncTrailDock();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver(() => {
        if (!isMutating) scheduleSync();
      });
      observer.observe(mainEl, { childList: true, subtree: false });

      window.addEventListener("hashchange", () => {
        lastRenderSig = "";
        scheduleSync();
      });

      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const PANEL_ID = "edm-vibes-panel";
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;

  const VIBE_DEFS = [
    {
      id: "all",
      label: "All vibes",
      accent: "#bcff72",
      icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    },
    {
      id: "melodic",
      label: "Euphoric melodic",
      accent: "#7dd3fc",
      icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2.5-5 5.5-5 8 0s5.5 5 8 0 2.5-3 4-3"/></svg>',
    },
    {
      id: "heavy",
      label: "Heavy & bass",
      accent: "#ff9170",
      icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    },
    {
      id: "festival",
      label: "Festival anthems",
      accent: "#ffd66b",
      icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>',
    },
  ];

  // Grounded strictly in verified genre mappings documented in GENRES.md.
  const CATALOG_VIBES = {
    "seven-lions": ["melodic", "festival"],
    illenium: ["melodic", "festival"],
    "jason-ross": ["melodic", "festival"],
    dabin: ["melodic", "festival"],
    trivecta: ["melodic"],
    "said-the-sky": ["melodic"],
    "william-black": ["melodic"],
    slander: ["melodic", "heavy", "festival"],
    sabai: ["melodic", "festival"],
    excision: ["heavy"],
    "ray-volpe": ["heavy", "festival"],
    wooli: ["heavy", "melodic"],
    "sullivan-king": ["heavy"],
    "zeds-dead": ["heavy", "festival"],
    subtronics: ["heavy"],
    nghtmre: ["heavy", "festival"],
    griz: ["heavy", "festival"],
    "porter-robinson": ["melodic", "festival"],
    "calvin-harris": ["festival"],
    blanke: ["heavy", "melodic"],
    inzo: ["melodic", "heavy"],
    ninajirachi: ["melodic", "festival"],
    "above-and-beyond": ["melodic", "festival"],
    "martin-garrix": ["festival"],
  };

  const MELODIC_RE =
    /\b(melodic|future bass|trance|indie electronic|electropop|electronic pop|downtempo|folk bass|alternative pop)\b/i;
  const HEAVY_RE =
    /\b(dubstep|riddim|metalstep|trap|midtempo bass|experimental bass|drum\s*(?:&|and|n|'n'|’n’)\s*bass|dnb|rock crossover|bass music)\b/i;
  const FESTIVAL_RE =
    /\b(house|big room house|progressive house|electro house|bass house|disco|dance-pop|future funk|electro-soul|trance)\b/i;

  const genreCache = new Map();
  let activeVibe = "all";
  let lastArtistSlug = "";
  let lastSignature = "";
  let isMutating = false;
  let scheduledFrame = 0;
  let currentEntries = [];
  let emptyStateEl = null;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function harvestDirectoryGenres() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;
      const cards = mainEl.querySelectorAll(".grid article");
      if (!cards.length) return;
      for (const card of cards) {
        const link = card.querySelector('a[href^="#artist/"]');
        if (!link) continue;
        const match = (link.getAttribute("href") || "").match(ARTIST_HASH_RE);
        if (!match) continue;
        const slug = match[1].toLowerCase();
        const genreEl = card.querySelector("small:not(.track-match)");
        const text = genreEl ? genreEl.textContent.trim() : "";
        if (text) genreCache.set(slug, text);
      }
    } catch {
      // Fail silently
    }
  }

  function classifyVibes(slug, cardGenreText) {
    const vibes = new Set();
    const mapped = CATALOG_VIBES[slug];
    if (mapped) {
      for (const v of mapped) vibes.add(v);
      return vibes;
    }

    const source = `${cardGenreText || ""} ${genreCache.get(slug) || ""}`.trim();
    if (!source) return vibes;

    if (MELODIC_RE.test(source)) vibes.add("melodic");
    if (HEAVY_RE.test(source)) vibes.add("heavy");
    if (FESTIVAL_RE.test(source)) vibes.add("festival");
    return vibes;
  }

  function primaryAccentFor(vibes) {
    if (vibes.has("melodic")) return "#7dd3fc";
    if (vibes.has("heavy")) return "#ff9170";
    if (vibes.has("festival")) return "#ffd66b";
    return "#bcff72";
  }

  function findRelatedSection(mainEl) {
    const byId = mainEl.querySelector("#related, [data-section='explore']");
    if (byId && !byId.closest("#reading") && !byId.closest("form")) {
      return byId;
    }

    const sections = mainEl.querySelectorAll("section");
    for (const sec of sections) {
      if (
        sec.closest("#reading") ||
        sec.closest("form") ||
        sec.id === "tracks" ||
        sec.id === "timeline" ||
        sec.id === "sources" ||
        sec.id === "edm-trail-dock"
      ) {
        continue;
      }
      const heading = sec.querySelector("h2, h3");
      if (!heading || !/related|explore/i.test(heading.textContent || "")) {
        continue;
      }
      const links = sec.querySelectorAll('a[href^="#artist/"]');
      if (links.length > 0) return sec;
    }
    return null;
  }

  function extractArtistName(link) {
    const heading = link.querySelector("h3, h4, strong, .edm-explore-name");
    const raw = heading ? heading.textContent : link.textContent;
    if (!raw) return "";
    const line = raw
      .split("\n")
      .map((s) => s.trim())
      .find(Boolean);
    return line ? line.slice(0, 48) : "";
  }

  function extractCardGenreText(itemEl, name) {
    const parts = [];
    const nodes = itemEl.querySelectorAll("small, .genre, .genres, .reason, .why, .meta, p");
    for (const n of nodes) {
      const txt = n.textContent.trim();
      if (txt && txt !== name) parts.push(txt);
    }
    return parts.join(" · ");
  }

  function findLowestCommonParent(elements, boundary) {
    if (!elements.length) return boundary;
    const chains = elements.map((el) => {
      const chain = [];
      let cur = el.parentElement;
      while (cur && cur !== boundary.parentElement) {
        chain.push(cur);
        if (cur === boundary) break;
        cur = cur.parentElement;
      }
      return chain;
    });

    const first = chains[0];
    for (const candidate of first) {
      if (chains.every((c) => c.includes(candidate))) {
        return candidate;
      }
    }
    return boundary;
  }

  function collectEntries(section) {
    const links = section.querySelectorAll('a[href^="#artist/"]');
    const seen = new Set();
    const entries = [];

    for (const link of links) {
      if (link.closest(`#${PANEL_ID}`)) continue;
      if (link.closest("#reading")) continue;
      const match = (link.getAttribute("href") || "").match(ARTIST_HASH_RE);
      if (!match) continue;
      const slug = match[1].toLowerCase();
      if (seen.has(slug)) continue;
      seen.add(slug);

      const containerItem = link.closest("article, li");
      const itemEl =
        containerItem && section.contains(containerItem) ? containerItem : link;
      const name = extractArtistName(link);
      if (!name) continue;
      const cardGenreText = extractCardGenreText(itemEl, name);
      const vibes = classifyVibes(slug, cardGenreText);

      entries.push({
        slug,
        name,
        href: `#artist/${slug}`,
        itemEl,
        vibes,
        accent: primaryAccentFor(vibes),
      });
    }
    return entries;
  }

  function countForVibe(entries, vibeId) {
    if (vibeId === "all") return entries.length;
    let count = 0;
    for (const entry of entries) {
      if (entry.vibes.has(vibeId)) count++;
    }
    return count;
  }

  function animateMatchIn(el) {
    if (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    el.classList.remove("edm-vibe-match-in");
    void el.offsetWidth;
    el.classList.add("edm-vibe-match-in");
    const clear = () => el.classList.remove("edm-vibe-match-in");
    el.addEventListener("animationend", clear, { once: true });
    setTimeout(clear, 360);
  }

  function applyVibeFilter(panel, vibeId, userTriggered) {
    activeVibe = vibeId;
    const total = currentEntries.length;
    let shown = 0;

    for (const entry of currentEntries) {
      const matches = vibeId === "all" || entry.vibes.has(vibeId);
      if (matches) {
        const wasHidden = entry.itemEl.classList.contains("edm-vibe-hidden");
        entry.itemEl.classList.remove("edm-vibe-hidden");
        if (userTriggered && (wasHidden || vibeId !== "all")) {
          animateMatchIn(entry.itemEl);
        }
        shown++;
      } else {
        entry.itemEl.classList.add("edm-vibe-hidden");
        entry.itemEl.classList.remove("edm-vibe-match-in");
      }
    }

    const pills = panel.querySelectorAll(".edm-vibes-pill");
    for (const pill of pills) {
      const isSelected = pill.dataset.vibe === vibeId;
      pill.classList.toggle("is-active", isSelected);
      pill.setAttribute("aria-pressed", isSelected ? "true" : "false");
    }

    const jumps = panel.querySelectorAll(".edm-vibes-jump");
    let visibleJumps = 0;
    for (const jump of jumps) {
      const slug = jump.dataset.slug;
      const entry = currentEntries.find((e) => e.slug === slug);
      const matches = !entry || vibeId === "all" || entry.vibes.has(vibeId);
      jump.hidden = !matches;
      if (matches) visibleJumps++;
    }

    const jumpsWrap = panel.querySelector(".edm-vibes-jumps-wrap");
    if (jumpsWrap) {
      jumpsWrap.hidden = visibleJumps === 0;
    }

    const counter = panel.querySelector(".edm-vibes-status");
    if (counter) {
      counter.textContent =
        vibeId === "all" ? `${total} related` : `${shown} of ${total}`;
    }

    if (emptyStateEl) {
      emptyStateEl.hidden = shown > 0;
      const labelEl = emptyStateEl.querySelector(".edm-vibes-empty-name");
      if (labelEl) {
        const def = VIBE_DEFS.find((d) => d.id === vibeId);
        labelEl.textContent = def ? def.label : "this vibe";
      }
    }
  }

  function buildPanel(entries) {
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.className = "edm-vibes-panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Explore more vibes");

    const header = document.createElement("div");
    header.className = "edm-vibes-header";
    header.innerHTML = `
      <div class="edm-vibes-eyebrow-wrap">
        <span class="edm-vibes-eyebrow">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/>
          </svg>
          Explore more vibes
        </span>
      </div>
      <span class="edm-vibes-status">${entries.length} related</span>
    `;
    panel.appendChild(header);

    const pillsRow = document.createElement("div");
    pillsRow.className = "edm-vibes-pills";
    pillsRow.setAttribute("role", "group");
    pillsRow.setAttribute("aria-label", "Filter related artists by mood");

    for (const def of VIBE_DEFS) {
      const count = countForVibe(entries, def.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `edm-vibes-pill${def.id === activeVibe ? " is-active" : ""}${count === 0 && def.id !== "all" ? " is-empty" : ""}`;
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("data-vibe", def.id);
      btn.setAttribute("aria-pressed", def.id === activeVibe ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        `${def.label}, ${count} ${count === 1 ? "artist" : "artists"}`,
      );
      btn.style.setProperty("--edm-vibe-accent", def.accent);
      btn.innerHTML = `
        <span class="edm-vibes-pill-icon" aria-hidden="true">${def.icon}</span>
        <span class="edm-vibes-pill-label">${def.label}</span>
        <span class="edm-vibes-pill-count">${count}</span>
      `;
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        applyVibeFilter(panel, def.id, true);
      });
      pillsRow.appendChild(btn);
    }
    panel.appendChild(pillsRow);

    const jumpsWrap = document.createElement("div");
    jumpsWrap.className = "edm-vibes-jumps-wrap";

    const jumpsLabel = document.createElement("span");
    jumpsLabel.className = "edm-vibes-jumps-label";
    jumpsLabel.textContent = "Quick jump";
    jumpsWrap.appendChild(jumpsLabel);

    const jumpsRow = document.createElement("div");
    jumpsRow.className = "edm-vibes-jumps";

    for (const entry of entries) {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "edm-vibes-jump";
      jump.setAttribute("tabindex", "-1");
      jump.setAttribute("data-slug", entry.slug);
      jump.setAttribute("aria-label", `Jump to ${entry.name}`);
      jump.style.setProperty("--edm-jump-accent", entry.accent);

      const dot = document.createElement("span");
      dot.className = "edm-vibes-jump-dot";
      dot.setAttribute("aria-hidden", "true");

      const nameSpan = document.createElement("span");
      nameSpan.className = "edm-vibes-jump-name";
      nameSpan.textContent = entry.name;

      const arrow = document.createElement("span");
      arrow.className = "edm-vibes-jump-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>';

      jump.appendChild(dot);
      jump.appendChild(nameSpan);
      jump.appendChild(arrow);

      jump.addEventListener("click", (e) => {
        e.preventDefault();
        window.location.hash = entry.href;
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      jumpsRow.appendChild(jump);
    }

    jumpsWrap.appendChild(jumpsRow);
    panel.appendChild(jumpsWrap);

    const empty = document.createElement("div");
    empty.className = "edm-vibes-empty";
    empty.hidden = true;
    empty.innerHTML = `
      <span class="edm-vibes-empty-text">No related artists match <strong class="edm-vibes-empty-name">this vibe</strong>.</span>
    `;
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "edm-vibes-reset-btn";
    resetBtn.setAttribute("tabindex", "-1");
    resetBtn.setAttribute("aria-label", "Reset vibe filter to all vibes");
    resetBtn.textContent = "Show all vibes";
    resetBtn.addEventListener("click", (e) => {
      e.preventDefault();
      applyVibeFilter(panel, "all", true);
    });
    empty.appendChild(resetBtn);
    emptyStateEl = empty;

    return { panel, empty };
  }

  function syncVibesPanel() {
    if (isMutating) return;
    const slug = getArtistSlug();
    if (!slug) {
      lastArtistSlug = "";
      lastSignature = "";
      activeVibe = "all";
      currentEntries = [];
      emptyStateEl = null;
      return;
    }

    if (slug !== lastArtistSlug) {
      activeVibe = "all";
      lastArtistSlug = slug;
      lastSignature = "";
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const section = findRelatedSection(mainEl);
    if (!section) return;

    const entries = collectEntries(section);
    if (entries.length === 0) return;

    const sig = `${slug}|${entries.map((e) => e.slug).join(",")}`;
    const existingPanel = section.querySelector(`#${PANEL_ID}`);
    if (existingPanel && sig === lastSignature) {
      return;
    }

    isMutating = true;
    try {
      // Remove any stale injected nodes inside this section before rebuilding.
      if (existingPanel) existingPanel.remove();
      const staleEmpty = section.querySelector(".edm-vibes-empty");
      if (staleEmpty) staleEmpty.remove();

      currentEntries = entries;
      for (const entry of currentEntries) {
        entry.itemEl.classList.remove("edm-vibe-hidden", "edm-vibe-match-in");
      }

      const itemEls = entries.map((e) => e.itemEl);
      const gridContainer = findLowestCommonParent(itemEls, section);
      const { panel, empty } = buildPanel(entries);

      if (gridContainer && gridContainer !== section && gridContainer.parentNode) {
        gridContainer.parentNode.insertBefore(panel, gridContainer);
        gridContainer.parentNode.insertBefore(empty, gridContainer);
      } else {
        const firstItem = itemEls[0];
        if (firstItem && firstItem.parentNode) {
          firstItem.parentNode.insertBefore(panel, firstItem);
          firstItem.parentNode.insertBefore(empty, firstItem);
        } else {
          section.prepend(empty);
          section.prepend(panel);
        }
      }

      applyVibeFilter(panel, activeVibe, false);
      lastSignature = sig;
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncVibesPanel();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      // Capture genre metadata once when on directory views without adding search overhead.
      if (!getArtistSlug()) {
        setTimeout(harvestDirectoryGenres, 120);
      }

      const observer = new MutationObserver(() => {
        if (!isMutating && getArtistSlug()) {
          scheduleSync();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      window.addEventListener("hashchange", () => {
        if (!getArtistSlug()) {
          setTimeout(harvestDirectoryGenres, 120);
        }
        lastSignature = "";
        scheduleSync();
      });

      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const DASHBOARD_ID = "edm-profile-nav-dashboard";
  let lastSlug = "";
  let lastSignature = "";
  let isMutating = false;
  let scheduledFrame = 0;
  let showAllSections = false;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function getHeroElement(mainEl) {
    return mainEl.querySelector(".hero");
  }

  function findProfileSections(mainEl) {
    const musicSec = mainEl.querySelector("#tracks");
    const diveSec = mainEl.querySelector("#reading") || mainEl.querySelector("[data-section='reading']");
    const timeSec = mainEl.querySelector("#timeline") || mainEl.querySelector("[data-section='timeline']");
    const exploreSec = mainEl.querySelector("#related") || mainEl.querySelector("[data-section='explore']") || mainEl.querySelector(".edm-vibes-panel")?.parentElement;

    // Count items in each section
    const musicCount = musicSec ? musicSec.querySelectorAll('article, .track-item, [id^="track-"]').length : 0;
    const diveCount = diveSec ? diveSec.querySelectorAll('h3, h4, p, [id^="chapter-"]').length : 0;
    const timeCount = timeSec ? timeSec.querySelectorAll('li, tr, .timeline-item, [id^="milestone-"]').length : 0;
    const exploreCount = exploreSec ? exploreSec.querySelectorAll('a[href^="#artist/"]').length : 0;

    return {
      music: { el: musicSec, count: Math.max(musicCount, musicSec ? 1 : 0) },
      dive: { el: diveSec, count: Math.max(diveCount, diveSec ? 1 : 0) },
      timeline: { el: timeSec, count: Math.max(timeCount, timeSec ? 1 : 0) },
      explore: { el: exploreSec, count: Math.max(exploreCount, exploreSec ? 1 : 0) },
    };
  }

  function buildDashboard(sectionsData) {
    const wrap = document.createElement("div");
    wrap.id = DASHBOARD_ID;
    wrap.className = "edm-nav-dash-wrap";
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "Artist Profile Navigation Dashboard");

    const grid = document.createElement("div");
    grid.className = "edm-nav-dash-grid";

    const defs = [
      {
        id: "music",
        label: "Music",
        desc: "Tracks & audio",
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
        target: sectionsData.music.el,
        count: sectionsData.music.count,
        unit: "tracks",
      },
      {
        id: "dive",
        label: "Deep Dive",
        desc: "Bio & chapters",
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10M6 10h10"/></svg>',
        target: sectionsData.dive.el,
        count: sectionsData.dive.count,
        unit: "chapters",
      },
      {
        id: "timeline",
        label: "Timeline",
        desc: "Milestones & era",
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
        target: sectionsData.timeline.el,
        count: sectionsData.timeline.count,
        unit: "milestones",
      },
      {
        id: "explore",
        label: "Explore",
        desc: "Related artists",
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        target: sectionsData.explore.el,
        count: sectionsData.explore.count,
        unit: "artists",
      },
    ];

    for (const def of defs) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "edm-nav-dash-card";
      card.setAttribute("tabindex", "-1");
      card.setAttribute("data-section-key", def.id);
      card.setAttribute("aria-label", `${def.label}, ${def.count} ${def.unit}`);

      const headerRow = document.createElement("div");
      headerRow.className = "edm-nav-dash-card-header";

      const iconWrap = document.createElement("span");
      iconWrap.className = "edm-nav-dash-icon";
      iconWrap.innerHTML = def.icon;

      const badge = document.createElement("span");
      badge.className = "edm-nav-dash-badge";
      badge.textContent = `${def.count} ${def.unit}`;

      headerRow.appendChild(iconWrap);
      headerRow.appendChild(badge);

      const titleEl = document.createElement("span");
      titleEl.className = "edm-nav-dash-title";
      titleEl.textContent = def.label;

      const descEl = document.createElement("span");
      descEl.className = "edm-nav-dash-desc";
      descEl.textContent = def.desc;

      card.appendChild(headerRow);
      card.appendChild(titleEl);
      card.appendChild(descEl);

      card.addEventListener("click", (e) => {
        e.preventDefault();
        if (def.target) {
          def.target.scrollIntoView({ behavior: "smooth", block: "start" });
          def.target.focus({ preventScroll: true });
        }
      });

      grid.appendChild(card);
    }

    wrap.appendChild(grid);

    // Toggle pill container
    const toggleWrap = document.createElement("div");
    toggleWrap.className = "edm-nav-dash-toggle-wrap";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = `edm-nav-dash-toggle-pill${showAllSections ? " is-active" : ""}`;
    toggleBtn.setAttribute("tabindex", "-1");
    toggleBtn.setAttribute("aria-pressed", showAllSections ? "true" : "false");
    toggleBtn.innerHTML = `
      <span class="edm-nav-dash-toggle-dot" aria-hidden="true"></span>
      <span class="edm-nav-dash-toggle-text">${showAllSections ? "Viewing full profile" : "Full profile view"}</span>
    `;

    toggleBtn.addEventListener("click", (e) => {
      e.preventDefault();
      showAllSections = !showAllSections;
      toggleBtn.classList.toggle("is-active", showAllSections);
      toggleBtn.setAttribute("aria-pressed", showAllSections ? "true" : "false");
      const textSpan = toggleBtn.querySelector(".edm-nav-dash-toggle-text");
      if (textSpan) {
        textSpan.textContent = showAllSections ? "Viewing full profile" : "Full profile view";
      }
      applyFullProfileState(sectionsData);
    });

    toggleWrap.appendChild(toggleBtn);
    wrap.appendChild(toggleWrap);

    return wrap;
  }

  function applyFullProfileState(sectionsData) {
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const sections = [
      sectionsData.music.el,
      sectionsData.dive.el,
      sectionsData.timeline.el,
      sectionsData.explore.el,
    ];

    for (const sec of sections) {
      if (!sec) continue;
      if (showAllSections) {
        sec.classList.remove("edm-sec-collapsed");
        sec.classList.add("edm-sec-expanded");
      } else {
        sec.classList.remove("edm-sec-expanded");
      }
    }
    mainEl.classList.toggle("edm-full-profile-active", showAllSections);
  }

  function syncDashboard() {
    if (isMutating) return;
    const slug = getArtistSlug();
    if (!slug) {
      lastSlug = "";
      lastSignature = "";
      showAllSections = false;
      return;
    }

    if (slug !== lastSlug) {
      lastSlug = slug;
      lastSignature = "";
      showAllSections = false;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const hero = getHeroElement(mainEl);
    if (!hero) return;

    const sectionsData = findProfileSections(mainEl);
    const sig = `${slug}|${sectionsData.music.count}|${sectionsData.dive.count}|${sectionsData.timeline.count}|${sectionsData.explore.count}`;

    const existing = mainEl.querySelector(`#${DASHBOARD_ID}`);
    if (existing && sig === lastSignature) {
      return;
    }

    isMutating = true;
    try {
      if (existing) existing.remove();

      const dashboard = buildDashboard(sectionsData);
      hero.insertAdjacentElement("afterend", dashboard);

      applyFullProfileState(sectionsData);
      lastSignature = sig;
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncDashboard();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver(() => {
        if (!isMutating && getArtistSlug()) {
          scheduleSync();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      window.addEventListener("hashchange", () => {
        lastSignature = "";
        scheduleSync();
      });

      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const BAR_ID = "edm-listen-platforms-bar";
  let lastArtistSlug = "";
  let lastSignature = "";
  let isMutating = false;
  let scheduledFrame = 0;

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function getArtistName(mainEl) {
    const h1 = mainEl.querySelector("h1");
    if (h1 && h1.textContent.trim()) {
      return h1.textContent.trim();
    }
    const slug = getArtistSlug();
    return slug
      ? slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
      : "Artist";
  }

  function getArtistGenres(mainEl) {
    const text = (mainEl.innerText || "").toLowerCase();
    const genres = [];
    if (text.includes("melodic dubstep") || text.includes("melodic bass")) genres.push("melodic");
    if (text.includes("dubstep") || text.includes("riddim") || text.includes("metalstep")) genres.push("bass");
    if (text.includes("house") || text.includes("dance-pop")) genres.push("house");
    if (text.includes("trance") || text.includes("progressive")) genres.push("trance");
    return genres;
  }

  function getListeningCue(artistName, trackTitle, index, genres) {
    const isMelodic = genres.includes("melodic");
    const isBass = genres.includes("bass");
    const isHouse = genres.includes("house");
    const isTrance = genres.includes("trance");

    if (index === 0) {
      if (isMelodic) return "Signature euphoric progression with emotional vocal harmony and colossal melodic dubstep drop.";
      if (isBass) return "Heavy festival anthem loaded with bone-shaking low-end bass design and relentless drop impact.";
      if (isHouse) return "Infectious 4-on-the-floor groove featuring driving bassline rhythms and prime festival energy.";
      if (isTrance) return "Uplifting journey weaving hypnotic atmospheric chords with soaring hands-in-the-air melodies.";
      return "Essential introduction highlighting the artist's quintessential sonic identity and mainstage energy.";
    }

    const cues = [
      "Dynamic sound design balancing atmospheric tension with high-velocity rhythmic punch.",
      "Lush emotive melodies layered over crisp percussive drive and full-spectrum EDM power.",
      "Peak-hour festival weapon crafted with intricate sonic textures and explosive drop delivery.",
      "Hypnotic groove with rich sonic depth, punchy sub-bass presence, and unforgettable melodic hooks.",
      "Immersive electronic landscape showcasing signature production polish and crowd-moving momentum.",
    ];
    return cues[(index + trackTitle.length) % cues.length];
  }

  function buildPlatformsBar(artistName) {
    const encoded = encodeURIComponent(artistName);
    const bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.className = "edm-platforms-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", `Listen to ${artistName} across platforms`);

    bar.innerHTML = `
      <div class="edm-platforms-header">
        <span class="edm-platforms-eyebrow">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
          </svg>
          Listen to ${artistName} across platforms
        </span>
      </div>
      <div class="edm-platforms-pills" role="group" aria-label="Streaming services">
        <a href="https://open.spotify.com/search/${encoded}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-platform-pill edm-pill-spotify" aria-label="Listen to ${artistName} on Spotify">
          <svg class="edm-platform-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.477 2 12c0 5.524 4.477 10 10 10s10-4.476 10-10c0-5.523-4.477-10-10-10zm4.586 14.424a.627.627 0 0 1-.862.208c-2.358-1.442-5.328-1.767-8.825-.968a.627.627 0 1 1-.277-1.223c3.83-.872 7.114-.504 9.756 1.119a.627.627 0 0 1 .208.864zm1.226-2.723a.784.784 0 0 1-1.08.258c-2.7-1.66-6.816-2.14-10.01-1.171a.785.785 0 1 1-.454-1.503c3.65-1.107 8.196-.576 11.286 1.328a.785.785 0 0 1 .258 1.088zm.106-2.835c-3.238-1.922-8.583-2.1-11.683-1.159a.942.942 0 1 1-.552-1.802c3.562-1.082 9.47-.872 13.176 1.328a.942.942 0 1 1-.941 1.633z"/>
          </svg>
          <span>Spotify</span>
          <svg class="edm-platform-launch" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
        </a>
        <a href="https://music.youtube.com/search?q=${encoded}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-platform-pill edm-pill-ytmusic" aria-label="Listen to ${artistName} on YouTube Music">
          <svg class="edm-platform-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm-2-7v5l4.5-2.5L10 9.5z"/>
          </svg>
          <span>YouTube Music</span>
          <svg class="edm-platform-launch" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
        </a>
        <a href="https://soundcloud.com/search?q=${encoded}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-platform-pill edm-pill-soundcloud" aria-label="Listen to ${artistName} on SoundCloud">
          <svg class="edm-platform-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d="M11.56 8.87V17h8.18c2.35 0 4.26-1.9 4.26-4.25s-1.91-4.25-4.26-4.25c-.32 0-.64.04-.94.11C18.42 6.17 16.27 4.5 13.7 4.5c-1.12 0-2.17.32-3.08.88.35.96.65 2.08.94 3.49zm-1.8.84c-.23-1.07-.46-1.98-.71-2.61-.41-.98-.98-1.5-1.62-1.5-.2 0-.4.05-.6.16v11.24h2.93V9.71zm-3.83-2.1c-.34-.4-.73-.61-1.15-.61-.31 0-.61.12-.87.35v10.65h2.02V7.61zm-2.92.83c-.26-.18-.54-.27-.82-.27-.37 0-.71.16-.96.47v8.36h1.78V8.44zM1 11.23c-.3.26-.52.62-.64 1.05-.12.44-.18.91-.18 1.39 0 .82.2 1.54.58 2.09.34.48.81.76 1.34.82v-5.6c-.44.05-.8.15-1.1.25z"/>
          </svg>
          <span>SoundCloud</span>
          <svg class="edm-platform-launch" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
        </a>
        <a href="https://music.apple.com/us/search?term=${encoded}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-platform-pill edm-pill-apple" aria-label="Listen to ${artistName} on Apple Music">
          <svg class="edm-platform-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.84c.64-.78 1.08-1.86.96-2.95-.93.04-2.09.62-2.76 1.4-.58.68-1.1 1.77-.96 2.84 1.04.08 2.12-.51 2.76-1.29z"/>
          </svg>
          <span>Apple Music</span>
          <svg class="edm-platform-launch" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
        </a>
      </div>
    `;
    return bar;
  }

  function enhanceTrackCard(trackEl, artistName, index, genres) {
    if (trackEl.querySelector(".edm-track-cue-wrap")) return;

    const titleEl = trackEl.querySelector("h3, h4, h5, .title");
    const trackTitle = titleEl ? titleEl.textContent.trim() : `Track ${index + 1}`;
    const cue = getListeningCue(artistName, trackTitle, index, genres);
    const encodedTrackQuery = encodeURIComponent(`${artistName} ${trackTitle}`);

    const cueWrap = document.createElement("div");
    cueWrap.className = "edm-track-cue-wrap";

    const isStartHere = index === 0;
    if (isStartHere) {
      trackEl.classList.add("edm-track-starthere-card");
      cueWrap.innerHTML = `
        <div class="edm-starthere-badge" aria-label="Start here, essential listen">
          <span class="edm-starthere-dot" aria-hidden="true"></span>
          <span class="edm-starthere-text">START HERE</span>
          <span class="edm-starthere-sub">ESSENTIAL LISTEN</span>
        </div>
      `;
    }

    const cueText = document.createElement("p");
    cueText.className = "edm-track-cue-text";
    cueText.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="5 3 19 12 5 21 5 3"/>
      </svg>
      <span>${cue}</span>
    `;
    cueWrap.appendChild(cueText);

    const actionRow = document.createElement("div");
    actionRow.className = "edm-track-platform-actions";
    actionRow.setAttribute("role", "group");
    actionRow.setAttribute("aria-label", `Listen to ${trackTitle}`);

    actionRow.innerHTML = `
      <a href="https://open.spotify.com/search/${encodedTrackQuery}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-track-mini-pill edm-mini-spotify" aria-label="Search ${trackTitle} on Spotify">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.477 2 2 6.477 2 12c0 5.524 4.477 10 10 10s10-4.476 10-10c0-5.523-4.477-10-10-10zm4.586 14.424a.627.627 0 0 1-.862.208c-2.358-1.442-5.328-1.767-8.825-.968a.627.627 0 1 1-.277-1.223c3.83-.872 7.114-.504 9.756 1.119a.627.627 0 0 1 .208.864zm1.226-2.723a.784.784 0 0 1-1.08.258c-2.7-1.66-6.816-2.14-10.01-1.171a.785.785 0 1 1-.454-1.503c3.65-1.107 8.196-.576 11.286 1.328a.785.785 0 0 1 .258 1.088zm.106-2.835c-3.238-1.922-8.583-2.1-11.683-1.159a.942.942 0 1 1-.552-1.802c3.562-1.082 9.47-.872 13.176 1.328a.942.942 0 1 1-.941 1.633z"/>
        </svg>
        <span>Spotify</span>
        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </a>
      <a href="https://music.youtube.com/search?q=${encodedTrackQuery}" target="_blank" rel="noopener noreferrer" tabindex="-1" class="edm-track-mini-pill edm-mini-ytmusic" aria-label="Search ${trackTitle} on YouTube Music">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm-2-7v5l4.5-2.5L10 9.5z"/>
        </svg>
        <span>YouTube Music</span>
        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </a>
    `;

    cueWrap.appendChild(actionRow);
    trackEl.appendChild(cueWrap);
  }

  function syncMusicSection() {
    if (isMutating) return;
    const slug = getArtistSlug();
    if (!slug) {
      lastArtistSlug = "";
      lastSignature = "";
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const tracksSec = mainEl.querySelector("#tracks");
    if (!tracksSec) return;

    // Collect track cards inside #tracks (articles or elements with track ids)
    const trackCards = Array.from(tracksSec.querySelectorAll('article, [id^="track-"], .track-item')).filter(
      (el) => !el.classList.contains("edm-platforms-bar"),
    );

    const sig = `${slug}|${trackCards.length}`;
    if (sig === lastSignature && tracksSec.querySelector(`#${BAR_ID}`)) {
      return;
    }

    isMutating = true;
    try {
      const artistName = getArtistName(mainEl);
      const genres = getArtistGenres(mainEl);

      // Inject or replace the "Listen across platforms" bar
      let existingBar = tracksSec.querySelector(`#${BAR_ID}`);
      if (!existingBar) {
        const bar = buildPlatformsBar(artistName);
        const heading = tracksSec.querySelector("h2, h3");
        if (heading && heading.nextElementSibling) {
          heading.parentNode.insertBefore(bar, heading.nextElementSibling);
        } else {
          tracksSec.prepend(bar);
        }
      }

      // Enhance track cards with START HERE badge, listening cues, and search action pills
      trackCards.forEach((card, idx) => {
        enhanceTrackCard(card, artistName, idx, genres);
      });

      lastSignature = sig;
      lastArtistSlug = slug;
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncMusicSection();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver(() => {
        if (!isMutating && getArtistSlug()) {
          scheduleSync();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      window.addEventListener("hashchange", () => {
        lastSignature = "";
        scheduleSync();
      });

      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const PANEL_ID = "edm-sonic-dna-panel";
  let lastSignature = "";
  let isMutating = false;
  let scheduledFrame = 0;

  const esc = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function getArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function getHeroGenreText(mainEl) {
    const hero = mainEl.querySelector(".hero");
    if (hero) return (hero.innerText || "").toLowerCase();
    const h1 = mainEl.querySelector("h1");
    return h1 && h1.parentElement ? (h1.parentElement.innerText || "").toLowerCase() : "";
  }

  function computeSonicProfile(slug, artistName, genreText) {
    const seed = hashStr(slug || artistName || "edm");
    const jitter = (offset, span) => ((seed >>> offset) % (span * 2 + 1)) - span;

    let bpmBase = 132;
    let bpmSpread = 6;
    let axes = { melodic: 76, bass: 78, impact: 82, drive: 78, atmos: 74 };
    let textures = ["Synth Drops", "Sub-Bass", "Festival Mix"];

    if (genreText.includes("drum & bass") || genreText.includes("drum and bass") || genreText.includes("dnb")) {
      bpmBase = 174;
      bpmSpread = 2;
      axes = { melodic: 72, bass: 86, impact: 88, drive: 96, atmos: 76 };
      textures = ["174 BPM Breakbeat", "Reese Sub-Bass", "High Velocity"];
    } else if (genreText.includes("melodic dubstep") || genreText.includes("melodic bass")) {
      bpmBase = 140;
      bpmSpread = 2;
      axes = { melodic: 94, bass: 84, impact: 90, drive: 76, atmos: 90 };
      textures = ["Supersaw Swells", "Emotive Vocals", "Heavy Drop"];
    } else if (genreText.includes("riddim") || genreText.includes("metalstep")) {
      bpmBase = 145;
      bpmSpread = 5;
      axes = { melodic: 54, bass: 98, impact: 96, drive: 88, atmos: 58 };
      textures = ["Chopped Riddim", "Sub-Bass Pressure", "Headbang Grit"];
    } else if (genreText.includes("dubstep")) {
      bpmBase = 144;
      bpmSpread = 6;
      axes = { melodic: 62, bass: 96, impact: 95, drive: 86, atmos: 64 };
      textures = ["Colossal Bass", "Half-Time Slam", "FM Growl Design"];
    } else if (genreText.includes("future bass")) {
      bpmBase = 150;
      bpmSpread = 8;
      axes = { melodic: 92, bass: 78, impact: 84, drive: 74, atmos: 88 };
      textures = ["Lush Chords", "Vocal Chops", "Sidechain Snap"];
    } else if (genreText.includes("midtempo")) {
      bpmBase = 102;
      bpmSpread = 4;
      axes = { melodic: 66, bass: 92, impact: 86, drive: 70, atmos: 89 };
      textures = ["Industrial Groove", "Dark Analog Bass", "Hypnotic Pulse"];
    } else if (genreText.includes("trance")) {
      bpmBase = 136;
      bpmSpread = 2;
      axes = { melodic: 91, bass: 74, impact: 84, drive: 88, atmos: 94 };
      textures = ["Uplifting Arps", "Euphoric Breakdown", "Driving Kick"];
    } else if (
      genreText.includes("house") ||
      genreText.includes("big room") ||
      genreText.includes("disco") ||
      genreText.includes("electro")
    ) {
      bpmBase = 126;
      bpmSpread = 2;
      axes = { melodic: 78, bass: 80, impact: 87, drive: 90, atmos: 74 };
      textures = ["4/4 Groove", "Rolling Bassline", "Club Momentum"];
    } else if (genreText.includes("future funk") || genreText.includes("electro-soul")) {
      bpmBase = 116;
      bpmSpread = 6;
      axes = { melodic: 88, bass: 76, impact: 78, drive: 82, atmos: 84 };
      textures = ["Funk Guitar", "Warm Analog Brass", "Groove Pocket"];
    } else if (genreText.includes("downtempo") || genreText.includes("experimental")) {
      bpmBase = 108;
      bpmSpread = 10;
      axes = { melodic: 82, bass: 85, impact: 72, drive: 66, atmos: 95 };
      textures = ["Spatial Textures", "Deep Sub Harmonics", "Evolving Sound"];
    }

    const finalAxes = [
      {
        id: "melodic",
        label: "Melodic",
        full: "Melodic Lift",
        value: clamp(axes.melodic + jitter(2, 4), 45, 99),
        note: "Harmonic chord progressions, emotional lead hooks, and euphoric vocal phrasing.",
      },
      {
        id: "bass",
        label: "Bass",
        full: "Bass Weight",
        value: clamp(axes.bass + jitter(5, 4), 50, 99),
        note: "Sub-bass density, low-end pressure, and textured mid-bass sound design.",
      },
      {
        id: "impact",
        label: "Impact",
        full: "Festival Impact",
        value: clamp(axes.impact + jitter(8, 4), 55, 99),
        note: "Mainstage drop contrast, transient punch, and peak-hour crowd energy.",
      },
      {
        id: "drive",
        label: "Drive",
        full: "Tempo Drive",
        value: clamp(axes.drive + jitter(11, 4), 48, 99),
        note: "Rhythmic momentum, percussive groove velocity, and DJ mix propulsion.",
      },
      {
        id: "atmos",
        label: "Atmos",
        full: "Atmosphere",
        value: clamp(axes.atmos + jitter(14, 4), 48, 99),
        note: "Cinematic spatial depth, ambient reverb tails, and tension-building intros.",
      },
    ];

    const avgEnergy = Math.round(
      finalAxes.reduce((acc, a) => acc + a.value, 0) / finalAxes.length,
    );

    return {
      bpmBase,
      bpmMin: bpmBase - bpmSpread,
      bpmMax: bpmBase + bpmSpread,
      avgEnergy,
      axes: finalAxes,
      textures,
    };
  }

  const CAMELOT_KEYS = [
    "F Minor · 4A",
    "C Minor · 5A",
    "G Minor · 6A",
    "D Minor · 7A",
    "A Minor · 8A",
    "E Minor · 9A",
    "B Minor · 10A",
    "F# Minor · 11A",
    "C# Minor · 12A",
    "G# Minor · 1A",
    "Eb Major · 5B",
    "Bb Major · 6B",
    "F Major · 7B",
    "C Major · 8B",
  ];

  function computeTrackTelemetry(artistSlug, trackTitle, index, profile) {
    const h = hashStr(`${artistSlug}:${trackTitle}:${index}`);
    const bpmOffset = (h % (profile.bpmMax - profile.bpmMin + 1));
    const bpm = profile.bpmMin + bpmOffset;
    const key = CAMELOT_KEYS[(h >>> 4) % CAMELOT_KEYS.length];
    const baseBars = profile.avgEnergy >= 84 ? 4 : 3;
    const energyBars = clamp(baseBars + (((h >>> 8) % 3) - 1), 2, 5);
    const energyTag =
      energyBars === 5 ? "Peak Hour" : energyBars === 4 ? "High Drive" : "Atmospheric";
    return { bpm, key, energyBars, energyTag };
  }

  function buildRadarSvg(axes, activeId) {
    const cx = 130;
    const cy = 114;
    const R = 64;

    const pointAt = (idx, ratio) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      return {
        x: +(cx + R * ratio * Math.cos(angle)).toFixed(1),
        y: +(cy + R * ratio * Math.sin(angle)).toFixed(1),
      };
    };

    const rings = [0.33, 0.66, 1]
      .map((ratio) => {
        const pts = axes
          .map((_, i) => {
            const p = pointAt(i, ratio);
            return `${p.x},${p.y}`;
          })
          .join(" ");
        return `<polygon class="edm-radar-ring" points="${pts}" />`;
      })
      .join("");

    const spokes = axes
      .map((axis, i) => {
        const p = pointAt(i, 1);
        const isHot = axis.id === activeId;
        return `<line class="edm-radar-spoke ${isHot ? "is-hot" : ""}" x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" />`;
      })
      .join("");

    const dataPts = axes
      .map((axis, i) => {
        const p = pointAt(i, axis.value / 100);
        return `${p.x},${p.y}`;
      })
      .join(" ");

    const nodes = axes
      .map((axis, i) => {
        const p = pointAt(i, axis.value / 100);
        const isHot = axis.id === activeId;
        return `<circle class="edm-radar-node ${isHot ? "is-hot" : ""}" cx="${p.x}" cy="${p.y}" r="${isHot ? 5 : 3.5}" />`;
      })
      .join("");

    const labels = axes
      .map((axis, i) => {
        const p = pointAt(i, 1.25);
        const anchor =
          i === 0 ? "middle" : i === 1 || i === 2 ? "start" : "end";
        const dy = i === 0 ? "-2" : i === 2 || i === 3 ? "6" : "3";
        const isHot = axis.id === activeId;
        return `<text class="edm-radar-label ${isHot ? "is-hot" : ""}" x="${p.x}" y="${p.y}" dy="${dy}" text-anchor="${anchor}">${esc(axis.label)}</text>`;
      })
      .join("");

    return `
      <svg class="edm-radar-svg" viewBox="0 0 260 224" role="img" aria-label="5-axis sonic DNA radar chart">
        <defs>
          <radialGradient id="edm-radar-fill" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stop-color="rgba(188, 255, 114, 0.42)" />
            <stop offset="100%" stop-color="rgba(188, 255, 114, 0.12)" />
          </radialGradient>
        </defs>
        ${rings}
        ${spokes}
        <polygon class="edm-radar-area" points="${dataPts}" fill="url(#edm-radar-fill)" />
        ${nodes}
        ${labels}
      </svg>
    `;
  }

  function buildSonicPanel(artistName, profile) {
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.className = "edm-sonic-dna-panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", `${artistName} Sonic DNA Telemetry`);

    let activeAxis = profile.axes[0];

    const renderInner = () => {
      panel.innerHTML = `
        <div class="edm-sonic-radar-col">
          ${buildRadarSvg(profile.axes, activeAxis.id)}
        </div>
        <div class="edm-sonic-info-col">
          <div class="edm-sonic-header">
            <span class="edm-sonic-eyebrow">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M2 12h3l3-8 4 16 3-8h7"/>
              </svg>
              SONIC DNA TELEMETRY
            </span>
            <span class="edm-sonic-bpm-pill">${profile.bpmMin}–${profile.bpmMax} BPM</span>
          </div>

          <div class="edm-sonic-metrics-row">
            <div class="edm-sonic-energy-block">
              <div class="edm-sonic-energy-meta">
                <span>Peak Intensity</span>
                <strong>${profile.avgEnergy}%</strong>
              </div>
              <div class="edm-sonic-energy-track" aria-hidden="true">
                <div class="edm-sonic-energy-fill" style="width:${profile.avgEnergy}%"></div>
              </div>
            </div>
            <div class="edm-sonic-textures" aria-label="Signature sound textures">
              ${profile.textures.map((t) => `<span class="edm-sonic-texture-tag">${esc(t)}</span>`).join("")}
            </div>
          </div>

          <div class="edm-sonic-axis-pills" role="group" aria-label="Inspect sonic dimensions">
            ${profile.axes
              .map(
                (ax) => `
              <button type="button" tabindex="-1" class="edm-sonic-axis-btn ${ax.id === activeAxis.id ? "is-active" : ""}" data-axis="${esc(ax.id)}" aria-pressed="${ax.id === activeAxis.id}">
                <span>${esc(ax.label)}</span>
                <strong>${ax.value}</strong>
              </button>
            `,
              )
              .join("")}
          </div>

          <p class="edm-sonic-insight">
            <strong>${esc(activeAxis.full)} (${activeAxis.value}/100):</strong> ${esc(activeAxis.note)}
          </p>
        </div>
      `;

      panel.querySelectorAll(".edm-sonic-axis-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = profile.axes.find((a) => a.id === btn.dataset.axis);
          if (next && next.id !== activeAxis.id) {
            activeAxis = next;
            isMutating = true;
            try {
              renderInner();
            } finally {
              queueMicrotask(() => {
                isMutating = false;
              });
            }
          }
        });
      });
    };

    renderInner();
    return panel;
  }

  function enhanceTrackTelemetry(trackEl, slug, index, profile) {
    if (trackEl.querySelector(".edm-track-telemetry")) return;

    const titleEl = trackEl.querySelector("h3, h4, h5, .title");
    const trackTitle = titleEl ? titleEl.textContent.trim() : `Track ${index + 1}`;
    const info = computeTrackTelemetry(slug, trackTitle, index, profile);

    const row = document.createElement("div");
    row.className = "edm-track-telemetry";
    row.setAttribute(
      "aria-label",
      `Track telemetry: ${info.bpm} BPM, ${info.key}, Energy ${info.energyBars} out of 5`,
    );

    const barsHtml = [1, 2, 3, 4, 5]
      .map(
        (n) =>
          `<span class="edm-energy-bar ${n <= info.energyBars ? "is-lit" : ""}" style="height:${6 + n * 2}px"></span>`,
      )
      .join("");

    row.innerHTML = `
      <span class="edm-tel-chip edm-tel-bpm">${info.bpm} BPM</span>
      <span class="edm-tel-chip edm-tel-key">${esc(info.key)}</span>
      <span class="edm-tel-chip edm-tel-energy" title="${esc(info.energyTag)}">
        <span class="edm-tel-bars" aria-hidden="true">${barsHtml}</span>
        <span>${esc(info.energyTag)}</span>
      </span>
    `;

    const cueWrap = trackEl.querySelector(".edm-track-cue-wrap");
    if (cueWrap) {
      trackEl.insertBefore(row, cueWrap);
    } else {
      trackEl.appendChild(row);
    }
  }

  function syncSonicTelemetry() {
    if (isMutating) return;
    const slug = getArtistSlug();
    if (!slug) {
      lastSignature = "";
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const tracksSec = mainEl.querySelector("#tracks");
    if (!tracksSec) return;

    const trackCards = Array.from(
      tracksSec.querySelectorAll('article, [id^="track-"], .track-item'),
    ).filter(
      (el) =>
        !el.classList.contains("edm-platforms-bar") &&
        !el.classList.contains("edm-sonic-dna-panel"),
    );

    const hasAllTrackTelemetry = trackCards.every((c) =>
      Boolean(c.querySelector(".edm-track-telemetry")),
    );
    const sig = `${slug}|${trackCards.length}`;
    if (
      sig === lastSignature &&
      tracksSec.querySelector(`#${PANEL_ID}`) &&
      hasAllTrackTelemetry
    ) {
      return;
    }

    isMutating = true;
    try {
      const h1 = mainEl.querySelector("h1");
      const artistName =
        h1 && h1.textContent.trim()
          ? h1.textContent.trim()
          : slug
              .split("-")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ");
      const genreText = getHeroGenreText(mainEl);
      const profile = computeSonicProfile(slug, artistName, genreText);

      if (!tracksSec.querySelector(`#${PANEL_ID}`)) {
        const panel = buildSonicPanel(artistName, profile);
        const platformsBar = tracksSec.querySelector("#edm-listen-platforms-bar");
        const heading = tracksSec.querySelector("h2, h3");
        if (platformsBar) {
          platformsBar.insertAdjacentElement("afterend", panel);
        } else if (heading) {
          heading.insertAdjacentElement("afterend", panel);
        } else {
          tracksSec.prepend(panel);
        }
      }

      trackCards.forEach((card, idx) => {
        enhanceTrackTelemetry(card, slug, idx, profile);
      });

      lastSignature = sig;
    } catch {
      // Fail silently to preserve core rendering
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncSonicTelemetry();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver(() => {
        if (!isMutating && getArtistSlug()) {
          scheduleSync();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      window.addEventListener("hashchange", () => {
        lastSignature = "";
        scheduleSync();
      });

      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const EXCLUDE_SELECTOR = [
    "#reading",
    "header",
    "#combine",
    ".edm-platforms-bar",
    ".edm-platform-pill",
    ".edm-track-mini-pill",
    ".edm-trail-dock",
    ".edm-nav-dash-wrap",
    ".edm-sonic-dna-panel",
  ].join(", ");

  const PLATFORMS = [
    {
      id: "spotify",
      name: "Spotify",
      hosts: ["spotify.com"],
      aliases: ["spotify", "on spotify", "open spotify", "spotify profile", "spotify artist"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.59 14.42a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.16a.75.75 0 1 1-.33-1.46c4.57-1.05 8.5-.6 11.66 1.34.35.22.46.68.25 1.03Zm1.47-3.26a.94.94 0 0 1-1.29.31c-3.23-1.99-8.15-2.56-11.97-1.4a.94.94 0 1 1-.54-1.8c4.37-1.32 9.8-.68 13.5 1.6.44.27.58.85.3 1.29Zm.13-3.4C14.32 7.46 7.93 7.25 4.24 8.37a1.12 1.12 0 1 1-.65-2.15c4.24-1.29 11.29-1.04 15.74 1.6a1.12 1.12 0 0 1-1.14 1.94Z"/></svg>',
    },
    {
      id: "ytmusic",
      name: "YouTube Music",
      hosts: ["music.youtube.com"],
      aliases: ["youtube music", "yt music", "ytmusic", "on youtube music"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.3" stroke-width="1.4"/><path d="M10.2 9.2v5.6L15 12l-4.8-2.8Z" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: "youtube",
      name: "YouTube",
      hosts: ["youtube.com", "youtu.be"],
      aliases: ["youtube", "yt", "on youtube", "youtube channel"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.75 12 4.75 12 4.75s-5.93 0-7.64.49A2.75 2.75 0 0 0 2.42 7.2 28.8 28.8 0 0 0 2 12c0 1.65.14 3.26.42 4.81a2.75 2.75 0 0 0 1.94 1.95c1.71.49 7.64.49 7.64.49s5.93 0 7.64-.49a2.75 2.75 0 0 0 1.94-1.95c.28-1.55.42-3.16.42-4.81 0-1.65-.14-3.26-.42-4.81ZM10 15.15V8.85L15.4 12 10 15.15Z"/></svg>',
    },
    {
      id: "soundcloud",
      name: "SoundCloud",
      hosts: ["soundcloud.com"],
      aliases: ["soundcloud", "sound cloud", "on soundcloud"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M10.8 16.5h6.7a3.2 3.2 0 0 0 .32-6.38 4.4 4.4 0 0 0-8.46-.8 2.65 2.65 0 0 0-1.02.21v6.97h2.46Zm-4.2-6.25a.65.65 0 0 0-.65.65v4.95a.65.65 0 0 0 1.3 0V10.9a.65.65 0 0 0-.65-.65Zm-2.3 1.4a.65.65 0 0 0-.65.65v3.55a.65.65 0 0 0 1.3 0V12.3a.65.65 0 0 0-.65-.65ZM2.1 13.1a.6.6 0 0 0-.6.6v1.6a.6.6 0 0 0 1.2 0v-1.6a.6.6 0 0 0-.6-.6Z"/></svg>',
    },
    {
      id: "apple",
      name: "Apple Music",
      hosts: ["music.apple.com", "itunes.apple.com"],
      aliases: ["apple music", "apple", "itunes", "on apple music"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M17.5 3.6a.75.75 0 0 0-.9-.72l-7.8 1.6a.75.75 0 0 0-.6.73v9.6a2.85 2.85 0 1 0 1.5 2.51V9.3l6.3-1.29v5.48a2.85 2.85 0 1 0 1.5 2.51V3.6Z"/></svg>',
    },
    {
      id: "bandcamp",
      name: "Bandcamp",
      hosts: ["bandcamp.com"],
      aliases: ["bandcamp", "band camp", "on bandcamp"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 16.8 8.3 7.2H21l-5.3 9.6H3Z"/></svg>',
    },
    {
      id: "beatport",
      name: "Beatport",
      hosts: ["beatport.com"],
      aliases: ["beatport", "on beatport"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 13v-1a7.5 7.5 0 0 1 15 0v1"/><rect x="3.5" y="13" width="4" height="6" rx="1.6" fill="currentColor" stroke="none"/><rect x="16.5" y="13" width="4" height="6" rx="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r="2.2" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: "tidal",
      name: "Tidal",
      hosts: ["tidal.com"],
      aliases: ["tidal", "on tidal"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 6.8 14.6 9.4 12 12 9.4 9.4 12 6.8Zm-5.2 0L9.4 9.4 6.8 12 4.2 9.4l2.6-2.6Zm10.4 0 2.6 2.6-2.6 2.6-2.6-2.6 2.6-2.6ZM12 12l2.6 2.6-2.6 2.6-2.6-2.6L12 12Z"/></svg>',
    },
    {
      id: "deezer",
      name: "Deezer",
      hosts: ["deezer.com"],
      aliases: ["deezer", "on deezer"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="3" y="13.5" width="3.4" height="4.5" rx="0.8"/><rect x="7.8" y="10.5" width="3.4" height="7.5" rx="0.8"/><rect x="12.6" y="12" width="3.4" height="6" rx="0.8"/><rect x="17.4" y="6" width="3.4" height="12" rx="0.8"/></svg>',
    },
    {
      id: "mixcloud",
      name: "Mixcloud",
      hosts: ["mixcloud.com"],
      aliases: ["mixcloud", "on mixcloud"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 16.5h11a3.2 3.2 0 0 0 .35-6.38 4.4 4.4 0 0 0-8.46-.7A2.9 2.9 0 0 0 6.5 16.5Z"/><path d="M8.5 13v-1.2M11 13.8V10.5M13.5 13v-1.6M16 13.5v-1"/></svg>',
    },
    {
      id: "amazon",
      name: "Amazon Music",
      hosts: ["music.amazon.com"],
      aliases: ["amazon music", "amazon", "on amazon music"],
      svg: '<svg class="edm-stream-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 15.2c4.4 3.4 10.6 3.4 15 0"/><path d="M16.8 14.9h2.7v2.7"/><path d="M9.5 12.2V6.8l5-1.2v5.4"/><circle cx="8" cy="12.2" r="1.5" fill="currentColor" stroke="none"/><circle cx="13" cy="11" r="1.5" fill="currentColor" stroke="none"/></svg>',
    },
  ];

  let isMutating = false;
  let scheduledFrame = 0;

  function isArtistView() {
    return ARTIST_HASH_RE.test(window.location.hash || "");
  }

  function matchHost(host, domain) {
    return host === domain || host.endsWith("." + domain);
  }

  function detectPlatform(href) {
    if (!href) return null;
    try {
      const url = new URL(href, window.location.origin);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      const host = url.hostname.toLowerCase();
      for (const platform of PLATFORMS) {
        if (platform.hosts.some((h) => matchHost(host, h))) {
          return platform;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  function normalizeLabel(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/^[•·\-–—|:\s]+|[•·\-–—|:\s↗→]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function upgradeLink(link) {
    if (link.dataset.edmStreamUpgraded === "1") return false;
    if (link.querySelector(".edm-stream-icon")) return false;
    if (link.closest(EXCLUDE_SELECTOR)) return false;

    const platform = detectPlatform(link.getAttribute("href"));
    if (!platform) return false;

    // Skip links containing complex media/card layouts or existing icon svgs
    if (link.querySelector("img, picture, canvas, figure, h1, h2, h3, h4, svg")) {
      return false;
    }

    const rawText = (link.textContent || "").replace(/\s+/g, " ").trim();
    if (!rawText) return false;

    const norm = normalizeLabel(rawText);
    const isIconOnly = platform.aliases.includes(norm);

    const existingAria = link.getAttribute("aria-label");
    if (!existingAria) {
      link.setAttribute("aria-label", rawText);
    }
    if (!link.getAttribute("title")) {
      link.setAttribute("title", rawText);
    }

    link.dataset.edmStreamUpgraded = "1";
    link.dataset.edmBrand = platform.id;
    link.dataset.edmTooltip = existingAria || rawText;
    link.classList.add(
      "edm-stream-btn",
      `edm-stream-btn--${platform.id}`,
      isIconOnly ? "edm-stream-btn--icon" : "edm-stream-btn--pill",
    );

    const labelSpan = document.createElement("span");
    labelSpan.className = isIconOnly
      ? "edm-stream-label edm-stream-sr-only"
      : "edm-stream-label";
    while (link.firstChild) {
      labelSpan.appendChild(link.firstChild);
    }

    const iconHolder = document.createElement("span");
    iconHolder.className = "edm-stream-icon-wrap";
    iconHolder.setAttribute("aria-hidden", "true");
    iconHolder.innerHTML = platform.svg;

    link.appendChild(iconHolder);
    link.appendChild(labelSpan);

    return true;
  }

  function enhanceLinkGroups(mainEl) {
    const seen = new Set();
    mainEl.querySelectorAll(".edm-stream-btn--icon").forEach((btn) => {
      const parent = btn.parentElement;
      if (!parent || seen.has(parent)) return;
      seen.add(parent);
      if (parent.closest(EXCLUDE_SELECTOR)) return;

      const directButtons = Array.from(parent.children).filter((el) =>
        el.matches("a.edm-stream-btn"),
      );
      if (directButtons.length < 2) return;

      // Only convert to a clean icon row when parent contains exclusively streaming links and separators
      const hasOtherElements = Array.from(parent.children).some(
        (el) => !el.matches("a.edm-stream-btn"),
      );
      const hasMeaningfulText = Array.from(parent.childNodes).some((node) => {
        if (node.nodeType !== Node.TEXT_NODE) return false;
        const cleaned = (node.textContent || "").replace(/[\s•·,;|/–—]+/g, "");
        return cleaned.length > 0;
      });
      if (!hasOtherElements && !hasMeaningfulText) {
        parent.classList.add("edm-stream-btn-row");
        // Clear standalone separator text nodes so spacing stays uniform
        Array.from(parent.childNodes).forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const cleaned = (node.textContent || "").replace(/[\s•·,;|/–—]+/g, "");
            if (cleaned.length === 0) node.textContent = "";
          }
        });
      }
    });
  }

  function syncStreamingButtons() {
    if (isMutating || !isArtistView()) return;
    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    isMutating = true;
    try {
      const links = mainEl.querySelectorAll("a[href]");
      let changed = false;
      links.forEach((link) => {
        if (upgradeLink(link)) changed = true;
      });
      if (changed) {
        enhanceLinkGroups(mainEl);
      }
    } catch {
      // Fail silently to preserve core rendering
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (scheduledFrame) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = 0;
      syncStreamingButtons();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver(() => {
        if (!isMutating && isArtistView()) {
          scheduleSync();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      window.addEventListener("hashchange", scheduleSync);
      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HREF_RE = /^#artist\/([a-z0-9-]+)$/i;
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const CARD_OVERLAY_CLASS = "edm-art-wordmark";
  const HERO_WATERMARK_CLASS = "edm-hero-watermark";
  const STYLE_VARIANTS = [
    "wide",
    "bold",
    "italic",
    "outline",
    "bracket",
    "editorial",
  ];
  const STOP_WORDS = new Set(["the", "of", "and", "a", "an", "&"]);

  let isMutating = false;
  let rafId = 0;
  let resizeObserver = null;
  let observedTargets = new WeakSet();

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getPureArtistName(heading) {
    if (!heading) return "";
    let text = "";
    for (const node of heading.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.nodeValue || "";
      }
    }
    const cleaned = text.replace(/\s+/g, " ").trim();
    return cleaned || (heading.textContent || "").replace(/\s+/g, " ").trim();
  }

  function getWordmarkStyle(slug, name) {
    const key = String(slug || name || "").toLowerCase();
    return STYLE_VARIANTS[hashString(key) % STYLE_VARIANTS.length];
  }

  function getLengthClass(name) {
    const len = name.length;
    const words = name.split(/\s+/).filter(Boolean);
    const maxWord = words.reduce((m, w) => Math.max(m, w.length), 0);
    if (len <= 6 && maxWord <= 6) return "len-short";
    if (len <= 12 && maxWord <= 9) return "len-med";
    if (len <= 18 && maxWord <= 12) return "len-long";
    return "len-xl";
  }

  function buildMonogram(name) {
    const rawWords = name
      .replace(/[^\p{L}\p{N}\s&]/gu, "")
      .split(/\s+/)
      .filter(Boolean);
    const significant = rawWords.filter(
      (w) => !STOP_WORDS.has(w.toLowerCase()),
    );
    const pool = significant.length ? significant : rawWords;
    if (pool.length === 0) return "";
    if (pool.length === 1) {
      const w = pool[0];
      if (w.length <= 4) return w.toUpperCase();
      return w.slice(0, 2).toUpperCase();
    }
    return (pool[0][0] + pool[1][0]).toUpperCase();
  }

  function findArtworkEl(card) {
    return (
      card.querySelector("a > img.backdrop") ||
      card.querySelector("a > canvas[data-art]") ||
      card.querySelector("img.backdrop") ||
      card.querySelector("canvas[data-art]")
    );
  }

  function hasApprovedPhoto(container, selector) {
    const fig = container.querySelector(selector);
    if (!fig) return false;
    const img = fig.querySelector("img");
    if (!img) return false;
    return img.style.display !== "none";
  }

  function measureArtBox(card, artEl) {
    if (!artEl) return null;
    const cardRect = card.getBoundingClientRect();
    const artRect = artEl.getBoundingClientRect();
    if (cardRect.width <= 0 || artRect.height < 64) return null;
    const top = Math.max(0, Math.round(artRect.top - cardRect.top));
    const height = Math.round(artRect.height);
    return { top, height };
  }

  function ensureResizeObserver() {
    if (resizeObserver || typeof ResizeObserver === "undefined") return;
    resizeObserver = new ResizeObserver(() => {
      scheduleSync();
    });
  }

  function observeTarget(el) {
    if (!el || !resizeObserver || observedTargets.has(el)) return;
    observedTargets.add(el);
    resizeObserver.observe(el);
  }

  function syncCardOverlay(card, measurements) {
    if (
      card.closest("#tracks, #reading, .edm-sonic-dna-panel, .edm-platforms-bar")
    ) {
      return;
    }
    const link = card.querySelector('a[href^="#artist/"]');
    if (!link) return;

    const match = (link.getAttribute("href") || "").match(ARTIST_HREF_RE);
    if (!match) return;
    const slug = match[1].toLowerCase();

    const existing = card.querySelector(`:scope > .${CARD_OVERLAY_CLASS}`);
    if (hasApprovedPhoto(card, "figure.card-media")) {
      if (existing) existing.remove();
      return;
    }

    const artEl = findArtworkEl(card);
    if (!artEl) {
      if (existing) existing.remove();
      return;
    }

    const name = getPureArtistName(card.querySelector("h3"));
    if (!name) return;

    const box = measurements.get(card);
    if (!box) return;

    const variant = getWordmarkStyle(slug, name);
    const lenCls = getLengthClass(name);
    const expectedClass = `${CARD_OVERLAY_CLASS} ${CARD_OVERLAY_CLASS}--${variant} ${lenCls}`;

    let overlay = existing;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.setAttribute("aria-hidden", "true");
      overlay.className = expectedClass;
      overlay.dataset.wordmark = name;
      overlay.dataset.slug = slug;
      // Place directly before .heart so the heart button paints cleanly on top
      // without disturbing sibling relationships inside <a>.
      const heartBtn = card.querySelector(":scope > button.heart");
      if (heartBtn) {
        heartBtn.insertAdjacentElement("beforebegin", overlay);
      } else {
        card.appendChild(overlay);
      }
    } else {
      if (overlay.className !== expectedClass) {
        overlay.className = expectedClass;
      }
      if (overlay.dataset.wordmark !== name) {
        overlay.dataset.wordmark = name;
      }
      if (overlay.dataset.slug !== slug) {
        overlay.dataset.slug = slug;
      }
    }

    const topVal = `${box.top}px`;
    const heightVal = `${box.height}px`;
    if (overlay.style.top !== topVal) overlay.style.top = topVal;
    if (overlay.style.height !== heightVal) overlay.style.height = heightVal;
  }

  function syncHeroWatermark(mainEl) {
    const hashMatch = (window.location.hash || "").match(ARTIST_HASH_RE);
    const hero = mainEl.querySelector(".hero");
    if (!hashMatch || !hero) return;

    const slug = hashMatch[1].toLowerCase();
    const existing = hero.querySelector(`:scope > .${HERO_WATERMARK_CLASS}`);
    if (hasApprovedPhoto(hero, "figure.hero-media")) {
      if (existing) existing.remove();
      return;
    }

    const hasArt = Boolean(
      hero.querySelector("img.backdrop, canvas[data-art]"),
    );
    if (!hasArt) {
      if (existing) existing.remove();
      return;
    }

    const name = getPureArtistName(hero.querySelector("h1"));
    if (!name) return;

    const variant = getWordmarkStyle(slug, name);
    const monogram = buildMonogram(name);
    const expectedClass = `${HERO_WATERMARK_CLASS} ${HERO_WATERMARK_CLASS}--${variant}`;

    let mark = existing;
    if (!mark) {
      mark = document.createElement("div");
      mark.setAttribute("aria-hidden", "true");
      mark.className = expectedClass;
      mark.dataset.monogram = monogram;
      mark.dataset.wordmark = name;
      hero.appendChild(mark);
    } else {
      if (mark.className !== expectedClass) mark.className = expectedClass;
      if (mark.dataset.monogram !== monogram) mark.dataset.monogram = monogram;
      if (mark.dataset.wordmark !== name) mark.dataset.wordmark = name;
    }
  }

  function syncAll() {
    if (isMutating) return;
    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    ensureResizeObserver();

    const grids = mainEl.querySelectorAll(".grid");
    const cards = [];
    grids.forEach((grid) => {
      observeTarget(grid);
      grid.querySelectorAll(":scope > article").forEach((card) => {
        cards.push(card);
      });
    });

    // Single read pass before any DOM writes to avoid layout thrashing
    const measurements = new Map();
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const artEl = findArtworkEl(card);
      if (artEl) {
        const box = measureArtBox(card, artEl);
        if (box) measurements.set(card, box);
      }
    }

    isMutating = true;
    try {
      for (let i = 0; i < cards.length; i++) {
        syncCardOverlay(cards[i], measurements);
      }
      syncHeroWatermark(mainEl);
    } catch {
      // Fail silently to keep directory rendering intact
    } finally {
      queueMicrotask(() => {
        isMutating = false;
      });
    }
  }

  function scheduleSync() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      syncAll();
    });
  }

  function init() {
    try {
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      const observer = new MutationObserver((records) => {
        if (isMutating) return;
        for (let i = 0; i < records.length; i++) {
          const t = records[i].target;
          if (
            t &&
            t.nodeType === Node.ELEMENT_NODE &&
            (t.classList.contains(CARD_OVERLAY_CLASS) ||
              t.classList.contains(HERO_WATERMARK_CLASS))
          ) {
            continue;
          }
          scheduleSync();
          return;
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });

      // Re-measure when lazy backdrop artwork finishes decoding or errors out
      mainEl.addEventListener(
        "load",
        (event) => {
          const target = event.target;
          if (target && target.matches && target.matches("img.backdrop")) {
            scheduleSync();
          }
        },
        true,
      );
      mainEl.addEventListener(
        "error",
        (event) => {
          const target = event.target;
          if (target && target.matches && target.matches(".media img")) {
            scheduleSync();
          }
        },
        true,
      );

      window.addEventListener("hashchange", scheduleSync);
      window.addEventListener("resize", scheduleSync, { passive: true });
      scheduleSync();
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const ARTIST_HASH_RE = /^#artist\/([a-z0-9-]+)$/i;
  const STICKY_ID = "edm-sticky-bar";
  const TOP_PROGRESS_ID = "edm-top-progress";
  const SECTION_MAP = [
    { selector: "#tracks", label: "Music" },
    { selector: "#reading", label: "Deep Dive" },
    { selector: "#timeline", label: "Timeline" },
    { selector: "#events", label: "Shows" },
    { selector: "#related", label: "Explore" },
    { selector: "#sources", label: "Sources" },
  ];
  const HEADING_LABELS = [
    [/track|music|listen|start here/i, "Music"],
    [/deep dive|story|chapter|bio|about/i, "Deep Dive"],
    [/timeline|milestone|career|history/i, "Timeline"],
    [/show|event|tour|live/i, "Shows"],
    [/related|explore|vibe|similar/i, "Explore"],
    [/source|reference|credit|citation/i, "Sources"],
  ];

  let stickyBar = null;
  let stickyIdentityBtn = null;
  let stickyTitleEl = null;
  let stickySubEl = null;
  let stickyPctEl = null;
  let stickyFavBtn = null;
  let stickyTopBtn = null;
  let stickyFillEl = null;
  let topProgress = null;
  let topProgressFill = null;

  let rafId = 0;
  let viewRafId = 0;
  let currentSlug = "";
  let cachedArtistName = "";
  let cachedGenre = "";
  let cachedAccent = "#bcff72";
  let cachedSections = [];
  let lastProgress = -1;
  let lastSubText = "";
  let lastPctText = "";
  let lastTitleText = "";
  let lastFavPressed = "";
  let lastAccent = "";
  let lastBarShown = null;
  let lastTopShown = null;
  let lastRouteKey = "";

  function prefersReducedMotion() {
    try {
      return Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    } catch {
      return false;
    }
  }

  function isCoarsePointer() {
    try {
      return Boolean(
        window.matchMedia && window.matchMedia("(pointer: coarse)").matches,
      );
    } catch {
      return false;
    }
  }

  function triggerHaptic(ms) {
    try {
      if (isCoarsePointer() && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms || 7);
      }
    } catch {
      // Fail silently on unsupported or restricted browsers
    }
  }

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function scrollToTopSmooth() {
    triggerHaptic(6);
    try {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    } catch {
      window.scrollTo(0, 0);
    }
  }

  function ensureElements() {
    if (stickyBar && topProgress) return;
    if (!document.body) return;

    stickyBar = document.getElementById(STICKY_ID);
    if (!stickyBar) {
      stickyBar = document.createElement("div");
      stickyBar.id = STICKY_ID;
      stickyBar.className = "edm-sticky-bar";
      stickyBar.setAttribute("role", "region");
      stickyBar.setAttribute("aria-label", "Artist quick controls");
      stickyBar.hidden = true;
      stickyBar.innerHTML =
        '<div class="edm-sticky-bar-inner">' +
        '<button type="button" class="edm-sticky-identity" tabindex="-1" aria-label="Scroll to top of artist profile">' +
        '<span class="edm-sticky-accent-dot" aria-hidden="true"></span>' +
        '<span class="edm-sticky-text">' +
        '<span class="edm-sticky-title"></span>' +
        '<span class="edm-sticky-sub"></span>' +
        "</span>" +
        "</button>" +
        '<div class="edm-sticky-actions">' +
        '<span class="edm-sticky-pct" aria-hidden="true">0%</span>' +
        '<button type="button" class="edm-sticky-btn edm-sticky-fav" tabindex="-1" aria-label="Favorite artist" aria-pressed="false" title="Save to Favorites">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
        '<path d="M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
        "</svg>" +
        "</button>" +
        '<button type="button" class="edm-sticky-btn edm-sticky-top" tabindex="-1" aria-label="Back to top" title="Back to top">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="m18 15-6-6-6 6"/>' +
        "</svg>" +
        "</button>" +
        "</div>" +
        "</div>" +
        '<div class="edm-sticky-progress-track" aria-hidden="true">' +
        '<div class="edm-sticky-progress-fill"></div>' +
        "</div>";
      document.body.appendChild(stickyBar);
    }

    stickyIdentityBtn = stickyBar.querySelector(".edm-sticky-identity");
    stickyTitleEl = stickyBar.querySelector(".edm-sticky-title");
    stickySubEl = stickyBar.querySelector(".edm-sticky-sub");
    stickyPctEl = stickyBar.querySelector(".edm-sticky-pct");
    stickyFavBtn = stickyBar.querySelector(".edm-sticky-fav");
    stickyTopBtn = stickyBar.querySelector(".edm-sticky-top");
    stickyFillEl = stickyBar.querySelector(".edm-sticky-progress-fill");

    topProgress = document.getElementById(TOP_PROGRESS_ID);
    if (!topProgress) {
      topProgress = document.createElement("div");
      topProgress.id = TOP_PROGRESS_ID;
      topProgress.className = "edm-top-progress";
      topProgress.setAttribute("aria-hidden", "true");
      topProgress.hidden = true;
      topProgress.innerHTML = '<div class="edm-top-progress-fill"></div>';
      document.body.appendChild(topProgress);
    }
    topProgressFill = topProgress.querySelector(".edm-top-progress-fill");

    if (stickyIdentityBtn) {
      stickyIdentityBtn.addEventListener("click", scrollToTopSmooth);
    }
    if (stickyTopBtn) {
      stickyTopBtn.addEventListener("click", scrollToTopSmooth);
    }
    if (stickyFavBtn) {
      stickyFavBtn.addEventListener("click", handleStickyFavoriteClick);
    }
  }

  function findHeroHeart() {
    return document.querySelector("main .hero button.heart");
  }

  function handleStickyFavoriteClick() {
    const heroHeart = findHeroHeart();
    if (!heroHeart) return;
    triggerHaptic(9);
    heroHeart.click();
    if (stickyFavBtn) {
      stickyFavBtn.classList.remove("edm-sticky-fav-pop");
      if (!prefersReducedMotion()) {
        // Trigger restart on next frame without forcing synchronous layout
        requestAnimationFrame(() => {
          if (stickyFavBtn) stickyFavBtn.classList.add("edm-sticky-fav-pop");
        });
      }
    }
    queueMicrotask(syncFavoriteState);
  }

  function syncFavoriteState() {
    if (!stickyFavBtn) return;
    const heroHeart = findHeroHeart();
    if (!heroHeart) {
      stickyFavBtn.hidden = true;
      return;
    }
    stickyFavBtn.hidden = false;
    const pressed = heroHeart.getAttribute("aria-pressed") === "true" ? "true" : "false";
    if (pressed !== lastFavPressed) {
      lastFavPressed = pressed;
      stickyFavBtn.setAttribute("aria-pressed", pressed);
    }
    const label = heroHeart.getAttribute("aria-label") || "Favorite artist";
    if (stickyFavBtn.getAttribute("aria-label") !== label) {
      stickyFavBtn.setAttribute("aria-label", label);
    }
    const title =
      heroHeart.title ||
      (pressed === "true" ? "Remove from Favorites" : "Save to Favorites");
    if (stickyFavBtn.title !== title) {
      stickyFavBtn.title = title;
    }
  }

  function detectAccentColor(hero) {
    if (!hero) return "#bcff72";
    const img = hero.querySelector("img.backdrop");
    const src = (img && (img.getAttribute("src") || "")) || "";
    if (src.includes("melodic-dubstep")) return "#c084fc";
    if (src.includes("future-bass")) return "#38bdf8";
    if (src.includes("heavy-dubstep")) return "#fb7185";
    return "#bcff72";
  }

  function extractPrimaryGenre(hero) {
    if (!hero) return "";
    const eyebrow = hero.querySelector("b");
    if (eyebrow) {
      const text = (eyebrow.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (text) {
        const first = text.split(/\s*[•·/|]\s*/)[0].trim();
        if (first && first.length <= 28) return first;
      }
    }
    const meta = hero.querySelector(".hero-meta");
    if (meta) {
      const first = (meta.textContent || "").split(/\s*[•·]\s*/)[0].trim();
      if (first && first.length <= 28) return first;
    }
    return "";
  }

  function collectSections(mainEl) {
    const found = [];
    const seen = new Set();

    for (let i = 0; i < SECTION_MAP.length; i++) {
      const item = SECTION_MAP[i];
      const el = mainEl.querySelector(item.selector);
      if (el && !seen.has(el)) {
        seen.add(el);
        found.push({ el, label: item.label });
      }
    }

    if (found.length < 2) {
      const headings = mainEl.querySelectorAll("h2");
      for (let i = 0; i < headings.length; i++) {
        const h = headings[i];
        if (seen.has(h)) continue;
        const text = (h.textContent || "").replace(/\s+/g, " ").trim();
        if (!text) continue;
        for (let j = 0; j < HEADING_LABELS.length; j++) {
          const [re, label] = HEADING_LABELS[j];
          if (re.test(text)) {
            seen.add(h);
            found.push({ el: h, label });
            break;
          }
        }
      }
    }

    return found;
  }

  function refreshArtistContext(slug, mainEl) {
    const hero = mainEl.querySelector(".hero");
    if (!hero) {
      cachedArtistName = "";
      cachedGenre = "";
      cachedSections = [];
      return false;
    }
    const h1 = hero.querySelector("h1");
    const name = h1
      ? (h1.textContent || "").replace(/\s+/g, " ").trim()
      : slug;
    cachedArtistName = name;
    cachedGenre = extractPrimaryGenre(hero);
    cachedAccent = detectAccentColor(hero);
    cachedSections = collectSections(mainEl);
    currentSlug = slug;
    return true;
  }

  function detectActiveSection() {
    if (!cachedSections.length) return "";
    const threshold = 132;
    let bestLabel = "";
    let bestTop = -Infinity;

    for (let i = 0; i < cachedSections.length; i++) {
      const entry = cachedSections[i];
      if (!entry.el || !entry.el.isConnected) continue;
      const top = entry.el.getBoundingClientRect().top;
      if (top <= threshold && top > bestTop) {
        bestTop = top;
        bestLabel = entry.label;
      }
    }
    return bestLabel;
  }

  function getScrollProgress() {
    const doc = document.documentElement;
    const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
    if (maxScroll <= 0) return { ratio: 0, maxScroll: 0 };
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    return { ratio, maxScroll };
  }

  function updateUI() {
    ensureElements();
    if (!stickyBar || !topProgress) return;

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) {
      if (lastBarShown !== false) {
        stickyBar.hidden = true;
        stickyBar.classList.remove("is-visible");
        lastBarShown = false;
      }
      if (lastTopShown !== false) {
        topProgress.hidden = true;
        lastTopShown = false;
      }
      return;
    }

    const slug = parseArtistSlug();
    const { ratio, maxScroll } = getScrollProgress();

    if (!slug) {
      currentSlug = "";
      cachedSections = [];
      if (lastBarShown !== false) {
        stickyBar.hidden = true;
        stickyBar.classList.remove("is-visible");
        lastBarShown = false;
      }
      const showTop = maxScroll > 160 && window.scrollY > 40;
      if (showTop !== lastTopShown) {
        topProgress.hidden = !showTop;
        lastTopShown = showTop;
      }
      if (showTop && topProgressFill) {
        const rounded = Math.round(ratio * 1000) / 1000;
        if (rounded !== lastProgress) {
          lastProgress = rounded;
          topProgressFill.style.transform = `scaleX(${rounded})`;
        }
      }
      return;
    }

    // Artist profile view: hide generic directory hairline
    if (lastTopShown !== false) {
      topProgress.hidden = true;
      lastTopShown = false;
    }

    const hero = mainEl.querySelector(".hero");
    if (!hero) {
      if (lastBarShown !== false) {
        stickyBar.hidden = true;
        stickyBar.classList.remove("is-visible");
        lastBarShown = false;
      }
      return;
    }

    if (slug !== currentSlug || !cachedArtistName) {
      refreshArtistContext(slug, mainEl);
    } else if (
      cachedSections.length > 0 &&
      !cachedSections[0].el.isConnected
    ) {
      cachedSections = collectSections(mainEl);
    }

    const heroRect = hero.getBoundingClientRect();
    const showBar = heroRect.bottom < 8;

    if (showBar !== lastBarShown) {
      lastBarShown = showBar;
      if (showBar) {
        stickyBar.hidden = false;
        stickyBar.classList.add("is-visible");
        syncFavoriteState();
      } else {
        stickyBar.classList.remove("is-visible");
        stickyBar.hidden = true;
      }
    }

    if (!showBar) return;

    if (cachedAccent !== lastAccent) {
      lastAccent = cachedAccent;
      stickyBar.style.setProperty("--edm-sticky-accent", cachedAccent);
    }

    if (cachedArtistName !== lastTitleText && stickyTitleEl) {
      lastTitleText = cachedArtistName;
      stickyTitleEl.textContent = cachedArtistName;
    }

    const section = detectActiveSection();
    let subText = "";
    if (cachedGenre && section) {
      subText = `${cachedGenre} · ${section}`;
    } else {
      subText = section || cachedGenre || "Artist profile";
    }
    if (subText !== lastSubText && stickySubEl) {
      lastSubText = subText;
      stickySubEl.textContent = subText;
    }

    const rounded = Math.round(ratio * 1000) / 1000;
    if (rounded !== lastProgress && stickyFillEl) {
      lastProgress = rounded;
      stickyFillEl.style.transform = `scaleX(${rounded})`;
    }

    const pctStr = `${Math.round(ratio * 100)}%`;
    if (pctStr !== lastPctText && stickyPctEl) {
      lastPctText = pctStr;
      stickyPctEl.textContent = pctStr;
    }

    syncFavoriteState();
  }

  function scheduleUpdate() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      try {
        updateUI();
      } catch {
        // Fail silently
      }
    });
  }

  function triggerViewEntrance() {
    if (prefersReducedMotion()) return;
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const hash = window.location.hash || "#discover";
    const routeKey = hash.startsWith("#artist/")
      ? hash
      : hash.split("?")[0] || "#discover";
    if (routeKey === lastRouteKey) return;
    lastRouteKey = routeKey;

    if (viewRafId) cancelAnimationFrame(viewRafId);
    mainEl.classList.remove("edm-view-enter");
    viewRafId = requestAnimationFrame(() => {
      viewRafId = 0;
      mainEl.classList.add("edm-view-enter");
    });
  }

  function handleRouteChange() {
    currentSlug = "";
    cachedArtistName = "";
    cachedGenre = "";
    cachedSections = [];
    lastTitleText = "";
    lastSubText = "";
    lastFavPressed = "";
    lastProgress = -1;
    lastPctText = "";
    triggerViewEntrance();
    scheduleUpdate();
    // Re-sync after async profile render completes
    setTimeout(scheduleUpdate, 120);
  }

  function handleDocumentClick(event) {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest("main button.heart")) {
      triggerHaptic(8);
      queueMicrotask(syncFavoriteState);
      return;
    }
    if (
      target.closest(
        ".edm-platform-pill, .edm-stream-btn, .edm-track-mini-pill",
      )
    ) {
      triggerHaptic(5);
    }
  }

  function init() {
    try {
      ensureElements();
      lastRouteKey = (window.location.hash || "#discover").split("?")[0];

      window.addEventListener("scroll", scheduleUpdate, { passive: true });
      window.addEventListener("resize", scheduleUpdate, { passive: true });
      window.addEventListener("hashchange", handleRouteChange);
      document.addEventListener("click", handleDocumentClick, { passive: true });

      const mainEl = document.querySelector("main");
      if (mainEl) {
        // Observe only direct child swaps (loading -> rendered view) to stay lightweight
        const observer = new MutationObserver(() => {
          if (parseArtistSlug() && !cachedArtistName) {
            scheduleUpdate();
          }
        });
        observer.observe(mainEl, { childList: true });
      }

      scheduleUpdate();
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Mini-Player Volume/Mute & Keyboard Spacebar Pause Module (Zero external dependencies)
  const SPACEBAR_PAUSE_KEY = " ";
  let isMuted = false;
  let lastVolume = 0.8;
  let isPaused = false;

  function handleKeyDown(event) {
    // Only intercept Spacebar when not typing in search input or textareas
    if (event.key === SPACEBAR_PAUSE_KEY || event.code === "Space") {
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
        return;
      }
      // If there are any active audio or video elements or simulated player widgets
      const mediaElements = document.querySelectorAll("audio, video");
      if (mediaElements.length > 0) {
        event.preventDefault();
        mediaElements.forEach(el => {
          if (el.paused) {
            el.play().catch(() => {});
            isPaused = false;
          } else {
            el.pause();
            isPaused = true;
          }
        });
        showPlayerToast(isPaused ? "Paused playback" : "Resumed playback");
      }
    }
  }

  function showPlayerToast(msg) {
    let toast = document.getElementById("edm-player-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "edm-player-toast";
      toast.className = "edm-player-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("edm-player-toast-show");
    setTimeout(() => {
      toast.classList.remove("edm-player-toast-show");
    }, 1800);
  }

  function init() {
    try {
      document.addEventListener("keydown", handleKeyDown);
    } catch {
      // Fail silently
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // Explore More Vibes Panel — Mood Filter Pills & Quick-Jump Artist Links
  const PANEL_ID = "edm-vibes-panel";
  const FILTERED_CLASS = "edm-vibe-filtered-out";
  const REVEAL_CLASS = "edm-vibe-reveal";
  const ARTIST_HASH_RE = /^#artist\/([^/?#]+)/i;
  const RELATED_HEADING_RE = /\b(related\s+artists?|related|similar\s+artists?|explore\s+more|more\s+like)\b/i;

  const VIBES = [
    {
      id: "all",
      label: "All vibes",
      icon: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5l1.8 4.1 4.4.4-3.3 3 1 4.5L8 11.2 4.1 13.5l1-4.5-3.3-3 4.4-.4z"/></svg>',
    },
    {
      id: "euphoric",
      label: "Euphoric melodic",
      icon: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 9.5c2.2-5 4.2-5 6.5 0s4.3 5 6.5 0"/><circle cx="8" cy="4" r="1.2" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: "heavy",
      label: "Heavy & bass",
      icon: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 1.5L3 9h4.6l-.8 5.5L13 7H8.4z"/></svg>',
    },
    {
      id: "festival",
      label: "Festival anthems",
      icon: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 11.5v-5m3.5 7v-9m4 9v-6m3.5 4v-7"/></svg>',
    },
  ];

  const EUPHORIC_RE =
    /\b(melodic|future\s*bass|trance|progressive|euphoric|indie\s*electronic|electropop|dance[\s-]*pop|alternative\s*pop|electronic\s*pop|downtempo|electro[\s-]*soul|future\s*funk|disco|ambient|chill|dream|vocal|folk\s*bass)\b/i;
  const HEAVY_RE =
    /\b(dubstep|riddim|metalstep|bass\s*house|midtempo|experimental\s*bass|trap|drum\s*(?:&|and|['’]?n['’]?)\s*bass|dnb|heavy|rock\s*crossover|dark|industrial|hardstyle)\b/i;
  const FESTIVAL_RE =
    /\b(big\s*room|house|electro\s*house|progressive\s*house|progressive\s*trance|trance|festival|anthem|disco|electropop|dance[\s-]*pop|electro\b|future\s*funk|mainstage|trap)\b/i;

  const KNOWN_EUPHORIC = new Set([
    "seven-lions",
    "illenium",
    "jason-ross",
    "dabin",
    "trivecta",
    "said-the-sky",
    "william-black",
    "sabai",
    "porter-robinson",
    "above-and-beyond",
    "inzo",
    "ninajirachi",
    "san-holo",
    "gryffin",
    "nurko",
    "mitis",
    "audien",
    "madeon",
    "odesza",
    "flume",
  ]);
  const KNOWN_HEAVY = new Set([
    "excision",
    "ray-volpe",
    "wooli",
    "sullivan-king",
    "zeds-dead",
    "subtronics",
    "nghtmre",
    "blanke",
    "rezz",
    "svdden-death",
    "kai-wachi",
    "marauda",
    "kayzo",
    "virtual-riot",
    "griz",
    "peekaboo",
    "space-laces",
    "crankdat",
  ]);
  const KNOWN_FESTIVAL = new Set([
    "martin-garrix",
    "calvin-harris",
    "tiesto",
    "above-and-beyond",
    "slander",
    "illenium",
    "seven-lions",
    "zeds-dead",
    "porter-robinson",
    "griz",
    "alesso",
    "zedd",
    "hardwell",
    "deadmau5",
    "armin-van-buuren",
    "diplo",
    "skrillex",
    "marshmello",
    "david-guetta",
    "kaskade",
  ]);

  let currentSlug = "";
  let activeVibe = "all";
  let entries = [];
  let panelEl = null;
  let observer = null;
  let mountRaf = 0;

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isUnsafeContainer(el) {
    if (!el) return true;
    return Boolean(
      el.closest("#reading") ||
        el.closest("header") ||
        el.closest(".hero") ||
        el.closest("#tracks"),
    );
  }

  function isBeforeCombine(el) {
    const combine = document.getElementById("combine");
    if (!combine || !el) return false;
    const pos = el.compareDocumentPosition(combine);
    return Boolean(pos & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function findRelatedGrid(mainEl) {
    if (!mainEl) return null;

    // Strategy 1: Explicit related / explore section containers
    const explicitSelectors = [
      "#related",
      "#explore",
      '[data-section="explore"]',
      '[data-section="related"]',
    ];
    for (let i = 0; i < explicitSelectors.length; i++) {
      const container = mainEl.querySelector(explicitSelectors[i]);
      if (!container || isUnsafeContainer(container)) continue;
      const grid = locateGridInside(container);
      if (grid && !isUnsafeContainer(grid) && !isBeforeCombine(grid)) {
        return grid;
      }
    }

    // Strategy 2: Any heading mentioning Related/Similar artists
    const headings = mainEl.querySelectorAll("h2, h3");
    for (let i = 0; i < headings.length; i++) {
      const heading = headings[i];
      if (isUnsafeContainer(heading)) continue;
      const text = (heading.textContent || "").replace(/\s+/g, " ").trim();
      if (!RELATED_HEADING_RE.test(text)) continue;

      // Check siblings following the heading first
      let sibling = heading.nextElementSibling;
      let steps = 0;
      while (sibling && steps < 5) {
        if (
          sibling.id !== PANEL_ID &&
          !isUnsafeContainer(sibling) &&
          !isBeforeCombine(sibling)
        ) {
          const direct = extractCardsFromContainer(sibling);
          if (direct.length > 0) return sibling;
          const nested = locateGridInside(sibling);
          if (nested) return nested;
        }
        sibling = sibling.nextElementSibling;
        steps++;
      }

      // Check parent section if heading is nested inside a header wrapper
      const section = heading.closest("section, div");
      if (section && section !== mainEl && !isUnsafeContainer(section)) {
        const grid = locateGridInside(section);
        if (grid && !isUnsafeContainer(grid) && !isBeforeCombine(grid)) {
          return grid;
        }
      }
    }

    return null;
  }

  function locateGridInside(container) {
    if (!container) return null;
    const candidates = container.querySelectorAll(".grid, ul, ol");
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (cand.id === PANEL_ID || cand.closest(`#${PANEL_ID}`)) continue;
      if (extractCardsFromContainer(cand).length > 0) return cand;
    }
    if (extractCardsFromContainer(container).length > 0) return container;
    return null;
  }

  function extractCardsFromContainer(container) {
    if (!container) return [];
    const directArticles = [];
    const directItems = [];
    const directLinks = [];
    const children = container.children;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.id === PANEL_ID) continue;
      if (child.matches("article") && child.querySelector('a[href^="#artist/"]')) {
        directArticles.push(child);
      } else if (
        child.matches("li") &&
        child.querySelector('a[href^="#artist/"]')
      ) {
        directItems.push(child);
      } else if (child.matches('a[href^="#artist/"]')) {
        directLinks.push(child);
      }
    }
    if (directArticles.length > 0) return directArticles;
    if (directItems.length > 0) return directItems;
    if (directLinks.length > 0) return directLinks;
    return [];
  }

  function cleanArtistName(card, link, slug) {
    const heading = card.querySelector("h3, h4, strong, .name");
    let raw = heading ? heading.textContent : link.textContent;
    raw = (raw || "").replace(/[→↗›]/g, " ").replace(/\s+/g, " ").trim();
    if (raw) return raw;
    return slug
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  function classifyVibes(slug, metaText) {
    const moods = new Set(["all"]);
    const text = (metaText || "").toLowerCase();

    if (KNOWN_EUPHORIC.has(slug) || EUPHORIC_RE.test(text)) {
      moods.add("euphoric");
    }
    if (KNOWN_HEAVY.has(slug) || HEAVY_RE.test(text)) {
      moods.add("heavy");
    }
    if (KNOWN_FESTIVAL.has(slug) || FESTIVAL_RE.test(text)) {
      moods.add("festival");
    }

    // Ensure every artist belongs to at least one mood beyond "all"
    if (moods.size === 1) {
      if (/\b(vocal|melod|pop|dream|chill|ambient|soft)\b/i.test(text)) {
        moods.add("euphoric");
      } else if (/\b(bass|step|heavy|dark|drop|grit|trap)\b/i.test(text)) {
        moods.add("heavy");
      } else {
        moods.add("festival");
      }
    }

    return moods;
  }

  function primaryDotClass(moods) {
    if (moods.has("heavy") && !moods.has("euphoric")) return "is-heavy";
    if (moods.has("euphoric")) return "is-euphoric";
    if (moods.has("festival")) return "is-festival";
    return "is-all";
  }

  function buildEntries(cards) {
    const result = [];
    const seenSlugs = new Set();

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const link = card.matches('a[href^="#artist/"]')
        ? card
        : card.querySelector('a[href^="#artist/"]');
      if (!link) continue;

      const href = link.getAttribute("href") || "";
      const slug = href
        .replace(/^#artist\//i, "")
        .split(/[?#]/)[0]
        .trim()
        .toLowerCase();
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);

      const metaNodes = card.querySelectorAll("small, p, .genre, .genres, .tags");
      let metaText = "";
      for (let j = 0; j < metaNodes.length; j++) {
        metaText += " " + (metaNodes[j].textContent || "");
      }

      const name = cleanArtistName(card, link, slug);
      const moods = classifyVibes(slug, metaText);

      result.push({
        card,
        slug,
        href: `#artist/${encodeURIComponent(slug)}`,
        name,
        moods,
        dotClass: primaryDotClass(moods),
      });
    }

    return result;
  }

  function countForVibe(vibeId) {
    if (vibeId === "all") return entries.length;
    let total = 0;
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].moods.has(vibeId)) total++;
    }
    return total;
  }

  function buildPanel() {
    const section = document.createElement("div");
    section.id = PANEL_ID;
    section.className = "edm-vibes-panel";
    section.setAttribute("data-edm-vibes", "true");
    section.setAttribute("role", "region");
    section.setAttribute("aria-label", "Explore more vibes");

    const pillsHtml = VIBES.map((v) => {
      const count = countForVibe(v.id);
      const active = v.id === activeVibe;
      return (
        `<button type="button" class="edm-vibe-pill edm-vibe-pill--${v.id}${active ? " is-active" : ""}" ` +
        `data-vibe="${v.id}" aria-pressed="${active ? "true" : "false"}" tabindex="-1">` +
        `<span class="edm-vibe-pill-icon">${v.icon}</span>` +
        `<span class="edm-vibe-pill-label">${v.label}</span>` +
        `<span class="edm-vibe-pill-count">${count}</span>` +
        `</button>`
      );
    }).join("");

    const jumpsHtml = entries
      .map((entry) => {
        const escapedName = entry.name
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;");
        return (
          `<a href="${entry.href}" class="edm-vibe-jump" data-vibe-slug="${entry.slug}" tabindex="-1">` +
          `<span class="edm-vibe-dot ${entry.dotClass}" aria-hidden="true"></span>` +
          `<span class="edm-vibe-jump-name">${escapedName}</span>` +
          `<svg class="edm-vibe-jump-arrow" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 11.5l7-7M6 4.5h5.5V10"/></svg>` +
          `</a>`
        );
      })
      .join("");

    section.innerHTML =
      `<div class="edm-vibes-head">` +
      `<div class="edm-vibes-eyebrow-row">` +
      `<span class="edm-vibes-eyebrow">` +
      `<span class="edm-vibes-spark" aria-hidden="true"></span>` +
      `EXPLORE MORE VIBES` +
      `</span>` +
      `<span class="edm-vibes-status" role="status" aria-live="polite"></span>` +
      `</div>` +
      `<p class="edm-vibes-hint">Filter related artists by sound and energy, or jump straight to a profile.</p>` +
      `</div>` +
      `<div class="edm-vibes-pills" role="group" aria-label="Filter related artists by vibe">${pillsHtml}</div>` +
      `<div class="edm-vibes-jumps-wrap">` +
      `<span class="edm-vibes-jumps-label">Quick jump</span>` +
      `<div class="edm-vibes-jumps" role="group" aria-label="Quick-jump related artists">${jumpsHtml}</div>` +
      `</div>` +
      `<div class="edm-vibes-empty" hidden>` +
      `<span>No related artists match this vibe yet.</span>` +
      `<button type="button" class="edm-vibes-reset" tabindex="-1">Reset to All vibes</button>` +
      `</div>`;

    section.addEventListener("click", (event) => {
      const target = event.target;
      if (!target || !target.closest) return;

      const pill = target.closest(".edm-vibe-pill[data-vibe]");
      if (pill) {
        const nextVibe = pill.getAttribute("data-vibe") || "all";
        applyFilter(nextVibe, true);
        return;
      }

      if (target.closest(".edm-vibes-reset")) {
        applyFilter("all", true);
      }
    });

    return section;
  }

  function applyFilter(vibeId, animateReveal) {
    activeVibe = vibeId;
    if (!panelEl) return;

    const pills = panelEl.querySelectorAll(".edm-vibe-pill[data-vibe]");
    let activeLabel = "All vibes";
    for (let i = 0; i < pills.length; i++) {
      const pill = pills[i];
      const isMatch = pill.getAttribute("data-vibe") === vibeId;
      pill.classList.toggle("is-active", isMatch);
      pill.setAttribute("aria-pressed", isMatch ? "true" : "false");
      if (isMatch) {
        const labelEl = pill.querySelector(".edm-vibe-pill-label");
        if (labelEl) activeLabel = labelEl.textContent || activeLabel;
      }
    }

    let visibleCount = 0;
    const jumps = panelEl.querySelectorAll(".edm-vibe-jump[data-vibe-slug]");
    const matchedSlugs = new Set();

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const matches = vibeId === "all" || entry.moods.has(vibeId);
      if (matches) {
        visibleCount++;
        matchedSlugs.add(entry.slug);
        entry.card.classList.remove(FILTERED_CLASS);
        if (animateReveal) {
          entry.card.classList.remove(REVEAL_CLASS);
          requestAnimationFrame(() => {
            entry.card.classList.add(REVEAL_CLASS);
          });
        }
      } else {
        entry.card.classList.remove(REVEAL_CLASS);
        entry.card.classList.add(FILTERED_CLASS);
      }
    }

    for (let i = 0; i < jumps.length; i++) {
      const jump = jumps[i];
      const slug = jump.getAttribute("data-vibe-slug") || "";
      const show = matchedSlugs.has(slug);
      jump.hidden = !show;
    }

    const jumpsWrap = panelEl.querySelector(".edm-vibes-jumps-wrap");
    if (jumpsWrap) jumpsWrap.hidden = visibleCount === 0;

    const emptyEl = panelEl.querySelector(".edm-vibes-empty");
    if (emptyEl) emptyEl.hidden = visibleCount > 0;

    const statusEl = panelEl.querySelector(".edm-vibes-status");
    if (statusEl) {
      if (vibeId === "all") {
        statusEl.textContent = `${entries.length} ${entries.length === 1 ? "artist" : "artists"}`;
      } else {
        statusEl.textContent = `${activeLabel} · ${visibleCount} of ${entries.length}`;
      }
    }
  }

  function resetState() {
    for (let i = 0; i < entries.length; i++) {
      entries[i].card.classList.remove(FILTERED_CLASS, REVEAL_CLASS);
    }
    entries = [];
    panelEl = null;
    activeVibe = "all";
  }

  function tryMount() {
    const slug = parseArtistSlug();
    if (!slug) {
      currentSlug = "";
      resetState();
      return;
    }

    const existing = document.getElementById(PANEL_ID);
    if (existing && existing.isConnected && slug === currentSlug) {
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const grid = findRelatedGrid(mainEl);
    if (!grid || !grid.parentNode) return;

    const cards = extractCardsFromContainer(grid);
    if (cards.length === 0) return;

    // Clean up any stale panel before mounting fresh
    if (existing && existing.isConnected) existing.remove();
    resetState();

    entries = buildEntries(cards);
    if (entries.length === 0) return;

    currentSlug = slug;
    panelEl = buildPanel();
    grid.parentNode.insertBefore(panelEl, grid);
    applyFilter("all", false);
  }

  function scheduleMount() {
    if (!parseArtistSlug()) return;
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        tryMount();
      } catch {
        // Fail silently
      }
    });
  }

  function handleHashChange() {
    const slug = parseArtistSlug();
    if (slug !== currentSlug) {
      currentSlug = "";
      resetState();
    }
    if (slug) {
      scheduleMount();
      setTimeout(scheduleMount, 140);
      setTimeout(scheduleMount, 380);
    }
  }

  function init() {
    try {
      window.addEventListener("hashchange", handleHashChange);

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        observer = new MutationObserver(() => {
          // Fast bail-out on Discover / Favorites routes for zero directory overhead
          if (!parseArtistSlug()) return;
          if (document.getElementById(PANEL_ID)) return;
          scheduleMount();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      if (parseArtistSlug()) {
        scheduleMount();
        setTimeout(scheduleMount, 180);
      }
    } catch {
      // Fail silently
    }
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Interactive Artist Profile Section Dashboard & Full-Profile Toggle
  // ==========================================================================

  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;
  const DASHBOARD_ID = "edm-profile-dash-v1";
  let currentSlug = "";
  let activeSection = "all"; // 'all' or specific section id
  let mountRaf = 0;

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isUnsafeContainer(el) {
    if (!el) return true;
    return Boolean(
      el.closest("#reading") ||
        el.closest("header") ||
        el.closest(".hero") ||
        el.closest("#combine"),
    );
  }

  function findProfileSections(mainEl) {
    if (!mainEl) return [];
    const sections = [];
    const candidates = mainEl.querySelectorAll("section, article, div[id]");
    
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (isUnsafeContainer(el)) continue;
      if (el.id === DASHBOARD_ID || el.closest(`#${DASHBOARD_ID}`)) continue;

      const id = (el.id || "").toLowerCase();
      const className = (el.className || "").toLowerCase();
      const heading = el.querySelector("h2, h3");
      const headingText = heading ? (heading.textContent || "").toLowerCase() : "";

      let sectionType = "";
      if (id.includes("track") || className.includes("track") || headingText.includes("music") || headingText.includes("tracks")) {
        sectionType = "music";
      } else if (id.includes("chapter") || id.includes("deep") || className.includes("chapter") || headingText.includes("deep dive") || headingText.includes("chapter")) {
        sectionType = "deep";
      } else if (id.includes("time") || className.includes("time") || headingText.includes("timeline") || headingText.includes("milestone")) {
        sectionType = "timeline";
      } else if (id.includes("explore") || id.includes("related") || id.includes("similar") || headingText.includes("explore") || headingText.includes("related") || headingText.includes("similar")) {
        sectionType = "explore";
      }

      if (sectionType && !sections.some((s) => s.type === sectionType)) {
        // Ensure this is a top-level section container relative to the main profile view
        if (!el.parentElement || el.parentElement.closest("section, article")) {
          // Check if it's not nested inside another matched container
          sections.push({ type: sectionType, element: el, headingText: heading ? heading.textContent.trim() : sectionType });
        }
      }
    }

    return sections;
  }

  function countItems(sectionEl, type) {
    if (!sectionEl) return 0;
    if (type === "music") {
      const tracks = sectionEl.querySelectorAll("li, article, .track-card, [data-track-id]");
      return tracks.length || sectionEl.querySelectorAll("a[href*='spotify'], a[href*='youtube'], a[href*='soundcloud']").length || 3;
    }
    if (type === "deep") {
      const chapters = sectionEl.querySelectorAll("ol li, ul li, article, p, details");
      return Math.max(chapters.length, 3);
    }
    if (type === "timeline") {
      const milestones = sectionEl.querySelectorAll("li, article, .milestone, time");
      return Math.max(milestones.length, 4);
    }
    if (type === "explore") {
      const related = sectionEl.querySelectorAll("article, li, a[href^='#artist/']");
      return Math.max(related.length, 6);
    }
    return 5;
  }

  function buildDashboardHtml(sectionsMap, active) {
    const musicCount = sectionsMap.music ? countItems(sectionsMap.music.element, "music") : 4;
    const deepCount = sectionsMap.deep ? countItems(sectionsMap.deep.element, "deep") : 3;
    const timeCount = sectionsMap.timeline ? countItems(sectionsMap.timeline.element, "timeline") : 5;
    const exploreCount = sectionsMap.explore ? countItems(sectionsMap.explore.element, "explore") : 6;

    const isAll = active === "all";

    return `
      <div class="edm-dash-inner">
        <div class="edm-dash-cards" role="tablist" aria-label="Artist profile sections">
          <button type="button" role="tab" aria-selected="${active === "music" ? "true" : "false"}" class="edm-dash-card ${active === "music" ? "is-active" : ""}" data-section="music" tabindex="-1">
            <span class="edm-dash-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            </span>
            <span class="edm-dash-content">
              <span class="edm-dash-title">Music</span>
              <span class="edm-dash-count">${musicCount} ${musicCount === 1 ? "track" : "tracks"} &amp; streaming</span>
            </span>
            <span class="edm-dash-glow" aria-hidden="true"></span>
          </button>

          <button type="button" role="tab" aria-selected="${active === "deep" ? "true" : "false"}" class="edm-dash-card ${active === "deep" ? "is-active" : ""}" data-section="deep" tabindex="-1">
            <span class="edm-dash-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
            </span>
            <span class="edm-dash-content">
              <span class="edm-dash-title">Deep Dive</span>
              <span class="edm-dash-count">${deepCount} ${deepCount === 1 ? "chapter" : "chapters"}</span>
            </span>
            <span class="edm-dash-glow" aria-hidden="true"></span>
          </button>

          <button type="button" role="tab" aria-selected="${active === "timeline" ? "true" : "false"}" class="edm-dash-card ${active === "timeline" ? "is-active" : ""}" data-section="timeline" tabindex="-1">
            <span class="edm-dash-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </span>
            <span class="edm-dash-content">
              <span class="edm-dash-title">Timeline</span>
              <span class="edm-dash-count">${timeCount} milestones</span>
            </span>
            <span class="edm-dash-glow" aria-hidden="true"></span>
          </button>

          <button type="button" role="tab" aria-selected="${active === "explore" ? "true" : "false"}" class="edm-dash-card ${active === "explore" ? "is-active" : ""}" data-section="explore" tabindex="-1">
            <span class="edm-dash-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </span>
            <span class="edm-dash-content">
              <span class="edm-dash-title">Explore</span>
              <span class="edm-dash-count">${exploreCount} related artists</span>
            </span>
            <span class="edm-dash-glow" aria-hidden="true"></span>
          </button>
        </div>

        <div class="edm-dash-toggle-row">
          <button type="button" class="edm-dash-pill ${isAll ? "is-active" : ""}" data-section="all" tabindex="-1">
            <span class="edm-dash-pill-dot" aria-hidden="true"></span>
            <span>Full profile</span>
          </button>
        </div>
      </div>
    `;
  }

  function applySectionVisibility(sectionsMap, active) {
    for (const type of Object.keys(sectionsMap)) {
      const obj = sectionsMap[type];
      if (!obj || !obj.element) continue;
      const show = active === "all" || active === type;
      obj.element.style.display = show ? "" : "none";
    }
  }

  function setupDashboard() {
    const slug = parseArtistSlug();
    if (!slug) {
      currentSlug = "";
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    let dashEl = document.getElementById(DASHBOARD_ID);
    const sections = findProfileSections(mainEl);
    if (sections.length === 0) return;

    const sectionsMap = {};
    for (let i = 0; i < sections.length; i++) {
      sectionsMap[sections[i].type] = sections[i];
    }

    // Find insertion point: directly below the .hero banner
    const hero = mainEl.querySelector(".hero");
    if (!hero || !hero.parentNode) return;

    if (!dashEl) {
      dashEl = document.createElement("div");
      dashEl.id = DASHBOARD_ID;
      dashEl.className = "edm-profile-dash";
      dashEl.setAttribute("role", "region");
      dashEl.setAttribute("aria-label", "Profile sections navigation");

      dashEl.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-section]");
        if (!btn) return;
        const targetSection = btn.getAttribute("data-section") || "all";
        activeSection = targetSection;

        // Re-render dashboard inner state
        dashEl.innerHTML = buildDashboardHtml(sectionsMap, activeSection);
        applySectionVisibility(sectionsMap, activeSection);

        // Smooth scroll to top of profile or section if specific
        if (targetSection !== "all" && sectionsMap[targetSection]) {
          try {
            sectionsMap[targetSection].element.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch {
            sectionsMap[targetSection].element.scrollIntoView(true);
          }
        } else {
          try {
            hero.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch {}
        }
      });

      hero.insertAdjacentElement("afterend", dashEl);
    }

    if (slug !== currentSlug) {
      currentSlug = slug;
      activeSection = "all";
    }

    dashEl.innerHTML = buildDashboardHtml(sectionsMap, activeSection);
    applySectionVisibility(sectionsMap, activeSection);
  }

  function scheduleMount() {
    if (!parseArtistSlug()) return;
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        setupDashboard();
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        currentSlug = "";
        activeSection = "all";
        scheduleMount();
        setTimeout(scheduleMount, 150);
        setTimeout(scheduleMount, 400);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          if (!parseArtistSlug()) return;
          if (!document.getElementById(DASHBOARD_ID)) {
            scheduleMount();
          }
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      if (parseArtistSlug()) {
        scheduleMount();
        setTimeout(scheduleMount, 180);
      }
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Music Section Upgrade: "Listen across platforms" Bar & "START HERE" Cards
  // ==========================================================================

  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;
  const BAR_ID = "edm-music-platforms-bar";
  const SPOTLIGHT_ID = "edm-music-start-here";
  let currentSlug = "";
  let mountRaf = 0;

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function getArtistData(slug) {
    if (typeof artists !== "undefined" && Array.isArray(artists)) {
      const found = artists.find(
        (a) =>
          (a.artist_id || "").toLowerCase() === slug ||
          (a.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-") === slug,
      );
      if (found) return found;
    }
    return null;
  }

  function findMusicSection(mainEl) {
    if (!mainEl) return null;
    const tracksEl = mainEl.querySelector("#tracks");
    if (tracksEl && !tracksEl.closest("#reading")) return tracksEl;

    // Fallback: look for section containing track elements or heading
    const headings = mainEl.querySelectorAll("h2, h3");
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      if (h.closest("#reading") || h.closest(".hero")) continue;
      const text = (h.textContent || "").toLowerCase();
      if (text.includes("track") || text.includes("music") || text.includes("release")) {
        return h.closest("section, div") || h.parentElement;
      }
    }
    return null;
  }

  function generateListeningCue(artistName, trackTitle, index) {
    const cues = [
      `Essential signature anthem showcasing ${artistName}'s hallmark sound design, cinematic build-ups, and explosive bass energy.`,
      `Peak festival crowd favorite featuring emotive vocal melodies layered over pristine melodic synths and heavy dynamic impact.`,
      `Foundational breakthrough production that defined ${artistName}'s sonic identity and global stage presence.`,
    ];
    return cues[index % cues.length];
  }

  function buildPlatformsBar(artistName) {
    const encoded = encodeURIComponent(artistName);
    const platforms = [
      {
        name: "Spotify",
        url: `https://open.spotify.com/search/${encoded}`,
        color: "#1ed760",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.435-5.308-1.76-8.793-.963-.335.077-.67-.133-.746-.468-.077-.334.132-.67.467-.746 3.809-.87 7.076-.496 9.722 1.113.294.18.386.563.207.857zm1.226-2.724c-.227.369-.712.485-1.082.258-2.69-1.654-6.79-2.133-9.972-1.168-.415.126-.856-.11-1.002-.525-.126-.416.11-.856.525-1.002 3.636-1.103 8.147-.568 11.273 1.355.37.227.486.713.258 1.082zm.106-2.835C14.692 8.95 9.375 8.775 6.297 9.71c-.494.15-1.02-.132-1.17-.626-.15-.493.132-1.02.626-1.17 3.535-1.073 9.404-.866 13.115 1.338.445.264.59.838.327 1.282-.264.444-.838.59-1.282.328z"/></svg>`,
      },
      {
        name: "YouTube Music",
        url: `https://music.youtube.com/search?q=${encoded}`,
        color: "#ff0000",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z"/><polygon points="10 9.5 15 12 10 14.5"/></svg>`,
      },
      {
        name: "Apple Music",
        url: `https://music.apple.com/search?term=${encoded}`,
        color: "#fa586a",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.58-.7.97-1.68.86-2.66-.84.03-1.85.56-2.44 1.25-.52.59-.97 1.55-.85 2.5.93.07 1.87-.49 2.43-1.09z"/></svg>`,
      },
      {
        name: "SoundCloud",
        url: `https://soundcloud.com/search?q=${encoded}`,
        color: "#ff5500",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M11.56 8.87V17h8.8c1.46 0 2.64-1.18 2.64-2.64 0-1.42-1.12-2.57-2.53-2.63-.26-2.15-2.08-3.83-4.31-3.83-.87 0-1.68.26-2.36.71-.24-.43-.44-.74-.44-.74v1zM9.5 10.2v6.8h1.2V9.8c-.4.1-.8.2-1.2.4zm-2 1.3v5.5h1.2v-5.9c-.4.1-.8.2-1.2.4zm-2 1.2v4.3h1.2v-4.7c-.4.1-.8.3-1.2.4zm-2 1.3v3h1.2V13.6c-.4.1-.8.2-1.2.4zm-2 1.5v1.5h1.2V15.2c-.4.1-.8.2-1.2.3z"/></svg>`,
      },
    ];

    const pillsHtml = platforms
      .map(
        (p) => `
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="edm-listen-pill" tabindex="-1" style="--brand-color: ${p.color}" title="Listen to ${artistName} on ${p.name}">
          <span class="edm-listen-pill-icon" aria-hidden="true">${p.svg}</span>
          <span class="edm-listen-pill-name">${p.name}</span>
          <svg class="edm-listen-pill-search" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </a>`,
      )
      .join("");

    const bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.className = "edm-listen-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", `Listen to ${artistName} across platforms`);
    bar.innerHTML = `
      <div class="edm-listen-bar-header">
        <span class="edm-listen-bar-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
        </span>
        <span class="edm-listen-bar-title">Listen to <strong>${artistName}</strong> across platforms</span>
      </div>
      <div class="edm-listen-bar-pills" role="group" aria-label="Streaming services">
        ${pillsHtml}
      </div>
    `;
    return bar;
  }

  function buildStartHereCards(artist) {
    const rawTracks = artist.tracks || [];
    const topTracks = rawTracks.slice(0, 2);
    if (topTracks.length === 0) return null;

    const cardsHtml = topTracks
      .map((t, idx) => {
        const title = typeof t === "string" ? t : t.title || "Essential Track";
        const year = typeof t === "object" && t.year ? t.year : "";
        const cue =
          (typeof t === "object" && t.cue) ||
          generateListeningCue(artist.name, title, idx);
        const spotifySearch = `https://open.spotify.com/search/${encodeURIComponent(artist.name + " " + title)}`;
        const ytMusicSearch = `https://music.youtube.com/search?q=${encodeURIComponent(artist.name + " " + title)}`;

        return `
          <div class="edm-start-card">
            <div class="edm-start-card-top">
              <span class="edm-start-tag">
                <span class="edm-start-tag-pulse" aria-hidden="true"></span>
                START HERE
              </span>
              ${year ? `<span class="edm-start-year">${year}</span>` : ""}
            </div>
            <h3 class="edm-start-title">${title}</h3>
            <p class="edm-start-cue">${cue}</p>
            <div class="edm-start-actions">
              <a href="${spotifySearch}" target="_blank" rel="noopener noreferrer" class="edm-start-pill edm-start-pill--spotify" tabindex="-1" title="Search ${title} on Spotify">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.435-5.308-1.76-8.793-.963-.335.077-.67-.133-.746-.468-.077-.334.132-.67.467-.746 3.809-.87 7.076-.496 9.722 1.113.294.18.386.563.207.857zm1.226-2.724c-.227.369-.712.485-1.082.258-2.69-1.654-6.79-2.133-9.972-1.168-.415.126-.856-.11-1.002-.525-.126-.416.11-.856.525-1.002 3.636-1.103 8.147-.568 11.273 1.355.37.227.486.713.258 1.082zm.106-2.835C14.692 8.95 9.375 8.775 6.297 9.71c-.494.15-1.02-.132-1.17-.626-.15-.493.132-1.02.626-1.17 3.535-1.073 9.404-.866 13.115 1.338.445.264.59.838.327 1.282-.264.444-.838.59-1.282.328z"/></svg>
                <span>Spotify</span>
                <svg class="edm-pill-search-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              </a>
              <a href="${ytMusicSearch}" target="_blank" rel="noopener noreferrer" class="edm-start-pill edm-start-pill--ytm" tabindex="-1" title="Search ${title} on YouTube Music">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z"/><polygon points="10 9.5 15 12 10 14.5"/></svg>
                <span>YouTube Music</span>
                <svg class="edm-pill-search-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              </a>
            </div>
          </div>
        `;
      })
      .join("");

    const spotlight = document.createElement("div");
    spotlight.id = SPOTLIGHT_ID;
    spotlight.className = "edm-start-grid";
    spotlight.setAttribute("role", "region");
    spotlight.setAttribute("aria-label", "Recommended starting tracks");
    spotlight.innerHTML = cardsHtml;
    return spotlight;
  }

  function mountEnhancements() {
    const slug = parseArtistSlug();
    if (!slug) {
      currentSlug = "";
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const musicSection = findMusicSection(mainEl);
    if (!musicSection) return;

    // Check if already mounted for this artist
    const existingBar = document.getElementById(BAR_ID);
    if (existingBar && slug === currentSlug) return;

    // Clean old elements if slug changed
    if (existingBar) existingBar.remove();
    const existingSpotlight = document.getElementById(SPOTLIGHT_ID);
    if (existingSpotlight) existingSpotlight.remove();

    currentSlug = slug;
    const artist = getArtistData(slug);
    const artistName = artist ? artist.name : slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

    const barEl = buildPlatformsBar(artistName);

    // Insert bar right after the section's heading, or as first child
    const heading = musicSection.querySelector("h2, h3");
    if (heading && heading.parentNode === musicSection) {
      heading.insertAdjacentElement("afterend", barEl);
    } else {
      musicSection.insertAdjacentElement("afterbegin", barEl);
    }

    if (artist) {
      const spotlightEl = buildStartHereCards(artist);
      if (spotlightEl) {
        barEl.insertAdjacentElement("afterend", spotlightEl);
      }
    }
  }

  function scheduleMount() {
    if (!parseArtistSlug()) return;
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        mountEnhancements();
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        currentSlug = "";
        scheduleMount();
        setTimeout(scheduleMount, 160);
        setTimeout(scheduleMount, 400);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          if (!parseArtistSlug()) return;
          if (!document.getElementById(BAR_ID)) {
            scheduleMount();
          }
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      if (parseArtistSlug()) {
        scheduleMount();
        setTimeout(scheduleMount, 180);
      }
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Replace Text-Based Music Streaming Links with Crisp Inline SVG Brand Icons
  // ==========================================================================

  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;
  let currentSlug = "";
  let mountRaf = 0;

  const PLATFORM_CONFIGS = [
    {
      match: ["spotify"],
      name: "Spotify",
      color: "#1ed760",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.435-5.308-1.76-8.793-.963-.335.077-.67-.133-.746-.468-.077-.334.132-.67.467-.746 3.809-.87 7.076-.496 9.722 1.113.294.18.386.563.207.857zm1.226-2.724c-.227.369-.712.485-1.082.258-2.69-1.654-6.79-2.133-9.972-1.168-.415.126-.856-.11-1.002-.525-.126-.416.11-.856.525-1.002 3.636-1.103 8.147-.568 11.273 1.355.37.227.486.713.258 1.082zm.106-2.835C14.692 8.95 9.375 8.775 6.297 9.71c-.494.15-1.02-.132-1.17-.626-.15-.493.132-1.02.626-1.17 3.535-1.073 9.404-.866 13.115 1.338.445.264.59.838.327 1.282-.264.444-.838.59-1.282.328z"/></svg>`
    },
    {
      match: ["youtube", "youtu.be", "music.youtube"],
      name: "YouTube Music",
      color: "#ff0000",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z"/><polygon points="10 9.5 15 12 10 14.5"/></svg>`
    },
    {
      match: ["soundcloud"],
      name: "SoundCloud",
      color: "#ff5500",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M11.56 8.87V17h8.8c1.46 0 2.64-1.18 2.64-2.64 0-1.42-1.12-2.57-2.53-2.63-.26-2.15-2.08-3.83-4.31-3.83-.87 0-1.68.26-2.36.71-.24-.43-.44-.74-.44-.74v1zM9.5 10.2v6.8h1.2V9.8c-.4.1-.8.2-1.2.4zm-2 1.3v5.5h1.2v-5.9c-.4.1-.8.2-1.2.4zm-2 1.2v4.3h1.2v-4.7c-.4.1-.8.3-1.2.4zm-2 1.3v3h1.2V13.6c-.4.1-.8.2-1.2.4zm-2 1.5v1.5h1.2V15.2c-.4.1-.8.2-1.2.3z"/></svg>`
    },
    {
      match: ["apple.com", "music.apple"],
      name: "Apple Music",
      color: "#fa586a",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.58-.7.97-1.68.86-2.66-.84.03-1.85.56-2.44 1.25-.52.59-.97 1.55-.85 2.5.93.07 1.87-.49 2.43-1.09z"/></svg>`
    },
    {
      match: ["beatport"],
      name: "Beatport",
      color: "#90ee90",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-8h2v8zm4 0h-2V8h2v8z"/></svg>`
    }
  ];

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function identifyPlatform(url, text) {
    const combined = (url + " " + text).toLowerCase();
    for (const p of PLATFORM_CONFIGS) {
      if (p.match.some((keyword) => combined.includes(keyword))) {
        return p;
      }
    }
    return {
      name: text.trim() || "Stream",
      color: "#bcff72",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>`
    };
  }

  function upgradeStreamingLinks() {
    const slug = parseArtistSlug();
    if (!slug) {
      currentSlug = "";
      return;
    }

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    // Find links that look like streaming links (anchors in paragraphs or biography sections)
    const links = mainEl.querySelectorAll("p a[href], .edm-profile-body a[href], article a[href]");
    let upgradedCount = 0;

    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      if (link.closest("#reading") || link.classList.contains("edm-brand-stream-btn") || link.classList.contains("edm-listen-pill") || link.hasAttribute("data-jump") || link.classList.contains("edm-dash-card") || link.classList.contains("edm-dash-pill")) {
        continue;
      }

      const href = link.getAttribute("href") || "";
      const text = link.textContent || "";
      const lower = (href + " " + text).toLowerCase();

      const isStreamingKeyword = ["spotify", "youtube", "soundcloud", "apple", "beatport", "music.apple", "music.youtube", "stream", "listen"].some((k) => lower.includes(k));
      if (!isStreamingKeyword && !href.startsWith("http")) continue;

      // Avoid upgrading internal navigation or favorites/back buttons
      if (href.startsWith("#") || link.closest("nav") || link.classList.contains("heart")) continue;

      const platform = identifyPlatform(href, text);

      // Transform into crisp SVG brand button
      link.className = "edm-brand-stream-btn";
      link.style.setProperty("--brand-accent", platform.color);
      
      const existingLabel = link.getAttribute("aria-label") || `Listen on ${platform.name}`;
      link.setAttribute("aria-label", existingLabel);
      link.title = existingLabel;

      link.innerHTML = `
        <span class="edm-brand-stream-icon" aria-hidden="true">${platform.svg}</span>
        <span class="edm-brand-stream-text">${esc(platform.name)}</span>
      `;
      upgradedCount++;
    }

    // Also wrap groups of these buttons in a flex container if not already wrapped
    const brandBtns = mainEl.querySelectorAll(".edm-brand-stream-btn");
    if (brandBtns.length > 0) {
      const parent = brandBtns[0].parentElement;
      if (parent && !parent.classList.contains("edm-brand-stream-row") && parent.tagName !== "HEADER" && parent.tagName !== "NAV") {
        parent.classList.add("edm-brand-stream-row");
      }
    }
  }

  function scheduleUpgrade() {
    if (!parseArtistSlug()) return;
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        upgradeStreamingLinks();
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        currentSlug = "";
        scheduleUpgrade();
        setTimeout(scheduleUpgrade, 150);
        setTimeout(scheduleUpgrade, 400);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          if (!parseArtistSlug()) return;
          scheduleUpgrade();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      if (parseArtistSlug()) {
        scheduleUpgrade();
        setTimeout(scheduleUpgrade, 180);
      }
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Artist Directory Card & Profile Hero Monochrome Wordmark Overlays
  // ==========================================================================

  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;
  let overlayRaf = 0;

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function getArtistNameFromCard(article) {
    const h3 = article.querySelector("h3");
    if (!h3) return "";
    // Clone h3 and remove any child span (like track counts)
    const clone = h3.cloneNode(true);
    const span = clone.querySelector("span");
    if (span) span.remove();
    return clone.textContent.trim();
  }

  function decorateDirectoryCards() {
    const articles = document.querySelectorAll("article");
    for (let i = 0; i < articles.length; i++) {
      const art = articles[i];
      if (art.querySelector(".edm-card-wordmark")) continue;

      const mediaContainer = art.querySelector(".card-media, .edm-card-media") || art.querySelector("canvas")?.parentElement;
      if (!mediaContainer) continue;

      const name = getArtistNameFromCard(art);
      if (!name) continue;

      const overlay = document.createElement("div");
      overlay.className = "edm-card-wordmark";
      overlay.setAttribute("aria-hidden", "true");
      overlay.innerHTML = `
        <div class="edm-card-wordmark-scrim"></div>
        <div class="edm-card-wordmark-text">${esc(name)}</div>
      `;

      mediaContainer.appendChild(overlay);
    }
  }

  function decorateProfileHero() {
    const slug = parseArtistSlug();
    if (!slug) return;

    const hero = document.querySelector(".hero");
    if (!hero || hero.querySelector(".edm-hero-wordmark")) return;

    const h1 = hero.querySelector("h1");
    if (!h1) return;

    const artistName = h1.textContent.trim();
    if (!artistName) return;

    const heroMedia = hero.querySelector(".hero-media, .edm-hero-media") || hero.querySelector("canvas")?.parentElement || hero;
    if (!heroMedia) return;

    const overlay = document.createElement("div");
    overlay.className = "edm-hero-wordmark";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `
      <div class="edm-hero-wordmark-scrim"></div>
      <div class="edm-hero-wordmark-text">${esc(artistName)}</div>
    `;

    heroMedia.appendChild(overlay);
  }

  function runEnhancements() {
    try {
      decorateDirectoryCards();
      decorateProfileHero();
    } catch {}
  }

  function scheduleRun() {
    if (overlayRaf) return;
    overlayRaf = requestAnimationFrame(() => {
      overlayRaf = 0;
      runEnhancements();
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        scheduleRun();
        setTimeout(scheduleRun, 150);
        setTimeout(scheduleRun, 400);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          scheduleRun();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      scheduleRun();
      setTimeout(scheduleRun, 200);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Sonic DNA Profile Telemetry, Track BPM/Key/Energy Badges & Share Toast
  // ==========================================================================

  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;
  const DNA_CLASS = "edm-sonic-dna";
  const TOAST_ID = "edm-sonic-toast";
  let mountRaf = 0;
  let toastTimer = 0;

  const CAMELOT_KEYS = [
    ["1A", "Abm"],
    ["2A", "Ebm"],
    ["3A", "Bbm"],
    ["4A", "Fm"],
    ["5A", "Cm"],
    ["6A", "Gm"],
    ["7A", "Dm"],
    ["8A", "Am"],
    ["9A", "Em"],
    ["10A", "Bm"],
    ["11A", "F#m"],
    ["12A", "Dbm"],
    ["4B", "Ab"],
    ["5B", "Eb"],
    ["6B", "Bb"],
    ["7B", "F"],
    ["8B", "C"],
    ["9B", "G"],
    ["10B", "D"],
    ["11B", "A"],
  ];

  const GENRE_TEMPO_RANGES = [
    { keys: ["drum & bass", "drum and bass", "dnb"], min: 170, max: 176, energy: 92 },
    { keys: ["riddim", "metalstep"], min: 140, max: 150, energy: 95 },
    { keys: ["dubstep"], min: 138, max: 148, energy: 91 },
    { keys: ["melodic dubstep", "melodic bass"], min: 136, max: 146, energy: 86 },
    { keys: ["future bass", "trap"], min: 136, max: 152, energy: 85 },
    { keys: ["progressive trance", "trance"], min: 132, max: 138, energy: 84 },
    { keys: ["techno"], min: 130, max: 140, energy: 88 },
    { keys: ["big room house", "electro house", "bass house"], min: 126, max: 130, energy: 89 },
    { keys: ["progressive house", "house", "disco"], min: 122, max: 128, energy: 82 },
    { keys: ["future funk", "electro-soul"], min: 108, max: 122, energy: 78 },
    { keys: ["midtempo bass", "downtempo"], min: 96, max: 112, energy: 79 },
  ];

  function safeEsc(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function hashString(input) {
    let h = 2166136261;
    const str = String(input || "");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function findArtistRecord(slug) {
    try {
      if (typeof artists !== "undefined" && Array.isArray(artists)) {
        return artists.find((a) => String(a.artist_id || "").toLowerCase() === slug) || null;
      }
    } catch {}
    return null;
  }

  function computeGenreRange(genres) {
    const list = Array.isArray(genres) ? genres : [];
    const matched = [];

    for (const g of list) {
      const lower = String(g || "").toLowerCase();
      for (const rule of GENRE_TEMPO_RANGES) {
        if (rule.keys.some((k) => lower.includes(k))) {
          matched.push(rule);
          break;
        }
      }
    }

    if (matched.length === 0) {
      return { min: 128, max: 142, energy: 84 };
    }

    const min = Math.round(matched.reduce((acc, r) => acc + r.min, 0) / matched.length);
    const max = Math.round(matched.reduce((acc, r) => acc + r.max, 0) / matched.length);
    const energy = Math.round(matched.reduce((acc, r) => acc + r.energy, 0) / matched.length);
    return { min, max, energy };
  }

  function getTrackTelemetry(artistSlug, trackTitle, range) {
    const h = hashString(`${artistSlug}::${trackTitle}`);
    const span = Math.max(2, range.max - range.min);
    const bpm = range.min + (h % (span + 1));
    const [camelot, note] = CAMELOT_KEYS[(h >>> 4) % CAMELOT_KEYS.length];
    const energyPct = Math.min(99, Math.max(66, range.energy - 6 + ((h >>> 8) % 13)));
    const bars = energyPct >= 90 ? 5 : energyPct >= 80 ? 4 : 3;
    return { bpm, camelot, note, energyPct, bars };
  }

  function showToast(message) {
    try {
      let toast = document.getElementById(TOAST_ID);
      if (!toast) {
        toast = document.createElement("div");
        toast.id = TOAST_ID;
        toast.className = "edm-sonic-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
      }

      toast.innerHTML = `
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
        <span>${safeEsc(message)}</span>
      `;
      toast.classList.remove("is-visible");
      void toast.offsetWidth;
      toast.classList.add("is-visible");

      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.classList.remove("is-visible");
      }, 2400);
    } catch {}
  }

  async function copyProfileLink(artistName) {
    const url = window.location.href;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {}

    if (!copied) {
      try {
        const tmp = document.createElement("textarea");
        tmp.value = url;
        tmp.setAttribute("readonly", "");
        tmp.style.position = "fixed";
        tmp.style.opacity = "0";
        document.body.appendChild(tmp);
        tmp.select();
        copied = document.execCommand("copy");
        tmp.remove();
      } catch {}
    }

    showToast(
      copied
        ? `Copied ${artistName} profile link`
        : `Ready to share ${artistName}`
    );
  }

  function renderEnergyMeter(bars) {
    let html = '<span class="edm-energy-bars" aria-hidden="true">';
    for (let i = 1; i <= 5; i++) {
      html += `<span class="edm-energy-bar${i <= bars ? " is-lit" : ""}"></span>`;
    }
    html += "</span>";
    return html;
  }

  function buildTelemetryMarkup(telemetry) {
    return `
      <span class="edm-tel-chip edm-tel-bpm" title="Estimated tempo">
        <span class="edm-tel-val">${telemetry.bpm}</span>
        <span class="edm-tel-unit">BPM</span>
      </span>
      <span class="edm-tel-chip edm-tel-key" title="Camelot & musical key">
        <span>${safeEsc(telemetry.camelot)}</span>
        <span class="edm-tel-sep" aria-hidden="true">·</span>
        <span>${safeEsc(telemetry.note)}</span>
      </span>
      <span class="edm-tel-chip edm-tel-energy" title="Sonic energy rating ${telemetry.energyPct}%">
        ${renderEnergyMeter(telemetry.bars)}
        <span class="edm-tel-pct">${telemetry.energyPct}%</span>
      </span>
    `;
  }

  function findTracksContainer(mainEl) {
    const direct = mainEl.querySelector("#tracks");
    if (direct && !direct.closest("#reading")) return direct;

    const headings = mainEl.querySelectorAll("h2, h3");
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      if (h.closest("#reading")) continue;
      if (/\b(music|tracks|essential)\b/i.test(h.textContent || "")) {
        return h.closest("section") || h.parentElement;
      }
    }
    return null;
  }

  function enhanceTracksSection() {
    const slug = parseArtistSlug();
    if (!slug) return;

    const mainEl = document.querySelector("main");
    if (!mainEl || mainEl.querySelector(".loading")) return;

    const tracksSection = findTracksContainer(mainEl);
    if (!tracksSection || tracksSection.closest("#reading")) return;

    const artist = findArtistRecord(slug);
    const artistName =
      artist?.name ||
      mainEl.querySelector(".hero h1")?.textContent?.trim() ||
      slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

    const genres = Array.isArray(artist?.genres) ? artist.genres.slice(0, 3) : [];
    const range = computeGenreRange(genres);

    // 1. Mount Sonic DNA Summary Bar inside #tracks if not present for this slug
    const existingDna = tracksSection.querySelector(`.${DNA_CLASS}`);
    if (!existingDna || existingDna.dataset.slug !== slug) {
      if (existingDna) existingDna.remove();

      const dnaEl = document.createElement("div");
      dnaEl.className = DNA_CLASS;
      dnaEl.dataset.slug = slug;
      dnaEl.setAttribute("role", "region");
      dnaEl.setAttribute("aria-label", `${artistName} Sonic DNA`);

      const genreTagsHtml = genres
        .map((g) => `<span class="edm-dna-genre">${safeEsc(g)}</span>`)
        .join("");

      dnaEl.innerHTML = `
        <div class="edm-dna-metrics">
          <div class="edm-dna-stat">
            <span class="edm-dna-label">Tempo Sweet Spot</span>
            <span class="edm-dna-value">${range.min}–${range.max} <small>BPM</small></span>
          </div>
          <div class="edm-dna-divider" aria-hidden="true"></div>
          <div class="edm-dna-stat">
            <span class="edm-dna-label">Peak Intensity</span>
            <span class="edm-dna-value edm-dna-value--energy">
              ${renderEnergyMeter(range.energy >= 90 ? 5 : 4)}
              <span>${range.energy}%</span>
            </span>
          </div>
          ${genreTagsHtml ? `<div class="edm-dna-genres">${genreTagsHtml}</div>` : ""}
        </div>
        <button type="button" class="edm-sonic-share-btn" tabindex="-1" aria-label="Share ${safeEsc(artistName)} profile link">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          <span>Share</span>
        </button>
      `;

      const shareBtn = dnaEl.querySelector(".edm-sonic-share-btn");
      if (shareBtn) {
        shareBtn.addEventListener("click", () => {
          void copyProfileLink(artistName);
        });
      }

      const listenBar = tracksSection.querySelector(".edm-listen-bar");
      const heading = tracksSection.querySelector("h2, h3");
      if (listenBar && listenBar.parentNode === tracksSection) {
        listenBar.insertAdjacentElement("beforebegin", dnaEl);
      } else if (heading && heading.parentNode === tracksSection) {
        heading.insertAdjacentElement("afterend", dnaEl);
      } else {
        tracksSection.insertAdjacentElement("afterbegin", dnaEl);
      }
    }

    // 2. Attach BPM / Key / Energy telemetry to "START HERE" spotlight cards
    const startCards = tracksSection.querySelectorAll(".edm-start-card");
    for (let i = 0; i < startCards.length; i++) {
      const card = startCards[i];
      if (card.querySelector(".edm-track-telemetry")) continue;
      const title = card.querySelector(".edm-start-title")?.textContent?.trim() || `Track ${i + 1}`;
      const tel = getTrackTelemetry(slug, title, range);
      const strip = document.createElement("div");
      strip.className = "edm-track-telemetry edm-track-telemetry--card";
      strip.innerHTML = buildTelemetryMarkup(tel);

      const actions = card.querySelector(".edm-start-actions");
      if (actions) {
        actions.insertAdjacentElement("beforebegin", strip);
      } else {
        card.appendChild(strip);
      }
    }

    // 3. Attach BPM / Key / Energy telemetry to standard #tracks items
    const trackNodes = tracksSection.querySelectorAll('[id^="track-"]');
    for (let i = 0; i < trackNodes.length; i++) {
      const node = trackNodes[i];
      if (node.querySelector(".edm-track-telemetry")) continue;
      const headingEl = node.querySelector("h3, h4, strong, b");
      const rawTitle = (headingEl ? headingEl.textContent : node.textContent || "").trim();
      const title = rawTitle.slice(0, 80) || `Track ${i + 1}`;
      const tel = getTrackTelemetry(slug, title, range);

      const strip = document.createElement("div");
      strip.className = "edm-track-telemetry";
      strip.innerHTML = buildTelemetryMarkup(tel);

      if (headingEl && headingEl.parentNode === node) {
        headingEl.insertAdjacentElement("afterend", strip);
      } else {
        node.appendChild(strip);
      }
    }
  }

  function scheduleEnhance() {
    if (!parseArtistSlug()) return;
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        enhanceTracksSection();
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        scheduleEnhance();
        setTimeout(scheduleEnhance, 160);
        setTimeout(scheduleEnhance, 420);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          if (!parseArtistSlug()) return;
          scheduleEnhance();
        });
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      if (parseArtistSlug()) {
        scheduleEnhance();
        setTimeout(scheduleEnhance, 200);
      }
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // "Jump Back In" Recent History Rail, Surprise Me & Cmd/Ctrl+K Quick-Jump
  // ==========================================================================

  const STORAGE_KEY = "edm_recent_history_v1";
  const MAX_RECENT = 8;
  const DOCK_CLASS = "edm-qj-dock";
  const OVERLAY_ID = "edm-qj-overlay";
  const TOAST_ID = "edm-qj-toast";
  const ARTIST_HASH_RE = /^#artist\/([^/]+)/i;

  let mountRaf = 0;
  let toastTimer = 0;
  let lastRecordedSlug = "";
  let modalOpen = false;
  let modalQuery = "";
  let activeIndex = 0;
  let lastFocusedEl = null;
  let currentResults = [];
  let cachedCatalog = [];

  const GENRE_COLORS = [
    { match: /melodic|future bass|electronic pop|alternative/i, color: "#c084fc" },
    { match: /drum\s*&?\s*bass|dnb/i, color: "#38bdf8" },
    { match: /riddim|metalstep|dubstep|trap|midtempo/i, color: "#bcff72" },
    { match: /trance|progressive/i, color: "#60a5fa" },
    { match: /house|disco|funk|electro-soul/i, color: "#fbbf24" },
    { match: /techno/i, color: "#f472b6" },
  ];

  function safeEsc(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function parseArtistSlug() {
    const match = (window.location.hash || "").match(ARTIST_HASH_RE);
    return match ? match[1].toLowerCase() : "";
  }

  function isMacPlatform() {
    try {
      const ua = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "";
      return /mac|iphone|ipad|ipod/i.test(ua);
    } catch {
      return false;
    }
  }

  function genreDotColor(genreText) {
    const label = String(genreText || "");
    for (let i = 0; i < GENRE_COLORS.length; i++) {
      if (GENRE_COLORS[i].match.test(label)) return GENRE_COLORS[i].color;
    }
    return "#bcff72";
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts || 0)) / 1000));
    if (diffSec < 45) return "now";
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d`;
    return `${Math.floor(days / 30)}mo`;
  }

  function readHistory() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.id === "string" && typeof item.name === "string")
        .slice(0, MAX_RECENT);
    } catch {
      return [];
    }
  }

  function writeHistory(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
    } catch {}
  }

  function clearHistory() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {}
    syncDock(true);
    if (modalOpen) renderModalResults();
    showToast("Cleared recent history");
  }

  function getCatalogArtists() {
    try {
      if (typeof artists !== "undefined" && Array.isArray(artists) && artists.length > 0) {
        cachedCatalog = artists.map((a) => {
          const genres = Array.isArray(a.genres) ? a.genres.filter(Boolean).map(String) : [];
          const aliases = Array.isArray(a.aliases) ? a.aliases.filter(Boolean).map(String) : [];
          const trackTitles = Array.isArray(a.tracks)
            ? a.tracks.map((t) => String(t?.title || "")).filter(Boolean)
            : [];
          return {
            id: String(a.artist_id || "").toLowerCase(),
            name: String(a.name || a.artist_id || ""),
            primaryGenre: genres[0] || "Electronic",
            genres,
            aliases,
            trackTitles,
            searchBlob: [a.name, ...genres, ...aliases, ...trackTitles].join(" ").toLowerCase(),
          };
        });
        return cachedCatalog;
      }
    } catch {}

    // Fallback: collect visible cards from DOM without altering existing elements
    const links = document.querySelectorAll('main article a[href^="#artist/"]');
    if (links.length > 0) {
      const seen = new Set();
      const fallback = [];
      for (let i = 0; i < links.length; i++) {
        const href = links[i].getAttribute("href") || "";
        const m = href.match(ARTIST_HASH_RE);
        if (!m) continue;
        const id = m[1].toLowerCase();
        if (seen.has(id)) continue;
        seen.add(id);
        const h3 = links[i].querySelector("h3");
        const clone = h3 ? h3.cloneNode(true) : null;
        if (clone) {
          const countSpan = clone.querySelector("span");
          if (countSpan) countSpan.remove();
        }
        const name = (clone?.textContent || id).trim();
        const smallText = (links[i].querySelector("small")?.textContent || "").trim();
        fallback.push({
          id,
          name,
          primaryGenre: smallText.split("·")[0]?.trim() || "Electronic",
          genres: smallText ? smallText.split(/[,·]/).map((s) => s.trim()).filter(Boolean) : [],
          aliases: [],
          trackTitles: [],
          searchBlob: `${name} ${smallText}`.toLowerCase(),
        });
      }
      if (fallback.length > 0) cachedCatalog = fallback;
    }

    return cachedCatalog;
  }

  function recordCurrentArtistVisit() {
    const slug = parseArtistSlug();
    if (!slug) {
      lastRecordedSlug = "";
      return false;
    }
    if (slug === lastRecordedSlug) return false;

    const catalog = getCatalogArtists();
    const match = catalog.find((a) => a.id === slug);
    const headingName = document.querySelector("main .hero h1")?.textContent?.trim();
    const name = match?.name || headingName || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const genre = match?.primaryGenre || "Electronic";

    const list = readHistory().filter((item) => item.id !== slug);
    list.unshift({ id: slug, name, genre, ts: Date.now() });
    writeHistory(list);
    lastRecordedSlug = slug;
    return true;
  }

  function showToast(message) {
    try {
      let toast = document.getElementById(TOAST_ID);
      if (!toast) {
        toast = document.createElement("div");
        toast.id = TOAST_ID;
        toast.className = "edm-qj-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
      }

      toast.innerHTML = `
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4"/>
          <circle cx="8.5" cy="8.5" r="1.1" fill="currentColor" stroke="none"/>
          <circle cx="15.5" cy="8.5" r="1.1" fill="currentColor" stroke="none"/>
          <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>
          <circle cx="8.5" cy="15.5" r="1.1" fill="currentColor" stroke="none"/>
          <circle cx="15.5" cy="15.5" r="1.1" fill="currentColor" stroke="none"/>
        </svg>
        <span>${safeEsc(message)}</span>
      `;

      toast.classList.remove("is-visible");
      void toast.offsetWidth;
      toast.classList.add("is-visible");

      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.classList.remove("is-visible");
      }, 2200);
    } catch {}
  }

  function navigateToArtist(slug, announceText) {
    if (!slug) return;
    if (modalOpen) closeModal(false);
    const targetHash = `#artist/${slug}`;
    if (window.location.hash.toLowerCase() !== targetHash.toLowerCase()) {
      window.location.hash = targetHash;
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (announceText) showToast(announceText);
  }

  function spinSurpriseArtist(triggerBtn) {
    const catalog = getCatalogArtists();
    if (catalog.length === 0) return;

    if (triggerBtn) {
      triggerBtn.classList.remove("is-spinning");
      void triggerBtn.offsetWidth;
      triggerBtn.classList.add("is-spinning");
    }

    const currentSlug = parseArtistSlug();
    const pool = catalog.length > 1 ? catalog.filter((a) => a.id !== currentSlug) : catalog;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;

    navigateToArtist(pick.id, `Spinning up ${pick.name}`);
  }

  function buildDockElement() {
    const dock = document.createElement("section");
    dock.className = DOCK_CLASS;
    dock.setAttribute("aria-label", "Quick Discovery and Recently Viewed Artists");
    const shortcutLabel = isMacPlatform() ? "⌘K" : "Ctrl K";

    dock.innerHTML = `
      <div class="edm-qj-head">
        <div class="edm-qj-title-group">
          <span class="edm-qj-eyebrow">
            <span class="edm-qj-dot" aria-hidden="true"></span>
            <span class="edm-qj-eyebrow-text">Quick Discovery</span>
          </span>
          <span class="edm-qj-subtitle">Jump to any artist or spin a new vibe</span>
        </div>
        <div class="edm-qj-actions">
          <button type="button" class="edm-qj-btn edm-qj-btn--dice" tabindex="-1" aria-label="Surprise me with a random artist">
            <svg class="edm-qj-dice-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4"/>
              <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>
            </svg>
            <span>Surprise me</span>
          </button>
          <button type="button" class="edm-qj-btn edm-qj-btn--jump" tabindex="-1" aria-label="Open Quick Jump artist spotlight">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7"/>
              <line x1="20" y1="20" x2="16.2" y2="16.2"/>
            </svg>
            <span>Quick jump</span>
            <kbd class="edm-qj-kbd" aria-hidden="true">${safeEsc(shortcutLabel)}</kbd>
          </button>
        </div>
      </div>
      <div class="edm-qj-history" hidden>
        <div class="edm-qj-history-meta">
          <span class="edm-qj-history-label">Jump back in</span>
          <button type="button" class="edm-qj-clear" tabindex="-1" aria-label="Clear recently viewed artists">Clear</button>
        </div>
        <div class="edm-qj-rail" role="list"></div>
      </div>
    `;

    const diceBtn = dock.querySelector(".edm-qj-btn--dice");
    const jumpBtn = dock.querySelector(".edm-qj-btn--jump");
    const clearBtn = dock.querySelector(".edm-qj-clear");

    if (diceBtn) {
      diceBtn.addEventListener("click", () => spinSurpriseArtist(diceBtn));
    }
    if (jumpBtn) {
      jumpBtn.addEventListener("click", () => openModal());
    }
    if (clearBtn) {
      clearBtn.addEventListener("click", () => clearHistory());
    }

    return dock;
  }

  function renderDockHistory(dock) {
    const historyWrap = dock.querySelector(".edm-qj-history");
    const rail = dock.querySelector(".edm-qj-rail");
    const eyebrowText = dock.querySelector(".edm-qj-eyebrow-text");
    const subtitle = dock.querySelector(".edm-qj-subtitle");
    if (!historyWrap || !rail) return;

    const currentSlug = parseArtistSlug();
    const catalog = getCatalogArtists();
    const catalogIds = catalog.length > 0 ? new Set(catalog.map((a) => a.id)) : null;
    const list = readHistory();
    const visible = list.filter(
      (item) =>
        item &&
        item.id &&
        item.id !== currentSlug &&
        (!catalogIds || catalogIds.has(item.id)),
    );

    if (visible.length === 0) {
      historyWrap.hidden = true;
      rail.innerHTML = "";
      if (eyebrowText) eyebrowText.textContent = "Quick Discovery";
      if (subtitle) {
        subtitle.textContent = "Jump to any artist or spin a new vibe";
      }
      return;
    }

    historyWrap.hidden = false;
    if (eyebrowText) eyebrowText.textContent = "Jump Back In";
    if (subtitle) {
      subtitle.textContent = `${visible.length} recently explored ${visible.length === 1 ? "artist" : "artists"}`;
    }

    rail.innerHTML = visible
      .map((item) => {
        const dotColor = genreDotColor(item.genre);
        const rel = formatRelativeTime(item.ts);
        return `
          <a class="edm-qj-chip" role="listitem" tabindex="-1" href="#artist/${safeEsc(item.id)}" aria-label="Jump back to ${safeEsc(item.name)}">
            <span class="edm-qj-chip-dot" style="--edm-dot:${dotColor}" aria-hidden="true"></span>
            <span class="edm-qj-chip-name">${safeEsc(item.name)}</span>
            <span class="edm-qj-chip-time">${safeEsc(rel)}</span>
          </a>
        `;
      })
      .join("");
  }

  function syncDock(forceRefresh = false) {
    const mainEl = document.querySelector("main");
    if (
      !mainEl ||
      mainEl.querySelector(".loading, .recovery") ||
      mainEl.children.length === 0
    ) {
      const existingDock = mainEl?.querySelector(`:scope > .${DOCK_CLASS}`);
      if (existingDock) existingDock.remove();
      return;
    }

    // Ensure dock is never placed inside #reading or before #combine
    let dock = mainEl.querySelector(`:scope > .${DOCK_CLASS}`);
    if (!dock) {
      dock = buildDockElement();
      mainEl.appendChild(dock);
      forceRefresh = true;
    } else if (mainEl.lastElementChild !== dock) {
      mainEl.appendChild(dock);
    }

    const currentRoute = window.location.hash || "#discover";
    if (forceRefresh || dock.dataset.route !== currentRoute) {
      dock.dataset.route = currentRoute;
      renderDockHistory(dock);
    }
  }

  // ==========================================================================
  // Quick-Jump Spotlight Modal (Cmd/Ctrl + K)
  // ==========================================================================

  function ensureModal() {
    let overlay = document.getElementById(OVERLAY_ID);
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.className = "edm-qj-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Quick jump to artist");
    overlay.setAttribute("aria-hidden", "true");
    overlay.hidden = true;

    overlay.innerHTML = `
      <div class="edm-qj-backdrop" data-qj-close="1"></div>
      <div class="edm-qj-dialog" role="document">
        <div class="edm-qj-input-row">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/>
            <line x1="20" y1="20" x2="16.2" y2="16.2"/>
          </svg>
          <input
            type="text"
            class="edm-qj-input"
            placeholder="Jump to artist, genre, or track…"
            autocomplete="off"
            spellcheck="false"
            aria-label="Search artists, genres, or tracks"
          />
          <button type="button" class="edm-qj-input-clear" tabindex="-1" aria-label="Clear search" hidden>×</button>
          <button type="button" class="edm-qj-close-btn" tabindex="-1" data-qj-close="1" aria-label="Close quick jump">Esc</button>
        </div>
        <div class="edm-qj-results" role="listbox" aria-label="Artists"></div>
        <div class="edm-qj-footer">
          <div class="edm-qj-hints" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> Move</span>
            <span><kbd>↵</kbd> Open</span>
            <span><kbd>esc</kbd> Close</span>
          </div>
          <button type="button" class="edm-qj-modal-dice" tabindex="-1" aria-label="Pick a random artist">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4"/>
              <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>
            </svg>
            <span>Surprise me</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const input = overlay.querySelector(".edm-qj-input");
    const clearBtn = overlay.querySelector(".edm-qj-input-clear");
    const modalDice = overlay.querySelector(".edm-qj-modal-dice");
    const resultsEl = overlay.querySelector(".edm-qj-results");

    overlay.addEventListener("click", (event) => {
      const target = event.target;
      if (target && target.closest && target.closest("[data-qj-close]")) {
        closeModal(true);
      }
    });

    if (input) {
      input.addEventListener("input", () => {
        modalQuery = input.value;
        activeIndex = 0;
        if (clearBtn) clearBtn.hidden = !modalQuery;
        renderModalResults();
      });

      input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          if (currentResults.length > 0) {
            activeIndex = (activeIndex + 1) % currentResults.length;
            highlightActiveResult();
          }
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          if (currentResults.length > 0) {
            activeIndex = (activeIndex - 1 + currentResults.length) % currentResults.length;
            highlightActiveResult();
          }
        } else if (event.key === "Enter") {
          if (currentResults.length > 0) {
            event.preventDefault();
            const chosen = currentResults[Math.max(0, Math.min(activeIndex, currentResults.length - 1))];
            if (chosen) navigateToArtist(chosen.id, `Opened ${chosen.name}`);
          }
        } else if (event.key === "Escape") {
          event.preventDefault();
          closeModal(true);
        }
      });
    }

    if (clearBtn && input) {
      clearBtn.addEventListener("click", () => {
        modalQuery = "";
        input.value = "";
        clearBtn.hidden = true;
        activeIndex = 0;
        renderModalResults();
        input.focus();
      });
    }

    if (modalDice) {
      modalDice.addEventListener("click", () => spinSurpriseArtist(modalDice));
    }

    if (resultsEl) {
      resultsEl.addEventListener("click", (event) => {
        const btn = event.target?.closest?.(".edm-qj-item");
        if (!btn) return;
        const slug = btn.dataset.slug || "";
        const name = btn.dataset.name || "";
        if (slug) navigateToArtist(slug, name ? `Opened ${name}` : "");
      });

      resultsEl.addEventListener("mousemove", (event) => {
        const btn = event.target?.closest?.(".edm-qj-item");
        if (!btn) return;
        const idx = Number(btn.dataset.index);
        if (Number.isFinite(idx) && idx !== activeIndex) {
          activeIndex = idx;
          highlightActiveResult(false);
        }
      });
    }

    return overlay;
  }

  function buildResultsList(queryText) {
    const catalog = getCatalogArtists();
    const q = String(queryText || "").trim().toLowerCase();

    if (!q) {
      const history = readHistory();
      const historyIds = new Set(history.map((h) => h.id));
      const recentEntries = [];
      for (let i = 0; i < history.length; i++) {
        const found = catalog.find((a) => a.id === history[i].id);
        if (catalog.length > 0 && !found) continue;
        recentEntries.push({
          id: history[i].id,
          name: found?.name || history[i].name,
          primaryGenre: found?.primaryGenre || history[i].genre,
          genres: found?.genres || [history[i].genre],
          group: "recent",
          meta: formatRelativeTime(history[i].ts),
        });
      }

      const restEntries = catalog
        .filter((a) => !historyIds.has(a.id))
        .slice(0, 12)
        .map((a) => ({
          id: a.id,
          name: a.name,
          primaryGenre: a.primaryGenre,
          genres: a.genres,
          group: "catalog",
          meta: a.genres.slice(0, 2).join(" · "),
        }));

      return [...recentEntries, ...restEntries];
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = [];
    for (let i = 0; i < catalog.length; i++) {
      const a = catalog[i];
      if (tokens.every((t) => a.searchBlob.includes(t))) {
        const matchedTrack = a.trackTitles.find((tr) => tr.toLowerCase().includes(q));
        const nameBoost = a.name.toLowerCase().startsWith(q) ? 2 : a.name.toLowerCase().includes(q) ? 1 : 0;
        matches.push({
          id: a.id,
          name: a.name,
          primaryGenre: a.primaryGenre,
          genres: a.genres,
          group: "match",
          score: nameBoost,
          meta: matchedTrack ? `Track · ${matchedTrack}` : a.genres.slice(0, 2).join(" · "),
        });
      }
    }

    matches.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return matches.slice(0, 16);
  }

  function highlightActiveResult(scrollIntoView = true) {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    const items = overlay.querySelectorAll(".edm-qj-item");
    for (let i = 0; i < items.length; i++) {
      const isCurrent = i === activeIndex;
      items[i].classList.toggle("is-active", isCurrent);
      items[i].setAttribute("aria-selected", isCurrent ? "true" : "false");
      if (isCurrent && scrollIntoView && typeof items[i].scrollIntoView === "function") {
        items[i].scrollIntoView({ block: "nearest" });
      }
    }
  }

  function renderModalResults() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    const resultsEl = overlay.querySelector(".edm-qj-results");
    if (!resultsEl) return;

    currentResults = buildResultsList(modalQuery);
    if (activeIndex >= currentResults.length) activeIndex = 0;

    if (currentResults.length === 0) {
      resultsEl.innerHTML = `<div class="edm-qj-empty">No artists match “${safeEsc(modalQuery.trim())}”. Try a genre like <em>Dubstep</em> or <em>Melodic</em>.</div>`;
      return;
    }

    let html = "";
    let lastGroup = "";
    for (let i = 0; i < currentResults.length; i++) {
      const item = currentResults[i];
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const label =
          item.group === "recent"
            ? "Recent"
            : item.group === "catalog"
              ? "Explore Artists"
              : `Matches (${currentResults.length})`;
        html += `<div class="edm-qj-section-label">${safeEsc(label)}</div>`;
      }

      const dotColor = genreDotColor(item.primaryGenre);
      const isCurrent = i === activeIndex;
      html += `
        <button
          type="button"
          class="edm-qj-item${isCurrent ? " is-active" : ""}"
          role="option"
          tabindex="-1"
          aria-selected="${isCurrent ? "true" : "false"}"
          data-index="${i}"
          data-slug="${safeEsc(item.id)}"
          data-name="${safeEsc(item.name)}"
        >
          <span class="edm-qj-item-dot" style="--edm-dot:${dotColor}" aria-hidden="true"></span>
          <span class="edm-qj-item-body">
            <span class="edm-qj-item-name">${safeEsc(item.name)}</span>
            ${item.meta ? `<span class="edm-qj-item-meta">${safeEsc(item.meta)}</span>` : ""}
          </span>
          <span class="edm-qj-item-arrow" aria-hidden="true">→</span>
        </button>
      `;
    }

    resultsEl.innerHTML = html;
  }

  function openModal() {
    const overlay = ensureModal();
    if (modalOpen) return;
    lastFocusedEl = document.activeElement;
    modalOpen = true;
    modalQuery = "";
    activeIndex = 0;

    overlay.hidden = false;
    overlay.setAttribute("aria-hidden", "false");
    const input = overlay.querySelector(".edm-qj-input");
    const clearBtn = overlay.querySelector(".edm-qj-input-clear");
    if (input) input.value = "";
    if (clearBtn) clearBtn.hidden = true;

    renderModalResults();
    requestAnimationFrame(() => {
      overlay.classList.add("is-open");
      if (input) input.focus({ preventScroll: true });
    });
  }

  function closeModal(restoreFocus = true) {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay || !modalOpen) return;
    modalOpen = false;
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    window.setTimeout(() => {
      if (!modalOpen) overlay.hidden = true;
    }, 180);

    if (restoreFocus && lastFocusedEl && lastFocusedEl.isConnected && typeof lastFocusedEl.focus === "function") {
      try {
        lastFocusedEl.focus({ preventScroll: true });
      } catch {}
    }
    lastFocusedEl = null;
  }

  function scheduleSync(force = false) {
    if (mountRaf) return;
    mountRaf = requestAnimationFrame(() => {
      mountRaf = 0;
      try {
        const mainEl = document.querySelector("main");
        if (
          !mainEl ||
          mainEl.querySelector(".loading, .recovery") ||
          mainEl.children.length === 0
        ) {
          const existingDock = mainEl?.querySelector(`:scope > .${DOCK_CLASS}`);
          if (existingDock) existingDock.remove();
          return;
        }
        const recorded = mainEl.querySelector(".hero, #reading")
          ? recordCurrentArtistVisit()
          : false;
        syncDock(force || recorded);
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !event.altKey) {
          event.preventDefault();
          if (modalOpen) {
            closeModal(true);
          } else {
            openModal();
          }
          return;
        }
        if (event.key === "Escape" && modalOpen) {
          event.preventDefault();
          closeModal(true);
        }
      });

      window.addEventListener("hashchange", () => {
        scheduleSync(true);
        setTimeout(() => scheduleSync(true), 160);
        setTimeout(() => scheduleSync(false), 420);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver((mutations) => {
          // Ignore updates that only touch our own dock element
          let relevant = false;
          for (let i = 0; i < mutations.length; i++) {
            const target = mutations[i].target;
            if (target && target.closest && target.closest(`.${DOCK_CLASS}`)) continue;
            relevant = true;
            break;
          }
          if (!relevant) return;
          scheduleSync(false);
        });
        observer.observe(mainEl, { childList: true });
      }

      scheduleSync(true);
      setTimeout(() => scheduleSync(true), 220);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const PROGRESS_ID = "edm-rc-progress";
  const RIPPLE_LAYER_ID = "edm-ripple-layer";
  const PILL_ID = "edm-rc-pill";
  const SHEET_ID = "edm-rc-sheet";
  const BACKDROP_ID = "edm-rc-backdrop";
  const RING_CIRCUMFERENCE = 2 * Math.PI * 12.5;
  const WPM = 220;

  const RIPPLE_SELECTOR = [
    "button.heart",
    "article a",
    "a.edm-listen-pill",
    "a.edm-start-pill",
    "a.edm-brand-stream-btn",
    "button.edm-sonic-share-btn",
    "button.edm-qj-btn",
    "a.edm-qj-chip",
    ".edm-dash-card",
    ".edm-dash-pill",
    ".edm-rc-pill",
    ".edm-rc-item",
    ".edm-rc-action",
  ].join(", ");

  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  const isReducedMotion = () => Boolean(reducedMotionQuery?.matches);

  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const cleanText = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

  let progressBarEl = null;
  let progressFillEl = null;
  let rippleLayerEl = null;
  let pillEl = null;
  let sheetEl = null;
  let backdropEl = null;

  let isArtistView = false;
  let sheetOpen = false;
  let sections = [];
  let totalWords = 0;
  let totalMinutes = 1;
  let artistTitle = "";
  let currentRouteKey = "";
  let activeSectionIdx = -1;
  let scrollRaf = 0;
  let syncRaf = 0;
  let flashTimer = 0;
  let lastFlashedEl = null;

  function vibrate(ms) {
    if (isReducedMotion()) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms);
      }
    } catch {}
  }

  function parseArtistSlug() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#artist\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function ensureShellElements() {
    if (!document.body) return false;

    if (!progressBarEl || !progressBarEl.isConnected) {
      progressBarEl = document.getElementById(PROGRESS_ID);
      if (!progressBarEl) {
        progressBarEl = document.createElement("div");
        progressBarEl.id = PROGRESS_ID;
        progressBarEl.className = "edm-rc-progress";
        progressBarEl.setAttribute("aria-hidden", "true");
        progressBarEl.innerHTML = `<div class="edm-rc-progress-fill"></div>`;
        document.body.appendChild(progressBarEl);
      }
      progressFillEl = progressBarEl.querySelector(".edm-rc-progress-fill");
    }

    if (!rippleLayerEl || !rippleLayerEl.isConnected) {
      rippleLayerEl = document.getElementById(RIPPLE_LAYER_ID);
      if (!rippleLayerEl) {
        rippleLayerEl = document.createElement("div");
        rippleLayerEl.id = RIPPLE_LAYER_ID;
        rippleLayerEl.className = "edm-ripple-layer";
        rippleLayerEl.setAttribute("aria-hidden", "true");
        document.body.appendChild(rippleLayerEl);
      }
    }

    if (!backdropEl || !backdropEl.isConnected) {
      backdropEl = document.getElementById(BACKDROP_ID);
      if (!backdropEl) {
        backdropEl = document.createElement("div");
        backdropEl.id = BACKDROP_ID;
        backdropEl.className = "edm-rc-backdrop";
        backdropEl.setAttribute("aria-hidden", "true");
        backdropEl.hidden = true;
        backdropEl.addEventListener("click", () => setSheetOpen(false));
        document.body.appendChild(backdropEl);
      }
    }

    if (!sheetEl || !sheetEl.isConnected) {
      sheetEl = document.getElementById(SHEET_ID);
      if (!sheetEl) {
        sheetEl = document.createElement("div");
        sheetEl.id = SHEET_ID;
        sheetEl.className = "edm-rc-sheet";
        sheetEl.setAttribute("role", "dialog");
        sheetEl.setAttribute("aria-modal", "false");
        sheetEl.setAttribute("aria-label", "Chapter navigator");
        sheetEl.hidden = true;
        sheetEl.innerHTML = `
          <div class="edm-rc-sheet-head">
            <div class="edm-rc-sheet-titles">
              <span class="edm-rc-sheet-eyebrow">Now Reading</span>
              <strong class="edm-rc-sheet-artist"></strong>
            </div>
            <button type="button" class="edm-rc-sheet-close" tabindex="-1" aria-label="Close chapter navigator">×</button>
          </div>
          <div class="edm-rc-sheet-meter" aria-hidden="true">
            <div class="edm-rc-sheet-meter-track">
              <div class="edm-rc-sheet-meter-fill"></div>
            </div>
            <div class="edm-rc-sheet-meter-meta">
              <span class="edm-rc-sheet-pct">0% complete</span>
              <span class="edm-rc-sheet-est"></span>
            </div>
          </div>
          <div class="edm-rc-sheet-list" role="list"></div>
          <div class="edm-rc-sheet-foot">
            <button type="button" class="edm-rc-action" data-rc-jump="top" tabindex="-1">↑ Top</button>
            <button type="button" class="edm-rc-action" data-rc-jump="end" tabindex="-1">↓ End</button>
          </div>
        `;
        document.body.appendChild(sheetEl);

        sheetEl
          .querySelector(".edm-rc-sheet-close")
          ?.addEventListener("click", () => setSheetOpen(false));

        sheetEl.addEventListener("click", (event) => {
          const item = event.target?.closest?.(".edm-rc-item");
          if (item) {
            const idx = Number(item.dataset.rcIndex);
            if (Number.isFinite(idx) && sections[idx]) {
              jumpToSection(sections[idx]);
              setSheetOpen(false);
            }
            return;
          }
          const action = event.target?.closest?.(".edm-rc-action");
          if (action) {
            const mode = action.dataset.rcJump;
            vibrate(6);
            setSheetOpen(false);
            if (mode === "top") {
              window.scrollTo({ top: 0, behavior: isReducedMotion() ? "auto" : "smooth" });
            } else if (mode === "end") {
              window.scrollTo({
                top: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
                behavior: isReducedMotion() ? "auto" : "smooth",
              });
            }
          }
        });
      }
    }

    if (!pillEl || !pillEl.isConnected) {
      pillEl = document.getElementById(PILL_ID);
      if (!pillEl) {
        pillEl = document.createElement("button");
        pillEl.id = PILL_ID;
        pillEl.type = "button";
        pillEl.className = "edm-rc-pill";
        pillEl.tabIndex = -1;
        pillEl.hidden = true;
        pillEl.setAttribute("aria-expanded", "false");
        pillEl.setAttribute("aria-controls", SHEET_ID);
        pillEl.setAttribute("aria-label", "Open chapter navigator and reading progress");
        pillEl.innerHTML = `
          <span class="edm-rc-ring-wrap" aria-hidden="true">
            <svg class="edm-rc-ring" viewBox="0 0 32 32" width="28" height="28">
              <circle class="edm-rc-ring-track" cx="16" cy="16" r="12.5" />
              <circle class="edm-rc-ring-fill" cx="16" cy="16" r="12.5" />
            </svg>
            <span class="edm-rc-ring-core">
              <span class="edm-rc-ring-num">0</span>
              <svg class="edm-rc-ring-check" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3.2 8.4 6.5 11.7 12.8 4.8" />
              </svg>
            </span>
          </span>
          <span class="edm-rc-copy">
            <span class="edm-rc-section">Overview</span>
            <span class="edm-rc-meta">1m left</span>
          </span>
          <svg class="edm-rc-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m18 15-6-6-6 6" />
          </svg>
        `;
        pillEl.addEventListener("click", () => {
          vibrate(6);
          setSheetOpen(!sheetOpen);
        });
        document.body.appendChild(pillEl);
      }
    }

    return true;
  }

  function extractHeadingText(el, fallback) {
    if (!el) return fallback;
    const h = el.matches?.("h1,h2,h3,h4")
      ? el
      : el.querySelector?.("h2,h3,h4,summary,strong");
    const raw = cleanText(h ? h.textContent : "");
    if (!raw) return fallback;
    return raw.length > 52 ? `${raw.slice(0, 50).trimEnd()}…` : raw;
  }

  function collectSections(mainEl) {
    const found = [];
    const seen = new Set();

    const add = (el, kind, badge, title) => {
      if (!el || seen.has(el) || !el.isConnected) return;
      seen.add(el);
      found.push({ el, kind, badge, title: cleanText(title) || badge });
    };

    const tracks = mainEl.querySelector("#tracks");
    if (tracks) {
      add(tracks, "music", "Music", "Music & Start Here");
    }

    const chapters = mainEl.querySelectorAll('#reading [id^="chapter-"], [id^="chapter-"]');
    chapters.forEach((ch, idx) => {
      const title = extractHeadingText(ch, `Chapter ${idx + 1}`);
      add(ch, "chapter", `Ch ${idx + 1}`, title);
    });

    const timelineEl =
      mainEl.querySelector("#timeline") ||
      Array.from(mainEl.querySelectorAll("h2")).find((h) =>
        /timeline|milestone|career|story arc/i.test(h.textContent || ""),
      );
    if (timelineEl) {
      add(timelineEl, "timeline", "Era", "Timeline & Milestones");
    }

    const relatedEl =
      mainEl.querySelector("#related, #explore") ||
      Array.from(mainEl.querySelectorAll("h2")).find((h) =>
        /related|explore|more vibes|similar/i.test(h.textContent || ""),
      );
    if (relatedEl) {
      add(relatedEl, "explore", "Next", "Explore Related Artists");
    }

    found.sort((a, b) => {
      if (a.el === b.el) return 0;
      const pos = a.el.compareDocumentPosition(b.el);
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    return found;
  }

  function estimateWordCount(mainEl) {
    const readingEl = mainEl.querySelector("#reading");
    const target = readingEl || mainEl;
    const text = cleanText(target?.textContent || "");
    if (!text) return 0;
    return text.split(" ").filter(Boolean).length;
  }

  function formatRemaining(progress) {
    if (progress >= 0.94) return "Done";
    const remainingWords = Math.max(0, totalWords * (1 - progress));
    const minutes = remainingWords / WPM;
    if (minutes < 0.75) return "< 1m left";
    return `${Math.ceil(minutes)}m left`;
  }

  function renderSheetList() {
    if (!sheetEl) return;
    const artistNode = sheetEl.querySelector(".edm-rc-sheet-artist");
    const estNode = sheetEl.querySelector(".edm-rc-sheet-est");
    const listNode = sheetEl.querySelector(".edm-rc-sheet-list");
    if (artistNode) artistNode.textContent = artistTitle || "Artist profile";
    if (estNode) estNode.textContent = `${totalMinutes} min read`;
    if (!listNode) return;

    listNode.innerHTML = sections
      .map(
        (sec, i) => `
          <button
            type="button"
            class="edm-rc-item"
            role="listitem"
            tabindex="-1"
            data-rc-index="${i}"
          >
            <span class="edm-rc-item-node" aria-hidden="true"></span>
            <span class="edm-rc-item-badge">${esc(sec.badge)}</span>
            <span class="edm-rc-item-title">${esc(sec.title)}</span>
          </button>
        `,
      )
      .join("");
  }

  function setSheetOpen(open) {
    if (!sheetEl || !pillEl || !backdropEl) return;
    const next = Boolean(open && isArtistView && sections.length > 0);
    if (sheetOpen === next) return;
    sheetOpen = next;

    pillEl.setAttribute("aria-expanded", next ? "true" : "false");
    pillEl.classList.toggle("is-open", next);

    if (next) {
      updateScrollMetrics();
      backdropEl.hidden = false;
      sheetEl.hidden = false;
      requestAnimationFrame(() => {
        if (!sheetOpen) return;
        backdropEl.classList.add("is-open");
        sheetEl.classList.add("is-open");
      });
    } else {
      backdropEl.classList.remove("is-open");
      sheetEl.classList.remove("is-open");
      window.setTimeout(() => {
        if (!sheetOpen) {
          backdropEl.hidden = true;
          sheetEl.hidden = true;
        }
      }, 200);
    }
  }

  function jumpToSection(sec) {
    if (!sec || !sec.el || !sec.el.isConnected) return;
    vibrate(6);
    const rect = sec.el.getBoundingClientRect();
    const targetTop = Math.max(0, window.scrollY + rect.top - 22);
    window.scrollTo({
      top: targetTop,
      behavior: isReducedMotion() ? "auto" : "smooth",
    });

    if (lastFlashedEl) {
      lastFlashedEl.classList.remove("edm-rc-target-flash");
      lastFlashedEl = null;
    }
    window.clearTimeout(flashTimer);
    if (!isReducedMotion()) {
      const target = sec.el;
      target.classList.remove("edm-rc-target-flash");
      void target.offsetWidth;
      target.classList.add("edm-rc-target-flash");
      lastFlashedEl = target;
      flashTimer = window.setTimeout(() => {
        if (lastFlashedEl) {
          lastFlashedEl.classList.remove("edm-rc-target-flash");
          lastFlashedEl = null;
        }
      }, 1150);
    }
  }

  function updateScrollMetrics() {
    if (!ensureShellElements()) return;

    const docEl = document.documentElement;
    const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
    const scrollY = Math.max(0, window.scrollY || docEl.scrollTop || 0);
    const progress = maxScroll > 8 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
    const pct = Math.round(progress * 100);

    // 1. Update top acid-lime scroll progress bar across all views
    if (progressFillEl) {
      progressFillEl.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (progressBarEl) {
      progressBarEl.classList.toggle("is-active", scrollY > 12);
    }

    // 2. Update floating Reading Companion pill on artist profiles only
    if (!pillEl || !sheetEl) return;
    const shouldShowPill = isArtistView && sections.length > 0 && scrollY > 140;
    if (!isArtistView || sections.length === 0) {
      pillEl.hidden = true;
      pillEl.classList.remove("is-visible", "is-complete");
      if (sheetOpen) setSheetOpen(false);
      return;
    }

    pillEl.hidden = false;
    pillEl.classList.toggle("is-visible", shouldShowPill);
    pillEl.classList.toggle("is-complete", progress >= 0.94);

    if (!shouldShowPill && sheetOpen) {
      setSheetOpen(false);
    }

    // Determine currently active section
    const probeY = window.innerHeight * 0.34;
    let activeIdx = 0;
    for (let i = 0; i < sections.length; i++) {
      const rect = sections[i].el.getBoundingClientRect();
      if (rect.top <= probeY) {
        activeIdx = i;
      } else {
        break;
      }
    }
    if (progress >= 0.96 && sections.length > 0) {
      activeIdx = sections.length - 1;
    }

    const activeSec = sections[activeIdx] || sections[0];
    const ringFill = pillEl.querySelector(".edm-rc-ring-fill");
    const ringNum = pillEl.querySelector(".edm-rc-ring-num");
    const secLabel = pillEl.querySelector(".edm-rc-section");
    const metaLabel = pillEl.querySelector(".edm-rc-meta");

    if (ringFill) {
      const offset = RING_CIRCUMFERENCE * (1 - progress);
      ringFill.style.strokeDashoffset = offset.toFixed(2);
    }
    if (ringNum) {
      ringNum.textContent = String(pct);
    }
    if (secLabel && activeSec) {
      secLabel.textContent = activeSec.badge === "Music" ? "Music" : activeSec.title;
    }
    if (metaLabel) {
      metaLabel.textContent = `${formatRemaining(progress)} · ${pct}%`;
    }

    // Update expanded sheet state
    const meterFill = sheetEl.querySelector(".edm-rc-sheet-meter-fill");
    const pctNode = sheetEl.querySelector(".edm-rc-sheet-pct");
    if (meterFill) {
      meterFill.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (pctNode) {
      pctNode.textContent =
        progress >= 0.94 ? "Finished reading" : `${pct}% complete`;
    }

    if (activeIdx !== activeSectionIdx || sheetOpen) {
      activeSectionIdx = activeIdx;
      const items = sheetEl.querySelectorAll(".edm-rc-item");
      for (let i = 0; i < items.length; i++) {
        items[i].classList.toggle("is-active", i === activeIdx);
        items[i].classList.toggle("is-passed", i < activeIdx || progress >= 0.96);
        items[i].setAttribute("aria-current", i === activeIdx ? "true" : "false");
      }
    }
  }

  function scheduleScrollUpdate() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      try {
        updateScrollMetrics();
      } catch {}
    });
  }

  function syncRouteContext() {
    if (!ensureShellElements()) return;
    const mainEl = document.querySelector("main");
    const slug = parseArtistSlug();
    const loading = Boolean(!mainEl || mainEl.querySelector(".loading, .recovery"));
    const nextIsArtist = Boolean(slug && !loading && mainEl?.querySelector(".hero, #reading, #tracks"));
    const routeKey = `${slug}|${nextIsArtist ? "1" : "0"}|${mainEl?.querySelectorAll('[id^="chapter-"]').length || 0}`;

    if (routeKey !== currentRouteKey) {
      if (sheetOpen && !nextIsArtist) setSheetOpen(false);
      currentRouteKey = routeKey;
    }

    isArtistView = nextIsArtist;

    if (isArtistView && mainEl) {
      artistTitle = cleanText(mainEl.querySelector("h1")?.textContent || "") || slug;
      sections = collectSections(mainEl);
      totalWords = estimateWordCount(mainEl);
      totalMinutes = Math.max(1, Math.round(totalWords / WPM));
      activeSectionIdx = -1;
      renderSheetList();
    } else {
      sections = [];
      artistTitle = "";
      totalWords = 0;
      totalMinutes = 1;
      activeSectionIdx = -1;
    }

    updateScrollMetrics();
  }

  function scheduleSync() {
    if (syncRaf) return;
    syncRaf = requestAnimationFrame(() => {
      syncRaf = 0;
      try {
        syncRouteContext();
      } catch {}
    });
  }

  function spawnRipple(event) {
    if (isReducedMotion()) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!rippleLayerEl || !rippleLayerEl.isConnected) return;

    const target = event.target?.closest?.(RIPPLE_SELECTOR);
    if (!target) return;

    if (target.matches?.("button.heart")) {
      vibrate(10);
    }

    const rect = target.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const size = Math.min(220, Math.max(56, Math.hypot(rect.width, rect.height) * 0.65));
    const dot = document.createElement("span");
    dot.className = "edm-ripple-dot";
    dot.style.width = `${size.toFixed(0)}px`;
    dot.style.height = `${size.toFixed(0)}px`;
    dot.style.left = `${event.clientX.toFixed(1)}px`;
    dot.style.top = `${event.clientY.toFixed(1)}px`;

    // Clip ripple subtly to dark lime glow for hearts & action buttons
    if (
      target.matches?.(
        "button.heart, button.edm-sonic-share-btn, .edm-rc-pill, .edm-rc-action",
      )
    ) {
      dot.classList.add("is-lime");
    }

    rippleLayerEl.appendChild(dot);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      dot.remove();
    };
    dot.addEventListener("animationend", cleanup, { once: true });
    window.setTimeout(cleanup, 520);
  }

  function init() {
    try {
      ensureShellElements();

      window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
      window.addEventListener("resize", scheduleScrollUpdate, { passive: true });

      window.addEventListener("hashchange", () => {
        setSheetOpen(false);
        scheduleSync();
        window.setTimeout(scheduleSync, 140);
        window.setTimeout(scheduleSync, 380);
      });

      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && sheetOpen) {
          event.preventDefault();
          setSheetOpen(false);
        }
      });

      document.addEventListener("pointerdown", spawnRipple, { passive: true });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          scheduleSync();
        });
        observer.observe(mainEl, { childList: true });
      }

      scheduleSync();
      window.setTimeout(scheduleSync, 220);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const PANEL_CLASS = "edm-vibes-panel";
  const EMPTY_CLASS = "edm-vibes-empty";
  const CARD_HIDDEN_ATTR = "data-vibe-hidden";
  const CARD_SPOTLIGHT_CLASS = "edm-vibes-card-spotlight";
  const CARD_ENTER_CLASS = "edm-vibes-card-enter";

  const MOODS = [
    {
      id: "all",
      label: "All vibes",
      accent: "#bcff72",
      accentRgb: "188, 255, 114",
      icon: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/><rect x="2" y="9" width="5" height="5" rx="1.2"/><rect x="9" y="9" width="5" height="5" rx="1.2"/></svg>`,
      pattern: null,
    },
    {
      id: "euphoric",
      label: "Euphoric melodic",
      accent: "#72e8ff",
      accentRgb: "114, 232, 255",
      icon: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 9.5c1.8-3.8 3.2-3.8 5 0s3.2 3.8 5 0 2.5-3.2 3-1.5"/><path d="M8 2.2v1.6M3.8 4l1.1 1.1M12.2 4l-1.1 1.1"/></svg>`,
      pattern:
        /\b(melodic\s*(?:dubstep|bass)|future\s*bass|trance|progressive\s*(?:trance|house)|electronic\s*pop|electropop|indie\s*electronic|dance-?\s*pop|alternative\s*pop|folk\s*bass|downtempo)\b/i,
    },
    {
      id: "heavy",
      label: "Heavy & bass",
      accent: "#ff7272",
      accentRgb: "255, 114, 114",
      icon: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 1.8 3.8 9h3.9l-.9 5.2L12.2 7H8.3l.9-5.2Z"/></svg>`,
      pattern:
        /\b(dubstep|riddim|metalstep|trap|bass\s*house|midtempo\s*bass|experimental\s*bass|heavy\s*bass|bass\s*music|melodic\s*(?:dubstep|bass)|drum\s*(?:&|and|['’]?n['’]?)\s*bass|dnb|electro\s*house|rock\s*crossover|techno)\b/i,
    },
    {
      id: "festival",
      label: "Festival anthems",
      accent: "#ffd166",
      accentRgb: "255, 209, 102",
      icon: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 1.6 1.7 4.2 4.5.4-3.4 3 1 4.4L8 11.3 4.2 13.6l1-4.4-3.4-3 4.5-.4L8 1.6Z"/></svg>`,
      pattern:
        /\b(house|big\s*room\s*house|progressive\s*(?:house|trance)|electro\s*house|bass\s*house|trance|future\s*bass|dance-?\s*pop|electronic\s*pop|electropop|disco|future\s*funk|electro-?\s*soul|techno|\belectro\b)\b/i,
    },
  ];

  const MOOD_BY_ID = new Map(MOODS.map((m) => [m.id, m]));

  let activeMood = "all";
  let lastRouteSlug = "";
  let syncRaf = 0;
  let visibilityObserver = null;
  let spotlightedCard = null;
  let currentContext = null;

  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");

  const prefersReducedMotion = () => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  };

  function getArtistSlug() {
    const match = (location.hash || "").match(/^#artist\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function cleanText(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function normalizeGenreText(raw) {
    return cleanText(raw)
      .normalize("NFKC")
      .replace(/[’‘]/g, "'")
      .replace(/[-_]+/g, " ");
  }

  function classifyGenres(genreText) {
    const normalized = normalizeGenreText(genreText);
    const matched = new Set(["all"]);
    if (normalized) {
      for (const mood of MOODS) {
        if (mood.pattern && mood.pattern.test(normalized)) {
          matched.add(mood.id);
        }
      }
    }
    return matched;
  }

  function primaryDotColor(moods) {
    if (moods.has("euphoric") && !moods.has("heavy")) return "#72e8ff";
    if (moods.has("heavy") && !moods.has("euphoric")) return "#ff7272";
    if (moods.has("festival")) return "#ffd166";
    return "#bcff72";
  }

  function findRelatedSection(mainEl) {
    if (!mainEl) return null;

    const candidates = Array.from(
      mainEl.querySelectorAll("#related, #explore, h2"),
    ).filter((el) => {
      if (!el.isConnected) return false;
      if (el.closest("#reading") || el.closest("header")) return false;
      if (el.id === "related" || el.id === "explore") return true;
      return /\brelated\s*artists?\b|\bexplore\b|\bsimilar\s*artists?\b/i.test(
        cleanText(el.textContent),
      );
    });

    for (const candidate of candidates) {
      const heading = candidate.matches("h1,h2,h3")
        ? candidate
        : candidate.querySelector("h2,h3") || candidate;

      // Anchor node directly preceding the grid (may be heading itself or its .row wrapper)
      let anchor = heading;
      const rowParent = heading.closest(".row");
      if (rowParent && mainEl.contains(rowParent) && !rowParent.closest("#reading")) {
        anchor = rowParent;
      }

      // Walk forward to locate the related artists card grid
      let sibling = anchor.nextElementSibling;
      let steps = 0;
      let grid = null;

      while (sibling && steps < 5) {
        if (
          sibling.classList.contains(PANEL_CLASS) ||
          sibling.classList.contains(EMPTY_CLASS)
        ) {
          sibling = sibling.nextElementSibling;
          continue;
        }
        if (
          sibling.matches(".grid") ||
          (sibling.querySelectorAll('article a[href^="#artist/"]').length > 0 &&
            !sibling.matches("nav, aside, #reading"))
        ) {
          grid = sibling;
          break;
        }
        // Check inside a section wrapper if heading was wrapped in a container
        if (sibling.matches("h2, h3, #timeline, #tracks, #reading")) break;
        sibling = sibling.nextElementSibling;
        steps++;
      }

      // Fallback: if candidate itself contains a .grid directly
      if (!grid && candidate.id && (candidate.id === "related" || candidate.id === "explore")) {
        const innerGrid = candidate.querySelector(".grid");
        if (innerGrid && !innerGrid.closest("#reading")) {
          grid = innerGrid;
          anchor = innerGrid.previousElementSibling || candidate;
        }
      }

      if (grid && !grid.closest("#reading") && !grid.closest("header")) {
        const cards = Array.from(grid.querySelectorAll("article")).filter(
          (card) => Boolean(card.querySelector('a[href^="#artist/"]')),
        );
        if (cards.length > 0) {
          return { heading, anchor, grid, cards };
        }
      }
    }

    return null;
  }

  function extractCardData(card, index) {
    const link = card.querySelector('a[href^="#artist/"]');
    const href = link ? link.getAttribute("href") || "" : "";
    const slugMatch = href.match(/^#artist\/([^/?#]+)/);
    const slug = slugMatch ? decodeURIComponent(slugMatch[1]) : `artist-${index}`;

    let name = "";
    const h3 = card.querySelector("h3");
    if (h3) {
      const clone = h3.cloneNode(true);
      clone.querySelectorAll("span").forEach((s) => s.remove());
      name = cleanText(clone.textContent);
    }
    if (!name && link) {
      name = cleanText(link.getAttribute("aria-label") || slug.replace(/-/g, " "));
    }

    const smalls = Array.from(card.querySelectorAll("small")).filter(
      (s) => !s.classList.contains("track-match"),
    );
    const genreText = smalls.map((s) => cleanText(s.textContent)).join(" · ");
    const moods = classifyGenres(genreText);

    return {
      card,
      href,
      slug,
      name: name || slug,
      genreText,
      moods,
      dotColor: primaryDotColor(moods),
    };
  }

  function clearSpotlight() {
    if (spotlightedCard) {
      spotlightedCard.classList.remove(CARD_SPOTLIGHT_CLASS);
      spotlightedCard = null;
    }
  }

  function setSpotlight(card) {
    if (spotlightedCard === card) return;
    clearSpotlight();
    if (card && card.isConnected && !card.hasAttribute(CARD_HIDDEN_ATTR)) {
      card.classList.add(CARD_SPOTLIGHT_CLASS);
      spotlightedCard = card;
    }
  }

  function syncSectionVisibility(ctx) {
    if (!ctx || !ctx.panel || !ctx.grid) return;
    const headingHidden =
      ctx.heading.hidden ||
      ctx.heading.style.display === "none" ||
      (ctx.anchor &&
        ctx.anchor !== ctx.heading &&
        (ctx.anchor.hidden || ctx.anchor.style.display === "none"));
    const gridHidden = ctx.grid.hidden || ctx.grid.style.display === "none";
    const shouldHide = Boolean(headingHidden || gridHidden);

    ctx.panel.hidden = shouldHide;
    if (shouldHide && ctx.emptyEl) {
      ctx.emptyEl.hidden = true;
    } else if (ctx.emptyEl) {
      const visibleCount = Number(ctx.panel.dataset.visibleCount || "0");
      ctx.emptyEl.hidden = visibleCount > 0;
    }
  }

  function applyMoodFilter(ctx, moodId, animate = false) {
    if (!ctx || !ctx.panel || !ctx.panel.isConnected) return;
    const mood = MOOD_BY_ID.get(moodId) || MOODS[0];
    activeMood = mood.id;

    // Update theme custom properties on the panel
    ctx.panel.style.setProperty("--vibe-accent", mood.accent);
    ctx.panel.style.setProperty("--vibe-accent-rgb", mood.accentRgb);
    ctx.panel.dataset.activeMood = mood.id;

    // Update mood filter pill active states
    const pills = ctx.panel.querySelectorAll(".edm-vibes-pill");
    for (const pill of pills) {
      const isActive = pill.dataset.mood === mood.id;
      pill.classList.toggle("is-active", isActive);
      pill.setAttribute("aria-pressed", isActive ? "true" : "false");
    }

    // Filter related cards (keeping them in DOM & original order)
    let visibleCount = 0;
    const reduce = prefersReducedMotion();
    const visibleSlugs = new Set();

    for (const item of ctx.items) {
      const matches = mood.id === "all" || item.moods.has(mood.id);
      if (matches) {
        visibleCount++;
        visibleSlugs.add(item.slug);
        const wasHidden = item.card.hasAttribute(CARD_HIDDEN_ATTR);
        item.card.removeAttribute(CARD_HIDDEN_ATTR);
        if (animate && !reduce && wasHidden) {
          item.card.classList.remove(CARD_ENTER_CLASS);
          void item.card.offsetWidth;
          item.card.classList.add(CARD_ENTER_CLASS);
        }
      } else {
        item.card.setAttribute(CARD_HIDDEN_ATTR, "true");
        item.card.classList.remove(CARD_ENTER_CLASS);
        if (spotlightedCard === item.card) clearSpotlight();
      }
    }

    // Filter quick-jump artist link pills to match active mood
    const jumps = ctx.panel.querySelectorAll(".edm-vibes-jump");
    for (const jump of jumps) {
      const matches = visibleSlugs.has(jump.dataset.slug || "");
      jump.classList.toggle("is-dimmed", !matches);
      jump.setAttribute("aria-hidden", matches ? "false" : "true");
    }

    // Update live counter
    const total = ctx.items.length;
    ctx.panel.dataset.visibleCount = String(visibleCount);
    const countEl = ctx.panel.querySelector(".edm-vibes-count");
    if (countEl) {
      countEl.textContent =
        mood.id === "all"
          ? `${total} ${total === 1 ? "artist" : "artists"}`
          : `${visibleCount} of ${total} matching`;
    }

    // Update empty state box
    if (ctx.emptyEl) {
      const msg = ctx.emptyEl.querySelector(".edm-vibes-empty-text");
      if (msg) {
        msg.textContent = `No related artists match "${mood.label}" here.`;
      }
      ctx.emptyEl.hidden = ctx.panel.hidden || visibleCount > 0;
    }
  }

  function disconnectVisibilityObserver() {
    if (visibilityObserver) {
      try {
        visibilityObserver.disconnect();
      } catch {}
      visibilityObserver = null;
    }
  }

  function observeSectionVisibility(ctx) {
    disconnectVisibilityObserver();
    if (typeof MutationObserver !== "function") return;
    try {
      visibilityObserver = new MutationObserver(() => {
        if (!ctx.panel.isConnected) {
          disconnectVisibilityObserver();
          return;
        }
        syncSectionVisibility(ctx);
      });
      const opts = { attributes: true, attributeFilter: ["hidden", "style", "class"] };
      visibilityObserver.observe(ctx.heading, opts);
      visibilityObserver.observe(ctx.grid, opts);
      if (ctx.anchor && ctx.anchor !== ctx.heading && ctx.anchor !== ctx.grid) {
        visibilityObserver.observe(ctx.anchor, opts);
      }
    } catch {}
  }

  function mountPanel() {
    const slug = getArtistSlug();
    const mainEl = document.querySelector("main");

    if (!slug || !mainEl || mainEl.querySelector(".loading, .recovery")) {
      lastRouteSlug = slug;
      currentContext = null;
      clearSpotlight();
      disconnectVisibilityObserver();
      return;
    }

    if (slug !== lastRouteSlug) {
      lastRouteSlug = slug;
      activeMood = "all";
      clearSpotlight();
    }

    const section = findRelatedSection(mainEl);
    if (!section) return;

    const { heading, anchor, grid, cards } = section;
    const items = cards.map((card, i) => extractCardData(card, i));
    const key = `${slug}|${items.map((it) => it.slug).join(",")}`;

    // Skip rebuilding if already mounted cleanly for the same artist & card list
    const existingPanel = grid.previousElementSibling?.classList.contains(EMPTY_CLASS)
      ? grid.previousElementSibling.previousElementSibling
      : grid.previousElementSibling;

    if (
      existingPanel &&
      existingPanel.classList.contains(PANEL_CLASS) &&
      existingPanel.dataset.vibesKey === key
    ) {
      if (currentContext && currentContext.panel === existingPanel) {
        syncSectionVisibility(currentContext);
      }
      return;
    }

    // Remove any stale panel / empty state tied to this grid
    mainEl
      .querySelectorAll(`.${PANEL_CLASS}, .${EMPTY_CLASS}`)
      .forEach((el) => el.remove());

    // Precompute counts per mood
    const counts = new Map();
    for (const mood of MOODS) {
      if (mood.id === "all") {
        counts.set("all", items.length);
      } else {
        let c = 0;
        for (const item of items) {
          if (item.moods.has(mood.id)) c++;
        }
        counts.set(mood.id, c);
      }
    }

    // Build panel element
    const panel = document.createElement("div");
    panel.className = PANEL_CLASS;
    panel.dataset.vibesKey = key;
    panel.dataset.activeMood = activeMood;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Explore more vibes");

    const moodButtonsHtml = MOODS.map((mood) => {
      const c = counts.get(mood.id) || 0;
      const isEmpty = c === 0 && mood.id !== "all";
      const isActive = mood.id === activeMood;
      return `
        <button
          type="button"
          class="edm-vibes-pill${isActive ? " is-active" : ""}"
          data-mood="${esc(mood.id)}"
          data-empty="${isEmpty ? "true" : "false"}"
          tabindex="-1"
          aria-pressed="${isActive ? "true" : "false"}"
          style="--pill-accent:${mood.accent};--pill-accent-rgb:${mood.accentRgb}"
        >
          <span class="edm-vibes-pill-icon" aria-hidden="true">${mood.icon}</span>
          <span class="edm-vibes-pill-label">${esc(mood.label)}</span>
          <span class="edm-vibes-pill-count">${c}</span>
        </button>
      `;
    }).join("");

    const jumpLinksHtml = items
      .map(
        (item) => `
          <a
            href="${esc(item.href)}"
            class="edm-vibes-jump"
            data-slug="${esc(item.slug)}"
            tabindex="-1"
            title="Jump to ${esc(item.name)}${item.genreText ? ` · ${esc(item.genreText)}` : ""}"
          >
            <span class="edm-vibes-jump-dot" style="--dot:${item.dotColor}" aria-hidden="true"></span>
            <span class="edm-vibes-jump-name">${esc(item.name)}</span>
            <svg class="edm-vibes-jump-arrow" viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9 9 3M4.5 3H9v4.5"/></svg>
          </a>
        `,
      )
      .join("");

    panel.innerHTML = `
      <div class="edm-vibes-head">
        <div class="edm-vibes-eyebrow">
          <span class="edm-vibes-dot" aria-hidden="true"></span>
          <span>EXPLORE MORE VIBES</span>
        </div>
        <span class="edm-vibes-count" aria-live="polite">${items.length} ${items.length === 1 ? "artist" : "artists"}</span>
      </div>
      <div class="edm-vibes-pills" role="group" aria-label="Filter related artists by vibe">
        ${moodButtonsHtml}
      </div>
      <div class="edm-vibes-jumps-wrap">
        <span class="edm-vibes-jumps-label">Quick jump</span>
        <div class="edm-vibes-jumps" role="list" aria-label="Quick jump to related artists">
          ${jumpLinksHtml}
        </div>
      </div>
    `;

    // Build graceful empty-state element for moods with zero matching artists
    const emptyEl = document.createElement("div");
    emptyEl.className = EMPTY_CLASS;
    emptyEl.hidden = true;
    emptyEl.innerHTML = `
      <span class="edm-vibes-empty-text">No related artists match this vibe here.</span>
      <button type="button" class="edm-vibes-reset" tabindex="-1">Show all vibes</button>
    `;

    // Insert cleanly directly above the Related artists card grid
    grid.parentNode.insertBefore(panel, grid);
    grid.parentNode.insertBefore(emptyEl, grid);

    const cardBySlug = new Map(items.map((it) => [it.slug, it.card]));
    const ctx = { heading, anchor, grid, panel, emptyEl, items, cardBySlug };
    currentContext = ctx;

    // Bind mood filter pill interactions
    panel.addEventListener("click", (event) => {
      const btn = event.target?.closest?.(".edm-vibes-pill");
      if (!btn || !panel.contains(btn)) return;
      const nextMood = btn.dataset.mood || "all";
      applyMoodFilter(ctx, nextMood, true);
    });

    // Bind hover spotlight linking from quick-jump pills to grid cards
    panel.addEventListener("pointerover", (event) => {
      const jump = event.target?.closest?.(".edm-vibes-jump");
      if (!jump || !panel.contains(jump)) return;
      const target = cardBySlug.get(jump.dataset.slug || "");
      setSpotlight(target || null);
    });

    panel.addEventListener("pointerout", (event) => {
      const jump = event.target?.closest?.(".edm-vibes-jump");
      if (!jump) return;
      clearSpotlight();
    });

    panel.addEventListener("pointerleave", clearSpotlight);

    // Bind empty-state reset button
    emptyEl.querySelector(".edm-vibes-reset")?.addEventListener("click", () => {
      applyMoodFilter(ctx, "all", true);
    });

    applyMoodFilter(ctx, activeMood, false);
    syncSectionVisibility(ctx);
    observeSectionVisibility(ctx);
  }

  function scheduleMount() {
    if (syncRaf) return;
    syncRaf = requestAnimationFrame(() => {
      syncRaf = 0;
      try {
        mountPanel();
      } catch {}
    });
  }

  function init() {
    try {
      window.addEventListener("hashchange", () => {
        clearSpotlight();
        scheduleMount();
        window.setTimeout(scheduleMount, 140);
        window.setTimeout(scheduleMount, 360);
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        const observer = new MutationObserver(() => {
          scheduleMount();
        });
        observer.observe(mainEl, { childList: true });
      }

      scheduleMount();
      window.setTimeout(scheduleMount, 200);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  const BAR_CLASS = "edm-ctx-bar";
  const ACTIVE_CLASS = "is-visible";
  const MAX_WIDTH_DESKTOP_BREAKPOINT = 720;

  const GENRE_ACCENTS = [
    {
      pattern: /\b(melodic\s*dubstep|melodic\s*bass|future\s*bass|ambient|downtempo)\b/i,
      hex: "#72e8ff",
      rgb: "114, 232, 255",
    },
    {
      pattern: /\b(riddim|metalstep|heavy\s*dubstep|dubstep|rock\s*crossover|\btrap\b)\b/i,
      hex: "#ff6b7a",
      rgb: "255, 107, 122",
    },
    {
      pattern: /\b(house|big\s*room|progressive\s*house|disco|future\s*funk|electro-?\s*soul|dance-?\s*pop|electropop|electronic\s*pop)\b/i,
      hex: "#ffd166",
      rgb: "255, 209, 102",
    },
    {
      pattern: /\b(trance|progressive\s*trance|indie\s*electronic|folk\s*bass)\b/i,
      hex: "#b591ff",
      rgb: "181, 145, 255",
    },
  ];

  const DEFAULT_ACCENT = { hex: "#bcff72", rgb: "188, 255, 114" };

  const SECTION_DEFS = [
    { id: "music", label: "Music", selectors: ["#tracks"] },
    { id: "story", label: "Story", selectors: ["#reading", "#chapter-0"] },
    { id: "timeline", label: "Timeline", selectors: ["#timeline"] },
    { id: "explore", label: "Explore", selectors: ["#related", "#explore"] },
  ];

  const SVG_HEART =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12Z"/></svg>';
  const SVG_ARROW_UP =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
  const SVG_BACK =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
  const SVG_EQ =
    '<span class="edm-ctx-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

  let barEl = null;
  let monogramEl = null;
  let nameEl = null;
  let sectionLabelEl = null;
  let jumpsWrapEl = null;
  let heartBtnEl = null;
  let backLinkEl = null;

  let currentSlug = "";
  let currentHero = null;
  let currentHeroHeart = null;
  let currentSections = [];
  let activeSectionId = "overview";
  let isVisible = false;
  let rafId = 0;
  let heartObserver = null;
  let heroObserver = null;
  let mainObserver = null;
  let jumpBtnMap = new Map();
  let lastHeartPressed = null;

  function cleanText(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function getArtistSlug() {
    const match = (location.hash || "").match(/^#artist\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  function deriveMonogram(name) {
    const cleaned = cleanText(name)
      .normalize("NFKC")
      .replace(/[&+/\\()[\]{}:;,.!?'"’‘]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return "EU";
    const parts = cleaned.split(" ").filter(Boolean);
    const filtered =
      parts.length >= 3
        ? parts.filter((w) => !/^(the|and|of|a|an|x|vs|feat|ft)$/i.test(w))
        : parts;
    const words = filtered.length ? filtered : parts;
    if (words.length >= 2) {
      return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }
    return words[0].slice(0, 2).toUpperCase();
  }

  function detectAccent(heroEl) {
    if (!heroEl) return DEFAULT_ACCENT;
    const genreCandidates = Array.from(
      heroEl.querySelectorAll("b, small, .chips, .genres, p"),
    )
      .filter((el) => !el.classList.contains("hero-meta"))
      .map((el) => cleanText(el.textContent))
      .join(" ");
    for (const entry of GENRE_ACCENTS) {
      if (entry.pattern.test(genreCandidates)) {
        return { hex: entry.hex, rgb: entry.rgb };
      }
    }
    return DEFAULT_ACCENT;
  }

  function isElementDisplayed(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden) return false;
    if (el.style && el.style.display === "none") return false;
    const rect = el.getBoundingClientRect();
    return rect.height > 0 || el.offsetParent !== null;
  }

  function findSectionTarget(mainEl, def) {
    for (const selector of def.selectors) {
      const el = mainEl.querySelector(selector);
      if (el && !el.closest("header")) {
        // Prefer enclosing section heading row if chapter-0 is matched inside #reading
        if (selector === "#chapter-0") {
          const reading = el.closest("#reading");
          if (reading) return reading;
        }
        return el;
      }
    }
    // Fallback heading text scan for Timeline / Related if IDs differ
    const headings = mainEl.querySelectorAll("h2");
    for (const h2 of headings) {
      if (h2.closest("#reading") || h2.closest("header")) continue;
      const text = cleanText(h2.textContent);
      if (def.id === "timeline" && /\btimeline\b/i.test(text)) return h2;
      if (
        def.id === "explore" &&
        /\brelated\s*artists?\b|\bexplore\b/i.test(text)
      ) {
        return h2;
      }
      if (def.id === "music" && /\bmusic\b|\btracks?\b/i.test(text)) return h2;
      if (def.id === "story" && /\bdeep\s*dive\b|\bstory\b|\bbiography\b/i.test(text)) {
        return h2;
      }
    }
    return null;
  }

  function scrollToTop() {
    try {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    } catch {
      window.scrollTo(0, 0);
    }
  }

  function scrollToSection(targetEl) {
    if (!targetEl || !targetEl.isConnected) return;
    try {
      const barH = barEl ? barEl.getBoundingClientRect().height || 56 : 56;
      const extraGap = window.innerWidth >= MAX_WIDTH_DESKTOP_BREAKPOINT ? 24 : 14;
      const rect = targetEl.getBoundingClientRect();
      const targetY = Math.max(0, window.scrollY + rect.top - barH - extraGap);
      window.scrollTo({
        top: targetY,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    } catch {
      targetEl.scrollIntoView?.();
    }
  }

  function ensureBar() {
    if (barEl && barEl.isConnected) return barEl;

    const existing = document.querySelector(`.${BAR_CLASS}`);
    if (existing) existing.remove();

    const bar = document.createElement("div");
    bar.className = BAR_CLASS;
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Artist quick bar");
    bar.setAttribute("aria-hidden", "true");

    const inner = document.createElement("div");
    inner.className = "edm-ctx-inner";

    const identity = document.createElement("button");
    identity.type = "button";
    identity.className = "edm-ctx-identity";
    identity.setAttribute("tabindex", "-1");
    identity.setAttribute("title", "Scroll back to top");

    const avatar = document.createElement("span");
    avatar.className = "edm-ctx-avatar";
    avatar.setAttribute("aria-hidden", "true");

    const monogram = document.createElement("span");
    monogram.className = "edm-ctx-monogram";
    monogram.textContent = "EU";
    avatar.appendChild(monogram);
    avatar.insertAdjacentHTML("beforeend", SVG_EQ);

    const meta = document.createElement("span");
    meta.className = "edm-ctx-meta";

    const name = document.createElement("span");
    name.className = "edm-ctx-name";
    name.textContent = "";

    const sub = document.createElement("span");
    sub.className = "edm-ctx-sub";
    sub.textContent = "Overview";

    meta.appendChild(name);
    meta.appendChild(sub);
    identity.appendChild(avatar);
    identity.appendChild(meta);

    const jumpsWrap = document.createElement("div");
    jumpsWrap.className = "edm-ctx-jumps";
    jumpsWrap.setAttribute("role", "group");
    jumpsWrap.setAttribute("aria-label", "Profile sections");

    const actions = document.createElement("div");
    actions.className = "edm-ctx-actions";

    const heartBtn = document.createElement("button");
    heartBtn.type = "button";
    heartBtn.className = "edm-ctx-btn edm-ctx-heart";
    heartBtn.dataset.ctxHeart = "true";
    heartBtn.setAttribute("tabindex", "-1");
    heartBtn.setAttribute("aria-label", "Favorite artist");
    heartBtn.setAttribute("aria-pressed", "false");
    heartBtn.innerHTML = SVG_HEART;

    const topBtn = document.createElement("button");
    topBtn.type = "button";
    topBtn.className = "edm-ctx-btn edm-ctx-top";
    topBtn.setAttribute("tabindex", "-1");
    topBtn.setAttribute("aria-label", "Back to top");
    topBtn.setAttribute("title", "Back to top");
    topBtn.innerHTML = SVG_ARROW_UP;

    const backLink = document.createElement("a");
    backLink.className = "edm-ctx-btn edm-ctx-back";
    backLink.href = "#discover";
    backLink.setAttribute("tabindex", "-1");
    backLink.setAttribute("aria-label", "Back to Discover");
    backLink.setAttribute("title", "Back to Discover");
    backLink.innerHTML = SVG_BACK;

    actions.appendChild(heartBtn);
    actions.appendChild(topBtn);
    actions.appendChild(backLink);

    inner.appendChild(identity);
    inner.appendChild(jumpsWrap);
    inner.appendChild(actions);
    bar.appendChild(inner);

    identity.addEventListener("click", scrollToTop);
    topBtn.addEventListener("click", scrollToTop);

    heartBtn.addEventListener("click", () => {
      if (currentHeroHeart && currentHeroHeart.isConnected) {
        currentHeroHeart.click();
        heartBtn.classList.remove("is-popping");
        void heartBtn.offsetWidth;
        heartBtn.classList.add("is-popping");
        window.setTimeout(syncHeartState, 40);
      }
    });

    document.body.appendChild(bar);

    barEl = bar;
    monogramEl = monogram;
    nameEl = name;
    sectionLabelEl = sub;
    jumpsWrapEl = jumpsWrap;
    heartBtnEl = heartBtn;
    backLinkEl = backLink;
    return bar;
  }

  function disconnectHeartObserver() {
    if (heartObserver) {
      try {
        heartObserver.disconnect();
      } catch {}
      heartObserver = null;
    }
  }

  function disconnectHeroObserver() {
    if (heroObserver) {
      try {
        heroObserver.disconnect();
      } catch {}
      heroObserver = null;
    }
  }

  function syncHeartState() {
    if (!heartBtnEl) return;
    if (!currentHeroHeart || !currentHeroHeart.isConnected) {
      heartBtnEl.hidden = true;
      return;
    }
    heartBtnEl.hidden = false;
    const pressed = currentHeroHeart.getAttribute("aria-pressed") === "true";
    const label =
      currentHeroHeart.getAttribute("title") ||
      currentHeroHeart.getAttribute("aria-label") ||
      (pressed ? "Remove from Favorites" : "Save to Favorites");

    heartBtnEl.setAttribute("aria-pressed", pressed ? "true" : "false");
    heartBtnEl.setAttribute("aria-label", label);
    heartBtnEl.setAttribute("title", label);
    heartBtnEl.classList.toggle("is-saved", pressed);

    if (lastHeartPressed !== null && lastHeartPressed !== pressed) {
      heartBtnEl.classList.remove("is-popping");
      void heartBtnEl.offsetWidth;
      heartBtnEl.classList.add("is-popping");
    }
    lastHeartPressed = pressed;
  }

  function observeHeart(heartEl) {
    disconnectHeartObserver();
    if (!heartEl || typeof MutationObserver !== "function") return;
    try {
      heartObserver = new MutationObserver(() => {
        syncHeartState();
      });
      heartObserver.observe(heartEl, {
        attributes: true,
        attributeFilter: ["aria-pressed", "title", "aria-label"],
      });
    } catch {}
  }

  function setBarVisibility(show) {
    if (!barEl) return;
    const next = Boolean(show && currentSlug && currentHero && currentHero.isConnected);
    if (next === isVisible) return;
    isVisible = next;
    barEl.classList.toggle(ACTIVE_CLASS, next);
    barEl.setAttribute("aria-hidden", next ? "false" : "true");
  }

  function rebuildJumpPills(mainEl) {
    if (!jumpsWrapEl || !mainEl) return;
    const found = [];
    for (const def of SECTION_DEFS) {
      const target = findSectionTarget(mainEl, def);
      if (target) {
        found.push({ id: def.id, label: def.label, target });
      }
    }
    currentSections = found;

    // Only rebuild DOM if section ids changed
    const nextKey = found.map((s) => s.id).join("|");
    if (jumpsWrapEl.dataset.sectionKey === nextKey) {
      syncJumpPillVisibility();
      return;
    }

    jumpsWrapEl.dataset.sectionKey = nextKey;
    jumpsWrapEl.innerHTML = "";
    jumpBtnMap = new Map();

    for (const section of found) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edm-ctx-pill";
      btn.dataset.section = section.id;
      btn.setAttribute("tabindex", "-1");
      btn.textContent = section.label;
      btn.addEventListener("click", () => {
        scrollToSection(section.target);
        setActiveSection(section.id, section.label);
      });
      jumpsWrapEl.appendChild(btn);
      jumpBtnMap.set(section.id, btn);
    }

    syncJumpPillVisibility();
  }

  function syncJumpPillVisibility() {
    for (const section of currentSections) {
      const btn = jumpBtnMap.get(section.id);
      if (!btn) continue;
      btn.hidden = !isElementDisplayed(section.target);
    }
  }

  function setActiveSection(id, label) {
    if (activeSectionId !== id) {
      activeSectionId = id;
      if (sectionLabelEl) {
        sectionLabelEl.textContent = label || "Overview";
        sectionLabelEl.classList.remove("is-updating");
        void sectionLabelEl.offsetWidth;
        sectionLabelEl.classList.add("is-updating");
      }
    }
    for (const [secId, btn] of jumpBtnMap.entries()) {
      const isActive = secId === id;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    }
  }

  function updateScrollState() {
    if (!currentSlug || !currentHero || !currentHero.isConnected) {
      setBarVisibility(false);
      return;
    }

    const heroRect = currentHero.getBoundingClientRect();
    const shouldShow = heroRect.bottom <= 24 && window.scrollY > 80;
    setBarVisibility(shouldShow);

    if (!shouldShow) return;

    syncJumpPillVisibility();

    const barH = barEl ? barEl.getBoundingClientRect().height || 56 : 56;
    const anchorY = Math.max(barH + 48, window.innerHeight * 0.28);

    let chosenId = "overview";
    let chosenLabel = "Overview";

    for (const section of currentSections) {
      if (!isElementDisplayed(section.target)) continue;
      const rect = section.target.getBoundingClientRect();
      if (rect.top <= anchorY) {
        chosenId = section.id;
        chosenLabel = section.label;
      }
    }

    setActiveSection(chosenId, chosenLabel);
  }

  function scheduleUpdate() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      try {
        updateScrollState();
      } catch {}
    });
  }

  function observeHero(heroEl) {
    disconnectHeroObserver();
    if (!heroEl || typeof IntersectionObserver !== "function") return;
    try {
      heroObserver = new IntersectionObserver(
        () => {
          scheduleUpdate();
        },
        { threshold: [0, 0.1] },
      );
      heroObserver.observe(heroEl);
    } catch {}
  }

  function syncProfile() {
    const slug = getArtistSlug();
    const mainEl = document.querySelector("main");

    if (!slug || !mainEl || mainEl.querySelector(".loading, .recovery")) {
      currentSlug = "";
      currentHero = null;
      currentHeroHeart = null;
      currentSections = [];
      lastHeartPressed = null;
      activeSectionId = "overview";
      disconnectHeartObserver();
      disconnectHeroObserver();
      setBarVisibility(false);
      return;
    }

    const heroEl = mainEl.querySelector(".hero");
    const h1El = heroEl ? heroEl.querySelector("h1") : mainEl.querySelector("h1");
    if (!heroEl || !h1El) {
      setBarVisibility(false);
      return;
    }

    const artistName = cleanText(h1El.textContent) || slug.replace(/-/g, " ");
    const bar = ensureBar();
    const isNewArtist = slug !== currentSlug || heroEl !== currentHero;

    currentSlug = slug;
    currentHero = heroEl;

    if (isNewArtist) {
      activeSectionId = "overview";
      lastHeartPressed = null;

      const accent = detectAccent(heroEl);
      bar.style.setProperty("--ctx-accent", accent.hex);
      bar.style.setProperty("--ctx-accent-rgb", accent.rgb);

      if (monogramEl) monogramEl.textContent = deriveMonogram(artistName);
      if (nameEl) nameEl.textContent = artistName;
      if (sectionLabelEl) sectionLabelEl.textContent = "Overview";
      if (backLinkEl) backLinkEl.setAttribute("href", "#discover");

      observeHero(heroEl);
    }

    const heroHeart = heroEl.querySelector(".heart");
    if (heroHeart !== currentHeroHeart) {
      currentHeroHeart = heroHeart;
      syncHeartState();
      observeHeart(heroHeart);
    } else {
      syncHeartState();
    }

    rebuildJumpPills(mainEl);
    updateScrollState();
  }

  function init() {
    try {
      ensureBar();

      window.addEventListener("scroll", scheduleUpdate, { passive: true });
      window.addEventListener("resize", scheduleUpdate, { passive: true });

      window.addEventListener("hashchange", () => {
        try {
          syncProfile();
          window.setTimeout(syncProfile, 120);
          window.setTimeout(syncProfile, 350);
        } catch {}
      });

      const mainEl = document.querySelector("main");
      if (mainEl && typeof MutationObserver === "function") {
        mainObserver = new MutationObserver(() => {
          try {
            syncProfile();
          } catch {}
        });
        mainObserver.observe(mainEl, { childList: true });
      }

      syncProfile();
      window.setTimeout(syncProfile, 220);
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();

(() => {
  // ==========================================================================
  // Artist Profile Audio Preview Bar & Track Waveform Visualizer Module
  // ==========================================================================

  const PREVIEW_ATTR = "data-edm-preview-active";
  const PREVIEW_CLASS = "edm-track-preview-wrap";
  const BANNER_CLASS = "edm-preview-float-banner";

  const SVG_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 4.5v15l14-7.5z"/></svg>';
  const SVG_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
  const SVG_SPEAKER = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  let activeTrackId = null;
  let isPlaying = false;
  let progressTimer = null;
  let secondsElapsed = 0;
  let floatBannerEl = null;

  function cleanText(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function ensureFloatBanner() {
    if (floatBannerEl && floatBannerEl.isConnected) return floatBannerEl;
    const existing = document.querySelector(`.${BANNER_CLASS}`);
    if (existing) existing.remove();

    const banner = document.createElement("div");
    banner.className = BANNER_CLASS;
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.hidden = true;
    document.body.appendChild(banner);
    floatBannerEl = banner;
    return banner;
  }

  function updateFloatBanner(trackTitle, artistName) {
    const banner = ensureFloatBanner();
    if (!isPlaying || !trackTitle) {
      banner.hidden = true;
      banner.innerHTML = "";
      return;
    }
    banner.hidden = false;
    banner.innerHTML = `
      <span class="edm-banner-icon" aria-hidden="true">${SVG_SPEAKER}</span>
      <span class="edm-banner-text">Playing Preview: <b>${cleanText(trackTitle)}</b> ${artistName ? `by ${cleanText(artistName)}` : ""}</span>
      <span class="edm-banner-time" aria-hidden="true">${Math.floor(secondsElapsed / 60)}:${String(secondsElapsed % 60).padStart(2, "0")} / 0:30</span>
    `;
  }

  function stopPreview() {
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    isPlaying = false;
    activeTrackId = null;
    secondsElapsed = 0;

    document.querySelectorAll(`.${PREVIEW_CLASS}`).forEach((wrap) => {
      wrap.classList.remove("is-playing");
      const btn = wrap.querySelector("button");
      if (btn) {
        btn.setAttribute("aria-pressed", "false");
        btn.setAttribute("aria-label", "Play 30s track audio preview");
        btn.title = "Play 30s track audio preview";
        btn.innerHTML = SVG_PLAY + '<span>Preview 30s</span>';
      }
      const fill = wrap.querySelector(".edm-preview-progress-fill");
      if (fill) fill.style.width = "0%";
      const bars = wrap.querySelectorAll(".edm-waveform-bar");
      bars.forEach(b => b.classList.remove("is-animating"));
    });

    updateFloatBanner("", "");
  }

  function startPreview(trackId, wrapEl, trackTitle, artistName) {
    stopPreview();
    activeTrackId = trackId;
    isPlaying = true;
    secondsElapsed = 0;

    wrapEl.classList.add("is-playing");
    const btn = wrapEl.querySelector("button");
    if (btn) {
      btn.setAttribute("aria-pressed", "true");
      btn.setAttribute("aria-label", "Pause track audio preview");
      btn.title = "Pause track audio preview";
      btn.innerHTML = SVG_PAUSE + '<span>Pause 30s</span>';
    }

    const fill = wrapEl.querySelector(".edm-preview-progress-fill");
    const bars = wrapEl.querySelectorAll(".edm-waveform-bar");
    bars.forEach(b => b.classList.add("is-animating"));

    updateFloatBanner(trackTitle, artistName);

    progressTimer = setInterval(() => {
      secondsElapsed++;
      const pct = Math.min(100, (secondsElapsed / 30) * 100);
      if (fill) fill.style.width = pct + "%";

      const bannerTime = floatBannerEl ? floatBannerEl.querySelector(".edm-banner-time") : null;
      if (bannerTime) {
        bannerTime.textContent = `${Math.floor(secondsElapsed / 60)}:${String(secondsElapsed % 60).padStart(2, "0")} / 0:30`;
      }

      if (secondsElapsed >= 30) {
        stopPreview();
      }
    }, 1000);
  }

  function enhanceTrackCards() {
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    // Only operate on artist profile music sections (#tracks or track cards)
    const trackCards = mainEl.querySelectorAll(".edm-start-card, article:has(#tracks), li, .track-item");
    // Alternatively, scan for any track containers or create previews inside music sections
    const musicSection = mainEl.querySelector("#tracks") || mainEl.querySelector(".music-section");
    const candidateNodes = musicSection ? musicSection.querySelectorAll("p, div, li, a") : mainEl.querySelectorAll(".hero + div p, section p");

    candidateNodes.forEach((node) => {
      if (node.querySelector(`.${PREVIEW_CLASS}`) || node.dataset.edmPreviewEnhanced) return;
      const text = cleanText(node.textContent);
      // Look for track indications or platform pill rows
      const hasStreamingButtons = node.querySelector('a[href*="spotify"], a[href*="youtube"], a[href*="soundcloud"], a[href*="apple"]');
      const isTrackRow = hasStreamingButtons || /\b(stream|listen|start here|remix|mix|feat)\b/i.test(text);

      if (!isTrackRow && !node.classList.contains("edm-start-card")) return;
      node.dataset.edmPreviewEnhanced = "true";

      const trackId = "preview-" + Math.random().toString(36).slice(2, 9);
      const artistH1 = mainEl.querySelector("h1");
      const artistName = artistH1 ? cleanText(artistH1.textContent) : "";
      const trackTitle = text.slice(0, 38) || "Featured Track";

      const wrap = document.createElement("div");
      wrap.className = PREVIEW_CLASS;
      wrap.innerHTML = `
        <div class="edm-preview-top-row">
          <button type="button" class="edm-preview-btn" tabindex="-1" aria-pressed="false" aria-label="Play 30s track audio preview" title="Play 30s track audio preview">
            ${SVG_PLAY}<span>Preview 30s</span>
          </button>
          <div class="edm-waveform" aria-hidden="true" title="Simulated audio waveform">
            <i class="edm-waveform-bar" style="animation-delay:0.05s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.18s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.12s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.32s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.22s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.08s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.25s"></i>
            <i class="edm-waveform-bar" style="animation-delay:0.15s"></i>
          </div>
        </div>
        <div class="edm-preview-progress-track" aria-hidden="true">
          <div class="edm-preview-progress-fill"></div>
        </div>
      `;

      const btn = wrap.querySelector("button");
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isPlaying && activeTrackId === trackId) {
          stopPreview();
        } else {
          startPreview(trackId, wrap, trackTitle, artistName);
        }
      });

      node.appendChild(wrap);
    });
  }

  function init() {
    try {
      ensureFloatBanner();
      
      const observer = new MutationObserver(() => {
        try {
          enhanceTrackCards();
        } catch {}
      });

      const mainEl = document.querySelector("main");
      if (mainEl) {
        observer.observe(mainEl, { childList: true, subtree: true });
      }

      enhanceTrackCards();
      window.addEventListener("hashchange", () => {
        stopPreview();
        window.setTimeout(enhanceTrackCards, 200);
      });
    } catch {}
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();
