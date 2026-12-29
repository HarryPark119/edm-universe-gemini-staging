import { checkIdentity, checkStartup } from "./preview-identity.js";
import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import httpServer from "http-server";
import { once } from "node:events";
import { readerArtist } from "../pipeline.js";
import catalog from "../content/catalog.json" with { type: "json" };
test("desktop and mobile discovery", async (t) => {
  for (const mode of ["build", "demo"])
    execFileSync(process.execPath, ["pipeline.js", mode]);
  const server = httpServer.createServer({ root: "work/demo", cache: -1 });
  server.listen(0, "127.0.0.1");
  await once(server.server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      [
        "/usr/bin/chromium",
        chromium.executablePath(),
        "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
      ].find((p) => p && existsSync(p)),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await t.test("verified directory and Seven Lions reading flow", async (t) => {
    const archive = httpServer.createServer({ root: "dist", cache: -1 });
    archive.listen(0, "127.0.0.1");
    await once(archive.server, "listening");
    t.after(() => archive.close());
    const reader = await browser.newPage();
    reader.setDefaultTimeout(5000);
    const url = "http://127.0.0.1:" + archive.server.address().port;
    const data = JSON.parse(readFileSync("dist/artists.json"));
    const artist = data.artists.find((a) => a.artist_id === "seven-lions");
    assert.ok(artist);
    assert.ok(!data.demo);
    for (const a of data.artists) {
      for (const field of [
        "sources",
        "verification_records",
        "licensing",
        "citations",
      ])
        assert.ok(!(field in a));
    }
    for (const width of [320, 1280]) {
      await t.test("input composition preserves search and focus at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 740 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        const session = await p.context().newCDPSession(p);
        await p.goto(url);
        const search = p.locator("input");
        await search.fill("Seven Lions");
        await search.selectText();
        await session.send("Input.imeSetComposition", {
          text: "티", selectionStart: 1, selectionEnd: 1,
        });
        assert.equal(await search.inputValue(), "티");
        assert.equal(await p.evaluate(() => history.state.edmPath.query), "Seven Lions");
        assert.equal(await p.locator("article h3").first().innerText(), "Seven Lions");
        await search.dispatchEvent("keydown", { key: "Enter", bubbles: true });
        assert.ok(await search.evaluate(el => el === document.activeElement));
        await session.send("Input.insertText", { text: "Tiësto" });
        await p.waitForSelector('article a[href="#artist/tiesto"]');
        assert.equal(await p.evaluate(() => history.state.edmPath.query), "Tiësto");
        await search.dispatchEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true });
        assert.ok(await search.evaluate(el => el === document.activeElement));
        await search.press("Enter");
        await p.waitForSelector('article a[href="#artist/tiesto"]:focus');
        await p.reload();
        await p.waitForSelector('article a[href="#artist/tiesto"]');
        assert.equal(await search.inputValue(), "Tiësto");
      });
    }
    await t.test("search announces settled results and recovery in each directory", async (t) => {
      const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
      t.after(() => p.close());
      p.setDefaultTimeout(5000);
      await p.goto(url);
      await p.click('button[data-id="jason-ross"]');
      const status = p.locator('#result-status[role="status"][aria-atomic="true"]');
      await status.waitFor({ state: "attached" });
      await p.locator("input").evaluate(input => {
        window.messages = [];
        const region = document.querySelector("#result-status");
        new MutationObserver(() => window.messages.push(region.textContent))
          .observe(region, { childList: true });
        for (const value of ["Seven", "Seven Lions", "Jason Ross"]) {
          input.value = value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      await p.waitForFunction(() => window.messages.length);
      assert.deepEqual(await p.evaluate(() => window.messages), [
        "Discover. 1 artist. First result is Jason Ross.",
      ]);
      await p.fill("input", "Seven Lions");
      await p.waitForSelector('#result-status:text("First result is Seven Lions")', { state: "attached" });
      assert.ok(await p.locator("input").evaluate(el => el === document.activeElement));
      await p.click('nav a[href="#favorites"]');
      await p.waitForSelector('h1:text("Favorites")');
      await p.fill("input", "Ocean");
      await p.selectOption("select", "Folk bass");
      await p.waitForSelector('#result-status:text("Show 1 match across all genres")', { state: "attached" });
      assert.match(await status.textContent(), /^Favorites. 0 artists/);
      await p.click("#all-genres");
      await p.waitForSelector('#result-status:text("First result is Jason Ross")', { state: "attached" });
      await p.fill("input", "Jason");
      await p.locator("article a").press("Enter");
      await p.waitForSelector("#chapter-0");
      assert.equal(await status.count(), 0);
    });
    await t.test("artwork prioritizes visible cards and cancels stale work", async (t) => {
      const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
      t.after(() => p.close());
      p.setDefaultTimeout(5000);
      await p.route(url + "/", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: readFileSync("src/index.html", "utf8"),
        }),
      );
      await p.addInitScript(() => {
        window.IntersectionObserver = class {
          constructor(callback) { window.deliverArt = callback; }
          observe() {}
          unobserve() {}
          disconnect() {}
        };
      });
      await p.goto(url);
      await p.waitForSelector("article canvas");
      const counts = await p.evaluate(async () => {
        await document.fonts.ready;
        const cards = [...document.querySelectorAll("article canvas")].slice(0, 6);
        const target = cards[4];
        target.scrollIntoView({ block: "center" });
        window.deliverArt(cards.map(target => ({ target, isIntersecting: true })));
        await new Promise(requestAnimationFrame);
        const painted = cards.filter(c => c.dataset.painted);
        const input = document.querySelector("input");
        input.value = "no-such-artist-123456";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise(requestAnimationFrame);
        return [painted.includes(target), painted.length,
          cards.filter(c => c.dataset.painted).length];
      });
      assert.deepEqual(counts, [true, 2, 2]);
    });
    await t.test("quick scroll reversals skip distant artwork until it returns", async (t) => {
      const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
      t.after(() => p.close());
      p.setDefaultTimeout(5000);
      await p.route(url + "/", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: readFileSync("src/index.html", "utf8"),
        }),
      );
      await p.addInitScript(() => {
        window.watched = new Set();
        window.IntersectionObserver = class {
          constructor(callback) { window.deliverArt = callback; }
          observe(canvas) { window.watched.add(canvas); }
          unobserve(canvas) { window.watched.delete(canvas); }
          disconnect() { window.watched.clear(); }
        };
      });
      await p.goto(url);
      await p.waitForSelector("article canvas");
      const result = await p.evaluate(async () => {
        await document.fonts.ready;
        const cards = [...document.querySelectorAll("article canvas")];
        const first = cards[0];
        const last = cards.at(-1);
        const enter = target => {
          if (!window.watched.has(target)) throw Error("Card no longer observed");
          window.deliverArt([{ target, isIntersecting: true }]);
        };
        last.scrollIntoView({ block: "center" });
        enter(last);
        first.scrollIntoView({ block: "center" });
        enter(first);
        await new Promise(requestAnimationFrame);
        const skipped = !last.dataset.painted && !!first.dataset.painted;
        last.scrollIntoView({ block: "center" });
        enter(last);
        await new Promise(requestAnimationFrame);
        return [skipped, !!last.dataset.painted, window.watched.has(last)];
      });
      assert.deepEqual(result, [true, true, false]);
    });
    await t.test("canvas loss leaves profiles usable and restored cards repaint", async (t) => {
      const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
      t.after(() => p.close());
      p.setDefaultTimeout(5000);
      const errors = [];
      p.on("pageerror", error => errors.push(error.message));
      await p.route(url + "/", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: readFileSync("src/index.html", "utf8"),
        }),
      );
      await p.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (...args) {
          return this.closest(".hero") ? null : original.apply(this, args);
        };
      });
      await p.goto(url);
      await p.fill("input", "Seven Lions");
      const card = p.locator('article a[href="#artist/seven-lions"]');
      await card.focus();
      const art = card.locator("canvas[data-painted]");
      await art.waitFor();
      const before = await art.evaluate(canvas => canvas.toDataURL());
      await art.evaluate(canvas => {
        // Reset both pixels and transforms like a newly restored context.
        canvas.width = canvas.width;
        canvas.dispatchEvent(new Event("contextlost"));
      });
      assert.equal(await art.count(), 0);
      await card.locator("canvas").evaluate(canvas =>
        canvas.dispatchEvent(new Event("contextrestored")),
      );
      await art.waitFor();
      assert.equal(await art.evaluate(canvas => canvas.toDataURL()), before);
      assert.ok(await card.evaluate(link => link === document.activeElement));
      await card.press("Enter");
      await p.waitForSelector("#chapter-0");
      assert.equal(await p.textContent("h1"), "Seven Lions");
      assert.equal(await p.locator(".hero canvas[data-painted]").count(), 0);
      await p.goBack();
      await p.waitForSelector("article a:focus");
      assert.equal(await p.inputValue("input"), "Seven Lions");
      assert.deepEqual(errors, []);
    });
    await t.test(
      "enlarged profile navigation supports keyboard dismissal and re-entry",
      async (t) => {
        const mobile = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => mobile.close());
        mobile.setDefaultTimeout(4000);
        await mobile.goto(url + "/#artist/seven-lions");
        await mobile.locator("#large-text").press("Space");
        await mobile.evaluate(
          () => (document.documentElement.style.fontSize = "200%"),
        );
        await mobile.keyboard.press("Shift+Tab");
        await mobile.waitForSelector("#contents:focus");
        await mobile.keyboard.press("Enter");
        await mobile.keyboard.press("Tab");
        const first = mobile.locator('[data-jump="tracks"]:focus');
        await first.waitFor();
        assert.equal(
          await first.evaluate((el) => getComputedStyle(el).fontSize),
          "40px",
        );
        assert.ok(
          await mobile.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await mobile.keyboard.press("Escape");
        await mobile.waitForSelector(".contents:not([open]) #contents:focus");
        await mobile.keyboard.press("Space");
        await mobile.keyboard.press("Tab");
        await mobile.keyboard.press("Enter");
        await mobile.waitForSelector("#tracks:focus");
        assert.equal(new URL(mobile.url()).hash, "#artist/seven-lions");
      },
    );
    await t.test(
      "forced colors preserve navigation and toggle states without covering card text",
      async (t) => {
        const high = await browser.newPage({
          forcedColors: "active",
          viewport: { width: 320, height: 640 },
        });
        t.after(() => high.close());
        high.setDefaultTimeout(5000);
        await high.goto(url);
        await high.waitForSelector('nav [aria-current="page"]');
        assert.equal(
          await high
            .locator('nav [aria-current="page"]')
            .evaluate((el) => getComputedStyle(el).textDecorationLine),
          "underline",
        );
        assert.equal(await high.locator("canvas:visible").count(), 0);
        assert.ok(
          await high.locator("article").evaluateAll(
            (cards) =>
              cards.length > 0 &&
              cards.every((card) => {
                const heart = card
                  .querySelector(".heart")
                  .getBoundingClientRect();
                return [...card.querySelectorAll("h3, small")].every((text) => {
                  const box = text.getBoundingClientRect();
                  return box.right <= heart.left || box.top >= heart.bottom;
                });
              }),
          ),
        );
        const favorite = high.locator('button[data-id="seven-lions"]');
        await favorite.press("Space");
        const border = (el) => getComputedStyle(el).borderStyle;
        assert.equal(await favorite.evaluate(border), "double");
        await high
          .locator('article a[href="#artist/seven-lions"]')
          .press("Enter");
        await high.waitForSelector(".hero .heart");
        assert.equal(
          await high.locator(".hero .heart").evaluate(border),
          "double",
        );
        const size = high.locator("#large-text");
        await size.press("Space");
        assert.equal(await size.evaluate(border), "double");
        assert.ok(
          await high.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await size.press("Space");
        assert.equal(await size.evaluate(border), "solid");
      },
    );
    await t.test(
      "Volpetron keeps the Ray Volpe card while track matches change",
      async () => {
        await reader.setViewportSize({ width: 320, height: 640 });
        await reader.goto(url);
        const query = reader.locator("input");
        const card = reader.locator('article a[href="#artist/ray-volpe"]');
        await query.fill("Volpetron Laserbeam");
        const label = card.locator(".track-match");
        assert.equal(await label.innerText(), "Tracks · Laserbeam");
        await query.fill("Volpetron");
        assert.equal(await label.count(), 0);
        await query.fill("Song Request Ray Volpe");
        assert.equal(await label.innerText(), "Tracks · SONG REQUEST");
        await card.press("Enter");
        await reader
          .locator('[data-jump="track-ray-volpe-song-request"]')
          .press("Enter");
        await reader.waitForSelector("#track-ray-volpe-song-request:focus");
        assert.equal(await reader.locator(".hero .media img").count(), 0);
        await reader.goBack();
        await reader.waitForSelector(
          'article a[href="#artist/ray-volpe"]:focus',
        );
        assert.equal(await query.inputValue(), "Song Request Ray Volpe");
      },
    );
    await t.test(
      "Another Me leads to Wooli and Seven Lions by title and alias",
      async () => {
        await reader.setViewportSize({ width: 320, height: 640 });
        await reader.goto(url);
        await reader.fill("input", "Another Me");
        for (const id of ["wooli", "seven-lions"])
          await reader
            .locator('article a[href="#artist/' + id + '"] .track-match')
            .waitFor();
        await reader.fill("input", "Adam Puleo — Another Me");
        await reader.locator("input").press("Enter");
        await reader.keyboard.press("Enter");
        await reader
          .locator('[data-jump="track-wooli-another-me"]')
          .press("Enter");
        await reader.waitForSelector("#track-wooli-another-me:focus");
        await followRelated("seven-lions");
        await reader.waitForSelector('h1:text("Seven Lions")');
        await reader.goBack();
        await reader.waitForSelector(
          'article a[href="#artist/seven-lions"]:focus',
        );
        assert.equal(await reader.innerText("h1"), "Wooli");
      },
    );
    await t.test(
      "Sullivan King alias and featured credit reach the same listening note",
      async () => {
        await reader.setViewportSize({ width: 320, height: 640 });
        await reader.goto(url);
        await reader.fill("input", "Keaton Prescott Grabbitz");
        const result = reader.locator(
          'article a[href="#artist/sullivan-king"]',
        );
        assert.match(await result.innerText(), /Lean Onto Me/);
        await result.press("Enter");
        await reader
          .locator('[data-jump="track-sullivan-king-lean-onto-me"]')
          .press("Enter");
        await reader.waitForSelector("#track-sullivan-king-lean-onto-me:focus");
        assert.equal(await reader.locator("#tracks ~ h3").count(), 4);
        assert.equal(
          await reader.locator(".hero .media img, .track-media img").count(),
          0,
        );
        assert.ok(
          await reader.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await followRelated("excision");
        await reader.waitForSelector('h1:text("Excision")');
        await reader.goBack();
        await reader.waitForSelector(
          'article a[href="#artist/excision"]:focus',
        );
      },
    );
    await t.test(
      "paired listening notes open in place in both directions",
      async () => {
        await reader.setViewportSize({ width: 320, height: 640 });
        for (const [id, otherId, title] of [
          ["seven-lions", "wooli", "Another Me"],
          ["wooli", "seven-lions", "Another Me"],
          ["illenium", "excision", "Feel Something"],
          ["excision", "illenium", "Feel Something"],
          ["seven-lions", "jason-ross", "Ocean"],
          ["jason-ross", "seven-lions", "Ocean"],
        ]) {
          const artist = data.artists.find((a) => a.artist_id === id);
          const other = data.artists.find((a) => a.artist_id === otherId);
          const track = artist.tracks.find((t) => t.title === title);
          await reader.goto(url + "/#artist/" + id);
          const note = reader.locator(
            "#track-" + track.track_id + " + p + .companion-note",
          );
          const summary = note.locator("summary");
          assert.ok((await summary.innerText()).includes(other.name));
          await summary.press("Enter");
          assert.equal(
            await note.locator("p").innerText(),
            other.tracks.find((t) => t.title === title).reason,
          );
          assert.ok(
            await reader.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await summary.press("Space");
          assert.equal(await note.locator("p").isVisible(), false);
          assert.equal(new URL(reader.url()).hash, "#artist/" + id);
        }
      },
    );
    await t.test(
      "companion links restore the expanded note and keyboard focus",
      async () => {
        await reader.goto(url + "/#artist/seven-lions");
        const origin = reader.locator("#companion-seven-lions-ocean");
        await reader
          .locator("#track-seven-lions-ocean + p + details summary")
          .press("Enter");
        await origin.press("Enter");
        await reader.waitForSelector('h1:text("Jason Ross")');
        await reader.goBack();
        await reader.waitForSelector(
          "details[open] #companion-seven-lions-ocean:focus",
        );
        await reader.keyboard.press("Escape");
        await reader.waitForSelector("#track-seven-lions-ocean + p + details summary:focus");
        await reader.waitForFunction(() => history.state.edmPath.returnTo === "track-seven-lions-ocean");
        await reader.reload();
        await reader.waitForSelector("#track-seven-lions-ocean:focus");
        assert.equal(await origin.isVisible(), false);
      },
    );
    await t.test(
      "required credits stay with source notes and unrelated titles get no link",
      async (t) => {
        const fixture = structuredClone(data);
        const jason = fixture.artists.find((a) => a.artist_id === "jason-ross");
        const wooli = fixture.artists.find((a) => a.artist_id === "wooli");
        jason.required_notices = [
          { text: "Example attribution", url: "https://example.org/license" },
        ];
        wooli.tracks.find((t) => t.title === "Another Me").track_id =
          "another-recording";
        const mobile = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => mobile.close());
        mobile.setDefaultTimeout(5000);
        await mobile.route("**/artists.json", (route) =>
          route.fulfill({ json: fixture }),
        );
        await mobile.goto(url + "/#artist/seven-lions");
        const link = mobile.locator("#companion-seven-lions-ocean");
        await link.waitFor();
        assert.equal(await mobile.locator(".companion-note").count(), 0);
        assert.equal(
          await mobile.locator("#companion-seven-lions-another-me").count(),
          0,
        );
        assert.ok(
          !(await mobile.innerText("main")).includes(
            jason.tracks.find((t) => t.title === "Ocean").reason,
          ),
        );
        await link.press("Enter");
        await mobile.waitForSelector("#credits");
        assert.equal(
          await mobile.locator("#credits + p a").getAttribute("href"),
          "https://example.org/license",
        );
        await mobile.goBack();
        await mobile.waitForSelector("#companion-seven-lions-ocean:focus");
      },
    );
    await t.test(
      "reading jumps survive reload and yield to later profile navigation",
      async (t) => {
        const mobile = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => mobile.close());
        mobile.setDefaultTimeout(5000);
        await mobile.goto(url);
        await mobile.fill("input", "Ocean");
        await mobile.click('article a[href="#artist/seven-lions"]');
        await mobile
          .locator('[data-jump="track-seven-lions-ocean"]')
          .press("Enter");
        await mobile.reload();
        await mobile.waitForSelector("#track-seven-lions-ocean:focus");
        await mobile
          .locator("#track-seven-lions-ocean + p + details summary")
          .press("Space");
        await mobile.locator("#companion-seven-lions-ocean").press("Enter");
        await mobile.waitForSelector('h1:text("Jason Ross")');
        await mobile.locator("#contents").press("Enter");
        await mobile.locator('[data-jump="chapter-0"]').press("Enter");
        await mobile.reload();
        await mobile.waitForSelector("#chapter-0:focus");
        const revised = structuredClone(data);
        revised.artists.find(
          (a) => a.artist_id === "jason-ross",
        ).deep_dive[0].heading = "Revised test heading";
        await mobile.route(
          "**/artists.json",
          (r) => r.fulfill({ json: revised }),
          { times: 1 },
        );
        await mobile.reload();
        await mobile.waitForSelector("h1:focus");
        await mobile.goBack();
        await mobile.waitForSelector("#companion-seven-lions-ocean:focus");
        await mobile.goBack();
        await mobile.waitForSelector(
          'article a[href="#artist/seven-lions"]:focus',
        );
        assert.equal(await mobile.inputValue("input"), "Ocean");
      },
    );
    for (const width of [320, 1280]) {
      await t.test(`reordered chapters follow a unique title at ${width}`, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 700 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        const revised = structuredClone(data);
        const chapters = revised.artists.find(a => a.artist_id === "seven-lions").deep_dive;
        const title = chapters[0].heading;
        await p.route("**/artists.json", route => route.fulfill({ json: revised }));
        await p.goto(url + "/#artist/seven-lions");
        await p.locator("#contents").press("Enter");
        await p.locator('[data-jump="chapter-0"]').press("Enter");
        await p.waitForSelector("#chapter-0:focus");
        chapters.splice(2, 0, chapters.shift());
        await p.reload();
        await p.waitForSelector("#chapter-2:focus");
        assert.equal(await p.textContent("#chapter-2"), title);
        assert.equal(await p.evaluate(() => history.state.edmPath.returnTo), "chapter-2");
        assert.equal(await p.evaluate(() => location.hash), "#artist/seven-lions");
        chapters[1].heading = title;
        await p.reload();
        await p.waitForSelector('h1:focus[aria-describedby="chapter-update"]');
        assert.match(await p.innerText("#chapter-update"), /previous chapter/);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.reload();
        await p.waitForSelector("h1:focus");
        assert.equal(await p.locator("#chapter-update").count(), 0);
      });
      await t.test(`related artist revisions preserve reading position at ${width}`, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 700 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        const revised = structuredClone(data);
        await p.route("**/artists.json", route => route.fulfill({ json: revised }));
        await p.goto(url);
        await p.fill("input", "Seven Lions");
        await p.locator('article a[href="#artist/seven-lions"]').press("Enter");
        await p.waitForSelector("#related");
        const link = p.locator("article a").first();
        const id = (await link.getAttribute("href")).split("/")[1];
        await link.press("Enter");
        await p.waitForURL(url + "/#artist/" + id);
        await p.goBack();
        await p.waitForSelector("article a:focus");
        // Keep the other profile in the catalog but unlink both directions.
        const source = revised.artists.find(a => a.artist_id === "seven-lions");
        const other = revised.artists.find(a => a.artist_id === id);
        source.related = source.related.filter(key => key !== id);
        other.related = other.related.filter(key => key !== "seven-lions");
        await p.reload();
        await p.waitForSelector('#related:focus[aria-describedby="related-update"]');
        assert.equal(await p.locator(`article a[href="#artist/${id}"]`).count(), 0);
        assert.match(await p.innerText("#related-update"), /remaining related artists/);
        for (const artist of revised.artists) artist.related = [];
        await p.reload();
        await p.waitForSelector('#tracks:focus[aria-describedby="related-update"]');
        assert.match(await p.innerText("#related-update"), /recommended tracks/);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.reload();
        await p.waitForSelector("#tracks:focus");
        assert.equal(await p.locator("#related-update").count(), 0);
        await p.goBack();
        await p.waitForSelector("article a:focus");
        assert.equal(await p.inputValue("input"), "Seven Lions");
      });
    }
    await t.test(
      "removed comparisons and tracks recover to the nearest available recommendation",
      async (t) => {
        const mobile = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => mobile.close());
        mobile.setDefaultTimeout(5000);
        const revised = structuredClone(data);
        await mobile.route("**/artists.json", (route) =>
          route.fulfill({ json: revised }),
        );
        await mobile.goto(url);
        await mobile.fill("input", "Ocean");
        await mobile.click('article a[href="#artist/seven-lions"]');
        await mobile
          .locator('[data-jump="track-seven-lions-ocean"]')
          .press("Enter");
        await mobile
          .locator("#track-seven-lions-ocean + p + details summary")
          .press("Enter");
        await mobile.locator("#companion-seven-lions-ocean").press("Enter");
        await mobile.waitForSelector('h1:text("Jason Ross")');
        const removeOcean = (id) => {
          const artist = revised.artists.find((a) => a.artist_id === id);
          artist.tracks = artist.tracks.filter((t) => t.title !== "Ocean");
        };
        removeOcean("jason-ross");
        await mobile.goBack();
        await mobile.reload();
        await mobile.waitForSelector("#track-seven-lions-ocean:focus");
        assert.match(
          await mobile.innerText("#recommendation-update"),
          /comparison/,
        );
        removeOcean("seven-lions");
        await mobile.reload();
        await mobile.waitForSelector("#tracks:focus");
        assert.equal(
          await mobile.getAttribute("#tracks", "aria-describedby"),
          "recommendation-update",
        );
        assert.equal(
          await mobile.locator("#track-seven-lions-ocean").count(),
          0,
        );
        assert.equal(await mobile.locator(".matched-tracks").count(), 0);
        assert.ok(
          await mobile.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await mobile.reload();
        await mobile.waitForSelector("#tracks:focus");
        assert.equal(await mobile.locator("#recommendation-update").count(), 0);
        await mobile.goBack();
        await mobile.waitForSelector("input");
        assert.equal(await mobile.inputValue("input"), "Ocean");
      },
    );
    await t.test(
      "Subtronics stays unique under Riddim and Dubstep",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "riddim");
        await p.fill("input", "Jesse Kardon");
        await p.click("#combine summary");
        await p.click('[data-genre="dubstep"]');
        assert.equal(await p.locator("article").count(), 1);
        await p.click('article a[href="#artist/subtronics"]');
        await p.waitForSelector("#chapter-4");
        assert.match(await p.innerText(".hero b"), /Riddim/i);
        assert.equal(await p.locator('h3[id^="track-subtronics"]').count(), 5);
        assert.match(await p.innerText("#reading"), /Cyclops Recordings/);
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("input"), "Jesse Kardon");
        assert.equal(await p.inputValue("select"), "combined");
      },
    );
    await t.test(
      "House and T-air lead to NGHTMRE and three verified links",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "house");
        await p.fill("input", "T-air");
        await p.click('article a[href="#artist/nghtmre"]');
        await p.waitForSelector("#chapter-4");
        assert.match(await p.innerText(".hero b"), /Trap.*Dubstep.*House/i);
        assert.equal(await p.locator('h3[id^="track-nghtmre"]').count(), 5);
        assert.equal(await p.locator(".hero .media").count(), 0);
        assert.deepEqual(
          await p
            .locator("#reading a.external")
            .evaluateAll((links) => links.map((a) => a.href)),
          [
            "https://music.apple.com/us/song/1644435422",
            "https://music.apple.com/us/song/1831818172",
            "https://monstercatmedia.bandcamp.com/track/inhale",
          ],
        );
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("input"), "T-air");
        assert.equal(await p.inputValue("select"), "house");
      },
    );
    for (const width of [320, 1280])
      await t.test(
        "genre search respects aliases, history and favorites at " + width,
        async (t) => {
          const p = await browser.newPage({ viewport: { width, height: 720 } });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          await p.goto(url);
          const ids = () =>
            p
              .locator("article .heart")
              .evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
          await p.fill("input", "Electronic");
          assert.equal((await ids()).length, data.artists.length);
          await p.fill("input", "EDM");
          assert.equal((await ids()).length, data.artists.length);
          assert.equal(await p.isVisible("#use-genre"), false);
          await p.fill("input", "E.D.M");
          assert.equal((await ids()).length, data.artists.length);
          await p.fill("input", "___");
          assert.equal(await p.isVisible("#genre-match"), false);
          assert.deepEqual(await ids(), []);
          await p.fill("input", "Drum ‘n’ Bass");
          assert.deepEqual(await ids(), ["zeds-dead", "blanke"]);
          await p.fill("input", "dubstep");
          const dub = await ids();
          assert.ok(
            dub.includes("excision") &&
              dub.includes("seven-lions") &&
              !dub.includes("dabin"),
          );
          await p
            .getByRole("button", { name: "Filter by Dubstep" })
            .press("Enter");
          assert.equal(await p.inputValue("select"), "dubstep");
          assert.equal(await p.inputValue("input"), "");
          assert.equal(await p.locator("input:focus").count(), 1);
          assert.deepEqual(await ids(), dub);
          await p.fill("input", "Excision");
          assert.deepEqual(await ids(), ["excision"]);
          await p.fill("input", "DnB");
          assert.equal(await p.isVisible("#use-genre"), false);
          await p.selectOption("select", "");
          await p.click('[data-id="zeds-dead"]');
          await p.click('article a[href="#artist/zeds-dead"]');
          await p.waitForSelector("#chapter-0");
          assert.equal(await p.locator(".matched-tracks").count(), 0);
          await p.goBack();
          await p.reload();
          await p.waitForSelector("#genre-match");
          assert.match(await p.innerText("#genre-match"), /Drum & Bass/);
          await p.click('nav a[href="#favorites"]');
          await p.waitForSelector('h1:text("Favorites")');
          await p.fill("input", "bass music");
          assert.deepEqual(await ids(), ["zeds-dead"]);
          await p.fill("input", "melodic dubstep");
          assert.deepEqual(await ids(), []);
          await p.fill("input", "Drum’n’Bass");
          await p
            .getByRole("button", { name: "Filter by Drum & Bass" })
            .click();
          await p.reload();
          await p.waitForSelector("article");
          assert.equal(await p.inputValue("select"), "drum-and-bass");
          assert.equal(await p.inputValue("input"), "");
          assert.deepEqual(await ids(), ["zeds-dead"]);
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        },
      );
    await t.test(
      "Electro-soul and futurefunk find the GRiZ feature",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "electro-soul");
        await p.fill("input", "futurefunk");
        await p.click('article a[href="#artist/griz"]');
        await p.waitForSelector("#chapter-5");
        assert.match(
          await p.innerText(".hero b"),
          /Future funk.*Electro-soul.*Dubstep/i,
        );
        assert.equal(await p.locator("#tracks ~ h3").count(), 5);
        assert.equal(await p.locator(".media").count(), 0);
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("select"), "electro-soul");
        assert.equal(await p.inputValue("input"), "futurefunk");
      },
    );
    await t.test(
      "Disco and Love Regenerator reach Calvin Harris without duplicate cards",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "disco");
        await p.fill("input", "Love Regenerator");
        await p.click("#combine summary");
        await p.click('[data-genre="house"]');
        assert.equal(await p.innerText("#count"), "1 artist");
        await p.click('article a[href="#artist/calvin-harris"]');
        await p.waitForSelector("#chapter-5");
        assert.match(
          await p.innerText(".hero b"),
          /Dance-pop.*Electro house.*Disco.*Trance/i,
        );
        assert.equal(
          await p.locator('h3[id^="track-calvin-harris"]').count(),
          5,
        );
        assert.equal(await p.locator(".media").count(), 0);
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("select"), "combined");
        assert.equal(await p.inputValue("input"), "Love Regenerator");
      },
    );
    for (const width of [320, 1280])
      await t.test("Martin Garrix aliases, House filters and High on Life at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        const link = p.locator('article a[href="#artist/martin-garrix"]');
        await p.fill("input", "Martijn Garritsen");
        for (const genre of ["dance-pop", "house", "progressive-house", "big-room-house"]) {
          await p.selectOption("select", genre);
          await link.waitFor();
          assert.equal(await link.count(), 1);
        }
        await p.fill("input", "High on Life");
        await link.press("Enter");
        await p.waitForSelector("#chapter-6");
        assert.equal(await p.textContent("h1"), "Martin Garrix");
        assert.equal(await p.locator('h3[id^="track-"]').count(), 6);
        assert.equal(await p.getAttribute("#track-high-on-life a", "href"),
          "https://www.youtube.com/watch?v=K2UAIvQ_lNY");
        assert.equal(await p.locator(".hero .media, .track-media").count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.locator('article a[href="#artist/tiesto"]').press("Enter");
        await p.waitForSelector("#track-flight-643");
        await p.goBack();
        await p.waitForSelector("#track-high-on-life");
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "big-room-house");
        assert.equal(await p.inputValue("input"), "High on Life");
      });
    for (const width of [320, 1280])
      await t.test("Tiësto accent, aliases and genre history at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        const link = p.locator('article a[href="#artist/tiesto"]');
        for (const query of ["Tiesto", "DJ Limited", "Da Joker", "Tijs Verwest"]) {
          await p.fill("input", query);
          await link.waitFor();
          assert.equal(await link.locator("h3").innerText(), "Tiësto");
        }
        for (const id of ["trance", "house", "electro-house", "dance-pop"]) {
          await p.selectOption("select", id);
          await link.waitFor();
        }
        await p.fill("input", "Flight 643");
        await link.click();
        await p.waitForSelector("#chapter-6");
        assert.equal(await p.locator("h1").textContent(), "Tiësto");
        assert.equal(await p.locator('h3[id^="track-"]').count(), 7);
        assert.equal(await p.locator(".hero .media, .track-media").count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.click('article a[href="#artist/armin-van-buuren"]');
        await p.waitForSelector("#track-blue-fear");
        await p.goBack();
        await p.waitForSelector("#track-flight-643");
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "dance-pop");
        assert.equal(await p.inputValue("input"), "Flight 643");
      });
    for (const width of [320, 1280])
      await t.test("Rising Star leads to Armin van Buuren at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.fill("input", "Rising Star");
        const link = p.locator('article a[href="#artist/armin-van-buuren"]');
        for (const id of ["trance", "progressive-trance"]) {
          await p.selectOption("select", id);
          await link.waitFor();
        }
        assert.doesNotMatch(await link.innerText(), /Electronic dance music/i);
        await link.click();
        await p.waitForSelector("#chapter-6");
        assert.equal(await p.locator("h1").textContent(), "Armin van Buuren");
        assert.equal(await p.locator('h3[id^="track-"]').count(), 7);
        assert.equal(await p.locator(".hero .media, .track-media").count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.click('article a[href="#artist/above-and-beyond"]');
        await p.waitForSelector("#track-sun-and-moon");
        await p.goBack();
        await p.waitForSelector("#track-blue-fear");
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "progressive-trance");
        assert.equal(await p.inputValue("input"), "Rising Star");
      });
    for (const width of [320, 1280])
      await t.test("Above & Beyond spans two progressive genres at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.fill("input", "Sun & Moon");
        const link = p.locator('article a[href="#artist/above-and-beyond"]');
        for (const id of ["trance", "house", "progressive-house", "progressive-trance"]) {
          await p.selectOption("select", id);
          await link.waitFor();
          assert.equal(await link.count(), 1);
        }
        await link.click();
        await p.waitForSelector("#chapter-6");
        assert.equal(await p.locator("h1").textContent(), "Above & Beyond");
        assert.equal(await p.locator('h3[id^="track-"]').count(), 6);
        assert.equal(await p.locator(".hero .media, .track-media").count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.click('article a[href="#artist/seven-lions"]');
        await p.waitForSelector('h1:text("Seven Lions")');
        await p.goBack();
        await p.waitForSelector("#track-sun-and-moon");
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "progressive-trance");
      });
    for (const width of [320, 1280])
      await t.test("Ninajirachi remix discovery at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "electro");
        await p.fill("input", "iPod Touch");
        const link = p.locator('article a[href="#artist/ninajirachi"]');
        await link.click();
        await p.waitForSelector("#chapter-5");
        const tracks = p.locator('h3[id^="track-ninajirachi-"]');
        assert.equal(await tracks.count(), 7);
        assert.equal(await tracks.filter({ hasText: "iPod Touch" }).count(), 2);
        assert.equal(await p.locator(".hero .media, .track-media").count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "electro");
        assert.equal(await p.inputValue("input"), "iPod Touch");
      });
    for (const width of [320, 1280])
      await t.test("INZO track search and genre history at " + width, async (t) => {
        const p = await browser.newPage({ viewport: { width, height: 760 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.fill("input", "Mirrorverse");
        const link = p.locator('article a[href="#artist/inzo"]');
        for (const genre of ["experimental-bass", "downtempo"]) {
          await p.selectOption("select", genre);
          await link.waitFor();
        }
        await link.click();
        await p.waitForSelector("#chapter-6");
        assert.equal(await p.locator('h3[id^="track-"]').count(), 7);
        assert.equal(await p.locator('h3[id^="track-"] a, .hero .media').count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "downtempo");
        assert.equal(await p.inputValue("input"), "Mirrorverse");
      });
    for (const width of [320, 1280])
      await t.test(
        "ISOxo offers seven selectable titles and a path to Skrillex at " +
          width,
        async (t) => {
          const p = await browser.newPage({ viewport: { width, height: 760 } });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          await p.goto(url);
          await p.selectOption("select", "trap");
          await p.fill("input", "SHYPOP");
          const link = p.locator('article a[href="#artist/isoxo"]');
          await link.click();
          await p.waitForSelector("#chapter-6");
          assert.equal(await p.locator('h3[id^="track-isoxo"]').count(), 7);
          assert.equal(await p.locator('h3[id^="track-isoxo"] a').count(), 0);
          assert.equal(await p.locator(".hero .media").count(), 0);
          await p.locator(".listening-list summary").press("Enter");
          await p
            .getByRole("button", { name: "Select all tracks" })
            .press("Enter");
          const list = p.getByRole("textbox", { name: "Track list for ISOxo" });
          const selected = await list.evaluate((el) =>
            el.value.slice(el.selectionStart, el.selectionEnd),
          );
          assert.deepEqual(
            selected.split("\n"),
            data.artists
              .find((a) => a.artist_id === "isoxo")
              .tracks.map((t) => "ISOxo — " + t.title),
          );
          assert.ok(
            await list.evaluate(
              (el) =>
                el.readOnly &&
                document.activeElement === el &&
                document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await p.keyboard.press("Escape");
          await p.waitForSelector(".listening-list summary:focus");
          assert.equal(await list.isVisible(), false);
          await p.click('article a[href="#artist/skrillex"]');
          await p.waitForSelector("#track-skrillex-thistle");
          await p.goBack();
          await p.waitForSelector("#track-isoxo-fuze");
          await p.goBack();
          await link.waitFor();
          assert.equal(await p.inputValue("input"), "SHYPOP");
          assert.equal(await p.inputValue("select"), "trap");
        },
      );
    await t.test(
      "Twipz reaches Skrillex through House and returns from Porter Robinson",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "house");
        await p.fill("input", "Twipz");
        const link = p.locator('article a[href="#artist/skrillex"]');
        await link.click();
        await p.waitForSelector("#chapter-5");
        assert.match(
          await p.innerText(".hero b"),
          /Dubstep.*Electro house.*Trap/i,
        );
        assert.doesNotMatch(await p.innerText(".hero b"), /Electronic/i);
        assert.equal(await p.locator('h3[id^="track-skrillex"]').count(), 5);
        assert.equal(await p.locator(".hero .media").count(), 0);
        assert.equal(
          await p.getAttribute("#track-skrillex-thistle a", "href"),
          "https://www.youtube.com/watch?v=hCilv5HoAQk",
        );
        const related = p.locator('article a[href="#artist/porter-robinson"]');
        await related.click();
        await p.waitForSelector("#track-porter-robinson-language");
        await p.goBack();
        await related.waitFor();
        await p.goBack();
        await link.waitFor();
        assert.equal(await p.inputValue("select"), "house");
        assert.equal(await p.inputValue("input"), "Twipz");
      },
    );
    await t.test(
      "Virtual Self appears under House and restores the filter on return",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "house");
        await p.fill("input", "Virtual Self");
        await p.click('article a[href="#artist/porter-robinson"]');
        await p.waitForSelector("#chapter-5");
        assert.match(
          await p.innerText(".hero b"),
          /Electro house.*Indie electronic.*Electronic pop/i,
        );
        assert.equal(
          await p.locator('h3[id^="track-porter-robinson"]').count(),
          5,
        );
        assert.equal(await p.locator(".hero .media").count(), 0);
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("select"), "house");
        assert.equal(await p.inputValue("input"), "Virtual Self");
      },
    );
    await t.test(
      "AEON MODE finds Blanke, both verified links and the saved midtempo filter",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "midtempo-bass");
        await p.fill("input", "AEON MODE");
        await p.click('article a[href="#artist/blanke"]');
        await p.waitForSelector("#chapter-5");
        assert.match(await p.innerText(".hero b"), /Midtempo bass/i);
        assert.match(
          await p.innerText("#track-blanke-one-more-day"),
          /Beatport/i,
        );
        assert.equal(
          await p.getAttribute("#track-blanke-one-more-day a", "href"),
          "https://www.beatport.com/track/t/15056145",
        );
        assert.equal(
          await p.getAttribute("#track-blanke-awake a", "href"),
          "https://music.apple.com/us/album/awake-single/1705763347",
        );
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("select"), "midtempo-bass");
        assert.equal(await p.inputValue("input"), "AEON MODE");
      },
    );
    await t.test(
      "Drum & Bass and the Mass Productions alias lead to Zeds Dead",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.selectOption("select", "drum-and-bass");
        await p.fill("input", "Mass Productions");
        await p.click('article a[href="#artist/zeds-dead"]');
        await p.waitForSelector("#chapter-4");
        assert.match(await p.innerText(".hero b"), /Drum & Bass/i);
        const youtube = p.getByRole("link", { name: /Eyes on Fire.*YouTube/ });
        assert.equal(
          await youtube.getAttribute("href"),
          "https://www.youtube.com/watch?v=IUGzY-ihqWc",
        );
        assert.equal(
          await p
            .locator('#reading a.external[href^="https://music.apple.com/"]')
            .count(),
          3,
        );
        assert.equal(await p.locator('h3[id^="track-zeds-dead"]').count(), 5);
        await p.goBack();
        await p.waitForSelector("article");
        assert.equal(await p.inputValue("select"), "drum-and-bass");
        assert.equal(await p.inputValue("input"), "Mass Productions");
      },
    );
    await t.test(
      "hero copy maintains contrast over solid white artwork",
      async (t) => {
        const p = await browser.newPage();
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.waitForSelector(".hero p");
        // Probe the composited background without sampling antialiased glyph edges.
        const foreground = await p.locator(".hero p").evaluate((el) => {
          document.querySelector(".hero .backdrop")?.remove();
          const image = document.createElement("img");
          image.className = "backdrop";
          image.style.background = "white";
          document.querySelector(".hero canvas").after(image);
          el.parentElement.style.visibility = "hidden";
          return getComputedStyle(el).color.match(/\d+/g).map(Number);
        });
        function luminance(rgb) {
          return rgb.reduce((sum, byte, i) => {
            const c = byte / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        }
        for (const width of [320, 600, 601, 850, 851, 1280]) {
          await p.setViewportSize({ width, height: 850 });
          const clip = await p.locator(".hero div").boundingBox();
          const pixels = await sharp(await p.screenshot({ clip }))
            .removeAlpha()
            .raw()
            .toBuffer();
          let peak = 0;
          for (let i = 0; i < pixels.length; i += 3)
            peak = Math.max(peak, luminance(pixels.subarray(i, i + 3)));
          const contrast = (luminance(foreground) + 0.05) / (peak + 0.05);
          assert.ok(contrast >= 4.5, width + "px contrast " + contrast);
        }
      },
    );
    await t.test(
      "Branded Alpha serves approved wordmark, hero, and genre backdrops in dist",
      async (t) => {
        const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.waitForSelector(".brand img.horizontal");
        await p.waitForSelector('.hero .backdrop[src="brand/hero-640.webp"]');
        assert.match(
          await p.innerText(".hero-meta"),
          /\d+ verified artists · \d+ recommended tracks · \d+ genres/,
        );
        const sevenLionsArt = p.locator(
          'article a[href="#artist/seven-lions"] .backdrop',
        );
        assert.equal(
          await sevenLionsArt.getAttribute("src"),
          "brand/melodic-dubstep-640.webp",
        );
        const excisionArt = p.locator(
          'article a[href="#artist/excision"] .backdrop',
        );
        assert.equal(
          await excisionArt.getAttribute("src"),
          "brand/heavy-dubstep-640.webp",
        );
        const saidTheSkyArt = p.locator(
          'article a[href="#artist/said-the-sky"] .backdrop',
        );
        assert.equal(
          await saidTheSkyArt.getAttribute("src"),
          "brand/future-bass-640.webp",
        );
      },
    );
    await t.test(
      "keyboard shortcuts focus search and navigate combine genres with arrows",
      async (t) => {
        const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.goto(url);
        await p.waitForSelector("article");
        await p.keyboard.press("/");
        await p.waitForSelector("input:focus");
        await p.keyboard.type("a/b");
        assert.equal(await p.inputValue("input"), "a/b");
        await p.fill("input", "");
        await p.click("#combine summary");
        const genres = p.locator("#combine [data-genre]");
        const firstId = await genres.first().getAttribute("data-genre");
        const secondId = await genres.nth(1).getAttribute("data-genre");
        const lastId = await genres.last().getAttribute("data-genre");
        await genres.first().focus();
        await p.keyboard.press("ArrowRight");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.genre),
          secondId,
        );
        await p.keyboard.press("End");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.genre),
          lastId,
        );
        await p.keyboard.press("Home");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.genre),
          firstId,
        );
        await p.keyboard.press("ArrowLeft");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.genre),
          lastId,
        );
      },
    );
    await t.test(
      "profiles show reading metadata, timeline layout without overflow, and Spotify/SoundCloud labels",
      async (t) => {
        const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        const clone = structuredClone(data);
        const target = clone.artists.find((a) => a.artist_id === "seven-lions");
        target.tracks[0].url = "https://open.spotify.com/track/example1";
        target.tracks[1].url = "https://soundcloud.com/seven-lions/example2";
        target.tracks[2].url = "https://music.youtube.com/watch?v=example3";
        await p.route(
          "**/artists.json",
          (route) => route.fulfill({ json: clone }),
          { times: 1 },
        );
        await p.goto(url + "/#artist/seven-lions");
        await p.waitForSelector(".reading-meta");
        assert.match(
          await p.innerText(".reading-meta"),
          /\d+ min read · \d+ chapters · \d+ milestones · \d+ tracks/,
        );
        assert.match(
          await p.innerText("#track-" + target.tracks[0].track_id),
          /Spotify · Opens in a new tab/,
        );
        assert.match(
          await p.innerText("#track-" + target.tracks[1].track_id),
          /SoundCloud · Opens in a new tab/,
        );
        assert.match(
          await p.innerText("#track-" + target.tracks[2].track_id),
          /YouTube Music · Opens in a new tab/,
        );
        for (const large of [false, true]) {
          if (large) await p.click("#large-text");
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            "no overflow with large=" + large,
          );
        }
      },
    );
    for (const width of [320, 1280]) {
      await t.test(
        "directory art follows specific genre filters at " + width,
        async (t) => {
          const p = await browser.newPage({ viewport: { width, height: 720 } });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          await p.route(url + "/", (r) =>
            r.fulfill({
              contentType: "text/html",
              body: readFileSync("src/index.html", "utf8").replace(
                "<body>",
                '<body data-brand="hero melodic-dubstep future-bass heavy-dubstep">',
              ),
            }),
          );
          await p.route("**/brand/**", (r) =>
            r.fulfill({
              contentType: "image/svg+xml",
              body: readFileSync("src/icon.svg"),
            }),
          );
          await p.goto(url);
          const art = p.locator(".hero .backdrop");
          async function check(role) {
            await art.evaluate((el) => el.decode());
            assert.equal(
              await art.getAttribute("src"),
              "brand/" + role + "-640.webp",
            );
            assert.equal(await art.getAttribute("alt"), "");
          }
          await check("hero");
          await p.selectOption("select", "melodic-dubstep");
          await check("melodic-dubstep");
          await p.fill("input", "William Black");
          const link = p.locator('article a[href="#artist/william-black"]');
          const original = await link.elementHandle();
          async function checkCard(role) {
            const image = link.locator(".backdrop");
            await image.evaluate((el) => el.decode());
            assert.equal(
              await image.getAttribute("src"),
              "brand/" + role + "-640.webp",
            );
            assert.ok(await original.evaluate((el) => el.isConnected));
          }
          await checkCard("melodic-dubstep");
          await p.selectOption("select", "future-bass");
          await checkCard("future-bass");
          await link.click();
          await p.waitForSelector("#chapter-0");
          await check("future-bass");
          await p.goBack();
          await p.waitForSelector("article");
          assert.equal(await p.inputValue("select"), "future-bass");
          await p.fill("input", "");
          await p.selectOption("select", "melodic-dubstep");
          await p.reload();
          await check("melodic-dubstep");
          await p.click("#combine summary");
          await p.click('[data-genre="future-bass"]');
          await check("hero");
          await p.click('[data-genre="melodic-dubstep"]');
          await check("future-bass");
          await p.selectOption("select", "riddim");
          await check("heavy-dubstep");
          await p.click('[data-genre="metalstep"]');
          await check("heavy-dubstep");
          await p.click('[data-genre="future-bass"]');
          await check("hero");
          // Only Future Bass matches William Black in this union.
          await link.locator(".backdrop").evaluate((img) => img.decode());
          assert.equal(
            await link.locator(".backdrop").getAttribute("src"),
            "brand/future-bass-640.webp",
          );
          await link.click();
          await p.waitForSelector("#chapter-0");
          await check("future-bass");
          await p.goBack();
          await check("hero");
          await p.selectOption("select", "dubstep");
          await check("hero");
        },
      );
    }
    for (const [width, deviceScaleFactor] of [
      [400, 2],
      [1280, 1],
    ]) {
      await t.test(
        "hero uses the small file once when large artwork fails at " + width,
        async (t) => {
          const p = await browser.newPage({
            viewport: { width, height: 720 },
            deviceScaleFactor,
          });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          await p.route(url + "/", (r) =>
            r.fulfill({
              contentType: "text/html",
              body: readFileSync("src/index.html", "utf8").replace(
                "<body>",
                '<body data-brand="hero">',
              ),
            }),
          );
          const requests = [];
          let available = false;
          await p.route("**/brand/hero-*.webp", (r) => {
            const file = new URL(r.request().url()).pathname;
            requests.push(file);
            if (!available && file.endsWith("-1440.webp"))
              return width === 400
                ? r.abort()
                : r.fulfill({ contentType: "image/webp", body: "invalid" });
            return r.fulfill({
              contentType: "image/svg+xml",
              body: readFileSync("src/icon.svg"),
            });
          });
          await p.goto(url + "/");
          const image = p.locator(".hero .backdrop:not([srcset])");
          await image.evaluate((el) => el.decode());
          assert.equal(
            await image.evaluate((el) => new URL(el.currentSrc).pathname),
            "/brand/hero-640.webp",
          );
          assert.deepEqual(requests, [
            "/brand/hero-1440.webp",
            "/brand/hero-640.webp",
          ]);
          await p.fill("input", "Excision");
          await p.locator('article a[href="#artist/excision"]').waitFor();
          assert.equal(requests.length, 2);
          const original = await image.elementHandle();
          await p.context().setOffline(true);
          await p.waitForSelector("#connection:not(:empty)");
          available = true;
          const recovered = p.waitForResponse("**/brand/hero-1440.webp");
          await p.context().setOffline(false);
          await recovered;
          await original.evaluate((el) => el.decode());
          assert.ok(
            await original.evaluate(
              (el) =>
                el.isConnected && el.currentSrc.endsWith("hero-1440.webp"),
            ),
          );
          assert.equal(await p.inputValue("input"), "Excision");
          await p.evaluate(() => window.dispatchEvent(new Event("online")));
          assert.equal(requests.length, 3);
        },
      );
    }
    for (const [width, deviceScaleFactor] of [
      [320, 1],
      [640, 1],
      [900, 2],
      [1280, 1],
    ])
      await t.test(
        "credited media falls back to decorative genre art then canvas at " +
          width,
        async (t) => {
          const p = await browser.newPage({
            deviceScaleFactor,
            viewport: { width, height: 720 },
          });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          const fixture = structuredClone(data);
          const artist = fixture.artists.find(
            (a) => a.artist_id === "seven-lions",
          );
          artist.assets = [
            {
              src: "icon.svg",
              alt: "Test portrait",
              credit: "Fixture credit",
              placements: ["card", "hero"],
            },
          ];
          artist.required_notices = [
            { text: "Fixture notice", url: "https://example.org/notice" },
          ];
          await p.route(url + "/", (r) =>
            r.fulfill({
              contentType: "text/html",
              body: readFileSync("src/index.html", "utf8").replace(
                "<body>",
                '<body data-brand="melodic-dubstep">',
              ),
            }),
          );
          await p.route("**/artists.json", (r) => r.fulfill({ json: fixture }));
          // The existing test icon exercises decoding only, never the shipped brand.
          await p.route("**/brand/**", (r) =>
            r.fulfill({
              contentType: "image/svg+xml",
              body: readFileSync("src/icon.svg"),
            }),
          );
          await p.goto(url);
          await p.fill("input", "Jeff Montalvo");
          for (const slot of ["card", "hero"]) {
            const region = p.locator(slot === "card" ? "article" : ".hero");
            const photo = region.locator(".media img");
            await photo.evaluate((el) => el.decode());
            assert.equal(
              await region.locator("canvas[data-painted]").count(),
              0,
            );
            assert.equal(
              await region.locator("figcaption").innerText(),
              "Fixture credit",
            );
            assert.equal(await region.locator(".backdrop").count(), 0);
            await photo.evaluate((el) => (el.src = "missing.webp"));
            const art = region.locator(".backdrop");
            await art.evaluate((el) => el.decode());
            assert.equal(await art.getAttribute("alt"), "");
            assert.equal(
              await art.getAttribute("loading"),
              slot === "card" ? "lazy" : "eager",
            );
            assert.equal(await region.locator(".media").count(), 0);
            const source = await art.evaluate(
              (el) => new URL(el.currentSrc).pathname,
            );
            assert.equal(
              source,
              "/brand/melodic-dubstep-" +
                (slot === "hero" && width >= 900 ? 1440 : 640) +
                ".webp",
            );
            assert.ok(
              await p.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
            if (slot === "card") {
              assert.equal(
                await region.locator("canvas[data-painted]").count(),
                0,
              );
              await art.evaluate((el) => {
                el.removeAttribute("srcset");
                el.src = "missing.webp";
              });
              await region.locator("canvas[data-painted]").waitFor();
              await region.locator("a").click();
            } else {
              await region.locator("canvas[data-painted]").waitFor();
              await art.evaluate((el) => {
                el.removeAttribute("srcset");
                el.src = "missing.webp";
              });
              await art.waitFor({ state: "detached" });
              await region.locator("canvas[data-painted]").waitFor();
              await p.getByRole("link", { name: /Fixture notice/ }).waitFor();
              assert.equal(await p.innerText("h1"), "Seven Lions");
            }
          }
        },
      );
    for (const width of [320, 1280]) {
      await t.test(
        "reconnect restores approved media and its credit in place at " + width,
        async (t) => {
          const p = await browser.newPage({ viewport: { width, height: 720 } });
          t.after(() => p.close());
          p.setDefaultTimeout(5000);
          await p.route(url + "/", (r) =>
            r.fulfill({
              contentType: "text/html",
              body: readFileSync("src/index.html", "utf8"),
            }),
          );
          const fixture = structuredClone(data);
          // Separate URLs prevent Chromium from reusing the decoded card
          // when the profile should exercise its own failed request.
          fixture.artists.find((a) => a.artist_id === "seven-lions").assets =
            ["card", "hero"].map((slot) => ({
              src: "art/fixture-" + slot + ".svg",
              alt: "Test portrait",
              credit: "Fixture credit",
              placements: [slot],
            }));
          await p.route("**/artists.json", (r) => r.fulfill({ json: fixture }));
          let available = false,
            requests = 0;
          await p.route("**/art/fixture-*.svg", (r) => {
            requests++;
            return available
              ? r.fulfill({
                  contentType: "image/svg+xml",
                  body: readFileSync("src/icon.svg"),
                })
              : r.abort();
          });
          await p.goto(url);
          await p.fill("input", "Jeff Montalvo");
          for (const region of ["article", ".hero"]) {
            const area = p.locator(region);
            const canvas = area.locator(
              "canvas[data-retry-media][data-painted]",
            );
            await canvas.waitFor();
            const focus = p.locator(
              region === "article" ? "article a" : "#chapter-0",
            );
            await focus.focus();
            const original = await focus.elementHandle();
            await p.context().setOffline(true);
            await p.waitForSelector("#connection:not(:empty)");
            available = true;
            await p.context().setOffline(false);
            const photo = area.locator(".media img");
            await photo.waitFor();
            assert.equal(await photo.getAttribute("alt"), "Test portrait");
            assert.equal(
              await area.locator("figcaption").innerText(),
              "Fixture credit",
            );
            assert.equal(await area.locator(".backdrop").count(), 0);
            assert.ok(
              await original.evaluate((el) => el === document.activeElement),
            );
            assert.equal(await area.locator("canvas").isVisible(), false);
            if (region === "article") {
              assert.equal(await p.inputValue("input"), "Jeff Montalvo");
              available = false;
              await focus.click();
              await p.waitForSelector("#chapter-0");
            }
          }
          assert.equal(requests, 4);
        },
      );
    }
    await t.test(
      "inline artwork returns in order with credits and track focus after reconnect",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 720 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(15000);
        const fixture = structuredClone(data);
        const artist = fixture.artists.find(
          (a) => a.artist_id === "seven-lions",
        );
        const track = artist.tracks[0].track_id;
        artist.assets = ["first", "second", "cover"].map((name) => ({
          src: "art/" + name + ".svg",
          alt: name + " art",
          credit: name + " credit",
          placements: [name === "cover" ? "track" : "gallery"],
          track_id: name === "cover" ? track : undefined,
        }));
        await p.route("**/artists.json", (r) => r.fulfill({ json: fixture }));
        let available = false;
        await p.route("**/art/*.svg", (r) =>
          available
            ? r.fulfill({
                contentType: "image/svg+xml",
                body: readFileSync("src/icon.svg"),
              })
            : r.abort(),
        );
        await p.goto(url + "/#artist/seven-lions");
        await p.locator("#timeline").scrollIntoViewIfNeeded();
        await p.locator("#track-" + track).focus();
        await p.waitForFunction(
          () =>
            document.querySelectorAll("template[data-retry-media]").length ===
            3,
        );
        assert.equal(await p.locator(".media").count(), 0);
        await p.context().setOffline(true);
        await p.waitForSelector("#connection:not(:empty)");
        available = true;
        await p.context().setOffline(false);
        await p.waitForFunction(
          () => document.querySelectorAll(".media").length === 3,
        );
        assert.deepEqual(
          await p.locator(".gallery-media figcaption").allTextContents(),
          ["first credit", "second credit"],
        );
        assert.equal(
          await p.locator(".track-media figcaption").innerText(),
          "cover credit",
        );
        assert.equal(
          await p.locator(".track-media + #track-" + track + ":focus").count(),
          1,
        );
        assert.equal(await p.locator('.media img[loading="lazy"]').count(), 3);
        assert.equal(await p.locator("template").count(), 0);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      },
    );
    await t.test(
      "loading status stays readable until the archive replaces the splash",
      async (t) => {
        const p = await browser.newPage();
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.route(url + "/", (r) =>
          r.fulfill({
            contentType: "text/html",
            body: readFileSync("src/index.html", "utf8").replace(
              "<main>",
              '<main><img class="splash" alt="" src="brand/splash.webp">',
            ),
          }),
        );
        await p.route("**/brand/splash.webp", (r) =>
          r.fulfill({
            contentType: "image/svg+xml",
            body: readFileSync("src/icon.svg"),
          }),
        );
        for (const width of [320, 1280]) {
          await p.setViewportSize({ width, height: 640 });
          assert.equal(
            await checkStartup(p, url, ["splash"]),
            "/brand/splash.webp",
          );
        }
        await p.emulateMedia({ forcedColors: "active" });
        await p.setViewportSize({ width: 320, height: 640 });
        await checkStartup(p, url, ["splash"]);
      },
    );
    await t.test(
      "preview checks both install icons and rejects a mis-sized PNG",
      async (t) => {
        const p = await browser.newPage();
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.route(url + "/", (r) =>
          r.fulfill({
            contentType: "text/html",
            body: readFileSync("src/index.html", "utf8").replace(
              'href="icon.svg"',
              'href="brand/icon-192.png"',
            ),
          }),
        );
        await p.route("**/manifest.webmanifest", (r) =>
          r.fulfill({
            json: {
              icons: [192, 512].map((size) => ({
                src: "brand/icon-" + size + ".png",
                sizes: size + "x" + size,
                type: "image/png",
              })),
            },
          }),
        );
        let wrong = true;
        await p.route("**/brand/icon-*.png", async (r) => {
          const size =
            wrong || r.request().url().endsWith("192.png") ? 192 : 512;
          await r.fulfill({
            contentType: "image/png",
            body: await sharp("src/icon.svg")
              .resize(size, size)
              .png()
              .toBuffer(),
          });
        });
        await p.goto(url);
        await assert.rejects(checkIdentity(p, ["galaxy"]), /icon-512/);
        wrong = false;
        await p.reload();
        await checkIdentity(p, ["galaxy"]);
      },
    );
    await t.test(
      "decoded wordmark keeps a readable home link across contrast changes",
      async (t) => {
        const p = await browser.newPage();
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.route(url + "/", (r) =>
          r.fulfill({
            contentType: "text/html",
            body: readFileSync("src/index.html", "utf8").replace(
              "<body>",
              '<body data-brand="horizontal">',
            ),
          }),
        );
        await p.route("**/manifest.webmanifest", (r) =>
          r.fulfill({
            contentType: "application/manifest+json",
            body: readFileSync("src/manifest.webmanifest", "utf8"),
          }),
        );
        // Exercise the real decode path without distributing a substitute wordmark.
        await p.route("**/brand/horizontal.webp", (r) =>
          r.fulfill({
            contentType: "image/svg+xml",
            body: readFileSync("src/icon.svg"),
          }),
        );
        await p.goto(url);
        const mark = p.locator(".brand img.horizontal");
        const name = p.locator(".brand span");
        const home = p.getByRole("link", { name: "EDM Universe", exact: true });
        await mark.waitFor();
        await checkIdentity(p, ["horizontal"]);
        for (const width of [320, 1280]) {
          await p.setViewportSize({ width, height: 720 });
          for (const forcedColors of ["none", "active", "none"]) {
            await p.emulateMedia({ forcedColors });
            await home.waitFor();
            assert.equal(await mark.isVisible(), forcedColors === "none");
            assert.equal(await name.isVisible(), forcedColors === "active");
            const box = await home.boundingBox();
            const nav = await p.locator("nav").boundingBox();
            assert.ok(
              box.height >= 44 &&
                (box.x + box.width <= nav.x || box.y + box.height <= nav.y),
            );
            assert.ok(nav.x + nav.width <= width);
          }
        }
        await p.click('nav a[href="#favorites"]');
        await p.waitForSelector('h1:text("Favorites")');
        await p.emulateMedia({ forcedColors: "active" });
        await home.focus();
        await p.keyboard.press("Enter");
        await p.waitForSelector('h1:text("Discover")');
      },
    );
    await t.test(
      "reconnect upgrades the header without losing the readable fallback or focus",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout(5000);
        await p.route(url + "/", (r) =>
          r.fulfill({
            contentType: "text/html",
            body: readFileSync("src/index.html", "utf8").replace(
              "<body>",
              '<body data-brand="horizontal transparent mono">',
            ),
          }),
        );
        const requests = [];
        let available = "mono";
        await p.route("**/brand/**", (r) => {
          const role = new URL(r.request().url()).pathname
            .split("/")
            .pop()
            .split(".")[0];
          requests.push(role);
          if (role !== available) return r.abort();
          return r.fulfill({
            contentType: "image/svg+xml",
            body: readFileSync("src/icon.svg"),
          });
        });
        await p.goto(url);
        await p.locator(".brand img.mono").waitFor();
        const home = p.getByRole("link", { name: "EDM Universe", exact: true });
        await home.focus();
        for (const role of ["transparent", "horizontal"]) {
          await p.context().setOffline(true);
          await p.waitForSelector("#connection:not(:empty)");
          available = role;
          await p.context().setOffline(false);
          await p.locator(".brand img." + role).waitFor();
          assert.ok(await home.evaluate((el) => el === document.activeElement));
          assert.equal(
            await p.locator(".brand span").isVisible(),
            role !== "horizontal",
          );
        }
        assert.deepEqual(requests, [
          "horizontal",
          "transparent",
          "mono",
          "horizontal",
          "transparent",
          "horizontal",
        ]);
      },
    );
    await t.test(
      "unavailable local brand art preserves cards, header and profile offline",
      async (t) => {
        const p = await browser.newPage({
          viewport: { width: 320, height: 640 },
        });
        t.after(() => p.close());
        p.setDefaultTimeout
