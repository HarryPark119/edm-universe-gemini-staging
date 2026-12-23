// Run after building the demo. Synthetic records exist only in this browser.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import httpServer from "http-server";
import { chromium } from "playwright";

const demo = JSON.parse(readFileSync("work/demo/artists.json"));
assert.equal(demo.demo, true);
const artists = Array.from({ length: 100 }, (_, i) => ({
  ...demo.artists[i % demo.artists.length],
  artist_id: "sample-bench-" + i,
  name: "Test " + i,
  aliases: [],
}));
const server = httpServer.createServer({ root: "work/demo", cache: -1 });
server.listen(0, "127.0.0.1");
await once(server.server, "listening");
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      [
        "/usr/bin/chromium",
        chromium.executablePath(),
        "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
      ].find((p) => p && existsSync(p)),
  });
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.route("**/artists.json", (r) =>
      r.fulfill({ json: { ...demo, artists } }),
    );
    await page.goto("http://127.0.0.1:" + server.server.address().port);
    await page.waitForSelector("article canvas[data-painted]");
    await page.evaluate(() => document.fonts.ready);
    const initialPainted = await page
      .locator("article canvas[data-painted]")
      .count();
    assert.ok(initialPainted > 0 && initialPainted < artists.length);
    const samples = await page.evaluate(async () => {
      const grid = document.querySelector(".grid");
      const input = document.querySelector("input");
      const observer = new MutationObserver(() => {});
      observer.observe(grid, { childList: true });
      const times = { narrow: [], restore: [] };
      let insertions = 0;
      for (let i = 0; i < 21; i++) {
        for (const mode of ["narrow", "restore"]) {
          await new Promise(requestAnimationFrame);
          input.value = mode === "narrow" ? "Test 99" : "";
          const start = performance.now();
          input.dispatchEvent(new Event("input", { bubbles: true }));
          // Include synchronous style and layout. Painting is deferred.
          void grid.offsetHeight;
          const elapsed = performance.now() - start;
          if (i) times[mode].push(elapsed);
          const changes = observer.takeRecords();
          if (mode === "restore")
            insertions = Math.max(insertions, changes.length);
          if (
            grid.childElementCount !== (mode === "narrow" ? 1 : 100) ||
            grid.lastElementChild.querySelector(".heart").dataset.id !==
              "sample-bench-99"
          )
            throw Error("Unexpected search results");
        }
      }
      observer.disconnect();
      return { times, insertions };
    });
    // Visit distant cards after filtering. Time until the first animation
    // frame after drawing, then check pixels outside the timed interval.
    const scroll = await page.evaluate(async () => {
      const cards = document.querySelectorAll("article canvas");
      const times = [];
      for (let i = 9; i < cards.length; i += 10) {
        const canvas = cards[i];
        if (canvas.dataset.painted) continue;
        const start = performance.now();
        canvas.scrollIntoView({ block: "center" });
        while (!canvas.dataset.painted) {
          if (performance.now() - start > 5000)
            throw Error("Artwork timeout at " + i);
          await new Promise(requestAnimationFrame);
        }
        times.push(performance.now() - start);
        const sample = document.createElement("canvas");
        sample.width = sample.height = 32;
        const ctx = sample.getContext("2d");
        ctx.drawImage(canvas, 0, 0, 32, 32);
        if (!ctx.getImageData(0, 0, 32, 32).data.some((value) => value))
          throw Error("Empty canvas at " + i);
      }
      return times.sort((a, b) => a - b);
    });
    assert.ok(scroll.length > 0);
    const summary = {};
    for (const [mode, times] of Object.entries(samples.times)) {
      times.sort((a, b) => a - b);
      summary[mode] = {
        medianMs: +((times[9] + times[10]) / 2).toFixed(2),
        p95Ms: +times[18].toFixed(2),
      };
    }
    console.log(
      JSON.stringify({
        width,
        initialPainted,
        scrollSamples: scroll.length,
        scrollToFrameMaxMs: +scroll.at(-1).toFixed(2),
        maxRestoreMutations: samples.insertions,
        ...summary,
      }),
    );
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
