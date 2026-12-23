import { checkIdentity, checkStartup } from "./test/preview-identity.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright";
import { readerArtist } from "./pipeline.js";
import { selectExports } from "./research-inbox.js";
import catalog from "./content/catalog.json" with { type: "json" };

const base = "http://127.0.0.1:3000/";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const research = git(
  "rev-parse",
  "refs/remotes/origin/research/artist-archive^{commit}",
);
const read = (path) => JSON.parse(git("show", research + ":" + path));
const index = read("research/progress/index.json");
const pending = selectExports(index, catalog, read);
assert.equal(
  pending.artists.length,
  0,
  "Import outstanding archive revisions first",
);
const ready = index.artists.filter((a) => a.status === "APP_READY");
assert.equal(
  ready.length,
  catalog.artists.length,
  "Check for withdrawn profiles",
);
assert.ok(ready.length, "No verified profiles to test");

const files = readdirSync("dist", {
  recursive: true,
  withFileTypes: true,
}).filter((f) => f.isFile());
for (const file of files) {
  const path = file.parentPath + "/" + file.name;
  const response = await fetch(new URL(path.slice("dist/".length), base), {
    redirect: "error",
  });
  assert.equal(response.status, 200, path);
  assert.ok(
    readFileSync(path).equals(Buffer.from(await response.arrayBuffer())),
    "Stale preview file " + path,
  );
}
const data = JSON.parse(readFileSync("dist/artists.json", "utf8"));
assert.deepEqual(data, {
  ...catalog,
  artists: catalog.artists.map((a) => readerArtist(a)),
  demo: false,
});
// Some v1 exports carry a dated profile review only in the archive draft.
const profileReviews = [];
for (const a of catalog.artists) {
  assert.ok(a.sources.length, a.artist_id + " missing sources");
  if (!a.verification_records?.length) {
    const draftPath = "research/drafts/" + a.artist_id + ".json";
    const draft = read(draftPath);
    // Some final drafts are exact exports plus a date and editorial notes.
    if (!Object.hasOwn(draft, "checked_at")) {
      const { checked, editorial_notes, ...record } = draft;
      assert.deepEqual(record, a);
      assert.ok(editorial_notes?.trim());
      draft.checked_at = checked;
      draft.notes = editorial_notes;
    }
    const evidence = JSON.parse(
      readFileSync("content/editorial/" + a.artist_id + ".rights.json", "utf8"),
    );
    assert.match(draft.checked_at, /^\d{4}-\d{2}-\d{2}$/);
    // Some drafts carry publication dates omitted by the v1 export.
    // Compare the full dated evidence and the exact exported projection.
    if (evidence.draft_sources) {
      assert.deepEqual(evidence.draft_sources, draft.sources);
      assert.deepEqual(
        draft.sources.map(({ published, ...source }) => source),
        a.sources,
      );
    } else assert.deepEqual(draft.sources, a.sources);
    const expected = {
      artist_id: a.artist_id,
      revision: a.revision,
      status: "APP_READY",
      checked_at: draft.checked_at,
    };
    for (const [field, value] of Object.entries(expected))
      assert.equal(draft[field], value, a.artist_id + " draft " + field);
    if (Object.hasOwn(draft, "export_eligible")) {
      assert.equal(draft.export_eligible, true);
      expected.export_eligible = true;
    } else {
      // Require a dated completion record and its exact published export
      // when the draft itself has no eligibility flag.
      const entry = ready.find((item) => item.artist_id === a.artist_id);
      const path = "research/exports/" + a.artist_id + ".json";
      assert.equal(entry.export, path);
      const report = read(
        "research/progress/" +
          draft.checked_at +
          "-" +
          a.artist_id +
          "-final.json",
      );
      assert.equal(report.date, draft.checked_at);
      if (report.completed) {
        const draftCommit = report.completed[draftPath];
        assert.match(draftCommit, /^[a-f0-9]{40}$/);
        assert.deepEqual(
          JSON.parse(git("show", draftCommit + ":" + draftPath)),
          read(draftPath),
        );
      }
      const commit =
        report.completed?.[path] ??
        report.writes?.find((write) => write.path === path)?.commit;
      assert.match(commit, /^[a-f0-9]{40}$/);
      assert.deepEqual(
        JSON.parse(git("show", commit + ":" + path)),
        read(path),
      );
      expected.export_commit = commit;
      assert.deepEqual(evidence.verification_notes, [draft.notes]);
    }
    assert.deepEqual(evidence.profile_review, expected);
    profileReviews.push(a.artist_id);
  }
  assert.ok(
    existsSync("content/editorial/" + a.artist_id + ".json"),
    a.artist_id + " missing reader edition",
  );
}

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    [
      "/usr/bin/chromium",
      chromium.executablePath(),
      "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
    ].find((p) => p && existsSync(p)),
});
const reviewFile = "content/brand/review.json";
const roles = existsSync(reviewFile)
  ? Object.keys(JSON.parse(readFileSync(reviewFile, "utf8")).assets)
  : [];
const identity = [];
const widths = [320, 1280];
const artwork = { canvas: 0, decorative: 0, credited: 0 };
const displayedFiles = new Set();
async function checkArtwork(region) {
  const visual = region.locator(
    ".media img, .backdrop, canvas[data-painted]:not(:has(+ .media, + .backdrop))",
  );
  await visual.waitFor({ state: "visible" });
  const result = await visual.evaluate(async (el) => {
    if (el instanceof HTMLImageElement) {
      await el.decode();
      return {
        type: el.matches(".backdrop") ? "decorative" : "credited",
        path: new URL(el.currentSrc).pathname,
        alt: el.alt,
        credit: el
          .closest("figure")
          ?.querySelector("figcaption")
          ?.textContent.trim(),
      };
    }
    // A paint flag alone cannot detect a blank or cleared canvas.
    const sample = document.createElement("canvas");
    sample.width = 64;
    sample.height = 32;
    const ctx = sample.getContext("2d");
    ctx.drawImage(el, 0, 0, 64, 32);
    return {
      type: "canvas",
      hidden: el.getAttribute("aria-hidden"),
      painted: ctx
        .getImageData(0, 0, 64, 32)
        .data.some((value, i) => i % 4 === 3 && value > 0),
    };
  });
  if (result.type === "canvas") {
    assert.equal(result.hidden, "true");
    assert.ok(result.painted, "Empty artwork in " + region);
  } else {
    displayedFiles.add(result.path);
    if (result.type === "decorative") assert.equal(result.alt, "");
    else
      assert.ok(
        result.alt.trim() && result.credit,
        "Missing image attribution or alt text in " + region,
      );
  }
  artwork[result.type]++;
}
try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    page.setDefaultTimeout(5000);
    const imageFailures = [];
    page.on("requestfailed", (request) => {
      if (
        request.resourceType() === "image" &&
        request.failure()?.errorText !== "net::ERR_ABORTED"
      )
        imageFailures.push(request.url());
    });
    page.on("response", (response) => {
      if (
        response.request().resourceType() === "image" &&
        response.status() >= 400
      )
        imageFailures.push(response.url());
    });
    const splash = await checkStartup(page, base, roles);
    assert.equal(await page.locator("article").count(), ready.length);
    const { header, decodedIcons } = await checkIdentity(page, roles);
    identity.push({
      width,
      splash,
      header,
      decodedIcons: decodedIcons.join(", "),
    });
    await checkArtwork(page.locator(".hero"));
    assert.equal(await page.locator("aside").isVisible(), false);
    for (const a of catalog.artists) {
      await page.fill("input", a.name);
      const card = page.locator(`article a[href="#artist/${a.artist_id}"]`);
      await card.focus();
      await checkArtwork(card);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      assert.ok(
        await card.evaluate((el) => {
          const style = getComputedStyle(el);
          return (
            el.matches(":focus-visible") &&
            style.outlineStyle !== "none" &&
            parseFloat(style.outlineWidth) >= 2 &&
            parseFloat(style.outlineOffset) <= -parseFloat(style.outlineWidth)
          );
        }),
        a.name + " needs an unclipped keyboard focus ring",
      );
      await page.keyboard.press("Enter");
      await page
        .getByRole("heading", { level: 1, name: a.name, exact: true })
        .waitFor();
      await checkArtwork(page.locator(".hero"));
      const edition = data.artists.find(
        (item) => item.artist_id === a.artist_id,
      );
      assert.deepEqual(
        await page.locator('h3[id^="chapter-"]').allTextContents(),
        edition.deep_dive.map((c) => c.heading),
      );
      const tracks = page.locator("#tracks ~ h3");
      assert.equal(await tracks.count(), a.tracks.length);
      if (a.tracks.length) {
        await page.locator(".listening-list summary").click();
        assert.equal(
          await page.inputValue(".listening-list textarea"),
          a.tracks.map((track) => a.name + " — " + track.title).join("\n"),
          a.name + " track list",
        );
      }
      const titles = await tracks.allTextContents();
      a.tracks.forEach((track, i) =>
        assert.ok(titles[i].startsWith(track.title), track.title),
      );
      const notices = a.required_notices ?? [];
      for (const n of notices)
        await page
          .locator("#credits ~ p")
          .filter({ hasText: n.text })
          .first()
          .waitFor();
      assert.deepEqual(
        await page
          .locator("#reading a.external")
          .evaluateAll((links) => links.map((l) => l.getAttribute("href"))),
        [...a.tracks, ...notices].map((t) => t.url).filter(Boolean),
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        a.artist_id + " overflow",
      );
      await page.goBack();
      await card.waitFor();
      assert.equal(await page.inputValue("input"), a.name);
    }
    assert.deepEqual(imageFailures, [], "Failed preview images at " + width);
    await page.close();
  }
} finally {
  await browser.close();
}
const total = (field) =>
  catalog.artists.reduce((n, a) => n + (a[field]?.length ?? 0), 0);
console.log({
  research,
  profiles: ready.length,
  widths,
  identity,
  artwork,
  displayedFiles: [...displayedFiles].sort(),
  files: files.length,
  tracks: total("tracks"),
  sources: total("sources"),
  profileReviews,
  verificationRecords: total("verification_records"),
  notices: total("required_notices"),
  remainingToTen: Math.max(0, 10 - ready.length),
});
