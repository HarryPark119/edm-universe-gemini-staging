import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { once } from "node:events";
import httpServer from "http-server";
import { chromium } from "playwright";
import { build } from "../pipeline.js";
import catalog from "../content/catalog.json" with { type: "json" };

test("private reader upgrades across tabs, reloads offline and removes only its own copy", async (t) => {
  const root = mkdtempSync("work/offline-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const initial = {
    ...catalog,
    artists: catalog.artists.filter((a) => a.artist_id !== "excision"),
  };
  await build(initial, false, root);
  const server = httpServer.createServer({ root, cache: -1 });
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
  const context = await browser.newContext({ viewport: { width: 320, height: 740 } });
  context.setDefaultTimeout(8000);
  const p = await context.newPage();

  await p.goto("http://127.0.0.1:" + server.server.address().port + "/#artist/seven-lions");
  const save = p.getByRole("button", { name: "Save for offline reading" });
  await save.waitFor();
  const second = await context.newPage();
  await second.setViewportSize({ width: 1280, height: 800 });
  await second.goto(p.url().split("#")[0]);
  const otherSave = second.getByRole("button", { name: "Save for offline reading" });
  await otherSave.waitFor();
  await second.fill("input", "Seven Lions");
  assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  await p.evaluate(async () => {
    await caches.open("unrelated");
    await caches.open("edm-reader:" + location.origin + "/|obsolete");
  });
  const file = root + "/artists.json";
  const bytes = readFileSync(file);
  writeFileSync(file, "{}");
  await save.press("Enter");
  await p.getByText(/Could not save stories/).waitFor();
  assert.equal(await save.evaluate(el => el === document.activeElement), true);
  assert.match(await save.evaluate(el => el.ariaDescribedByElements[0].textContent), /Could not save stories/);
  writeFileSync(file, bytes);
  await save.click();
  const remove = p.getByRole("button", { name: "Remove offline copy" });
  await remove.waitFor();
  assert.equal(await p.evaluate(async () => (await caches.keys()).some(
    (name) => name.endsWith("|obsolete"),
  )), false);
  const paths = await p.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names.find((n) => n.startsWith("edm-reader:")));
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  assert.ok(paths.includes("/artists.json") && paths.includes("/index.html"));
  assert.ok(paths.every((path) => !path.slice(1).includes("/")));
  await second.getByRole("button", { name: "Remove offline copy" }).waitFor();
  const previous = await p.evaluate(async () =>
    (await caches.keys()).find((key) => key.startsWith("edm-reader:")),
  );
  await build(catalog, false, root);
  await second.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
  });
  await p.evaluate(async (old) => {
    for (let i = 0; i < 160; i++) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration.active?.state === "activated" &&
          !(await caches.keys()).includes(old)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error("The previous cache was not retired");
  }, previous);
  assert.equal(await second.inputValue("input"), "Seven Lions");
  assert.equal(await p.locator("h1").textContent(), "Seven Lions");
  await second.getByRole("button", { name: "Remove offline copy" }).waitFor();
  // An active registration can survive eviction of just the catalog.
  await p.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith("edm-reader:"));
    const cache = await caches.open(name);
    const entry = (await cache.keys()).find((r) => r.url.endsWith("/artists.json"));
    if (!await cache.delete(entry, {ignoreVary:true})) throw Error("eviction failed");
    if (await caches.match("artists.json")) throw Error(JSON.stringify(await caches.keys()));
  });
  await p.reload();
  const repair = p.getByRole("button", { name: "Repair offline copy" });
  await repair.waitFor();
  const current = readFileSync(file);
  writeFileSync(file, "{}");
  await repair.press("Space");
  await p.getByText(/Could not repair the copy/).waitFor();
  assert.equal(await repair.evaluate(el => el === document.activeElement), true);
  assert.equal(await p.evaluate(async () => !!await caches.match("artists.json")), false);
  assert.equal(await p.evaluate(async () => !!await caches.match("index.html")), true);
  writeFileSync(file, current);
  await repair.click();
  await repair.waitFor({ state: "hidden" });
  assert.equal(await remove.evaluate((el) => el === document.activeElement), true);
  // Lose the entire reader cache while both pages are open. Only the phone
  // gets a focus event. The other tab should learn about the loss and repair it.
  const desktopRepair = second.getByRole("button", { name: "Repair offline copy" });
  await desktopRepair.waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith("edm-reader:"));
    if (!await caches.delete(name)) throw Error("Full cache eviction failed");
    window.dispatchEvent(new Event("focus"));
  });
  await repair.waitFor();
  await desktopRepair.waitFor();
  assert.deepEqual(await p.evaluate(() => caches.keys()), ["unrelated"]);
  await repair.focus();
  await desktopRepair.click();
  await repair.waitFor({ state: "hidden" });
  assert.equal(await remove.evaluate((el) => el === document.activeElement), true);
  assert.equal(await second.inputValue("input"), "Seven Lions");
  assert.equal(await p.locator("h1").textContent(), "Seven Lions");
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector('h1:text("Seven Lions")');
  await p.click('nav a[href="#discover"]');
  await p.fill("input", "Excision");
  await p.waitForSelector('article a[href="#artist/excision"]');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Queue removal and then a stale repair while both tabs see missing files.
  await context.setOffline(false);
  await p.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith("edm-reader:"));
    await caches.delete(name);
    window.dispatchEvent(new Event("focus"));
    await new Promise((ready) => {
      navigator.locks.request("edm-offline:" + location.origin + "/", () =>
        new Promise((release) => {
          window.releaseReaderLock = release;
          ready();
        }),
      );
    });
  });
  await repair.waitFor();
  await desktopRepair.waitFor();
  for (const page of [p, second]) {
    const group = page.getByRole("group", { name: "Offline reading" });
    assert.equal(await group.getByRole("button").count(), 2);
    assert.ok(await group.evaluate(el => el.scrollWidth <= el.clientWidth &&
      [...el.querySelectorAll("button")].every(b => b.offsetHeight >= 44 &&
        b.ariaDescribedByElements[0] === el.querySelector('[role="status"]'))));
  }
  await remove.press("Enter");
  await p.getByText("Removing offline copy…").waitFor();
  assert.ok(await remove.isDisabled() && await repair.isDisabled());
  await p.keyboard.press("Space");
  await p.evaluate(() => document.querySelector(".offline-controls button:last-of-type").click());
  assert.equal(await remove.evaluate(el => el === document.activeElement), true);
  assert.equal(await p.locator("#offline-status").textContent(), "Removing offline copy…");
  await desktopRepair.click();
  await second.getByText("Restoring offline files…").waitFor();
  await p.evaluate(() => window.releaseReaderLock());
  await second.getByText("The offline copy was removed in another tab.").waitFor();
  await save.waitFor();
  await otherSave.waitFor();
  assert.equal(await second.inputValue("input"), "Seven Lions");
  assert.deepEqual(await p.evaluate(() => caches.keys()), ["unrelated"]);
  assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
});
