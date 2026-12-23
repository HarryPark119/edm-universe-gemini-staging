import assert from "node:assert/strict";

// A working fallback must not hide a missing reviewed wordmark or install icon.
export async function checkIdentity(page, roles) {
  const mark = ["horizontal", "transparent", "mono"].find((role) =>
    roles.includes(role),
  );
  const header = mark ? "brand/" + mark + ".webp" : "icon.svg";
  const logo = page.locator('.brand img[src="' + header + '"]');
  await logo.waitFor();
  await logo.evaluate((el) => el.decode());
  await page.getByRole("link", { name: "EDM Universe", exact: true }).waitFor();
  const icons = roles.includes("galaxy")
    ? [192, 512].map((size) => ({
        src: "brand/icon-" + size + ".png",
        sizes: size + "x" + size,
        type: "image/png",
      }))
    : [{ src: "icon.svg", sizes: "any", type: "image/svg+xml" }];
  assert.equal(
    await page.locator('link[rel="icon"]').getAttribute("href"),
    icons[0].src,
  );
  const manifest = await page
    .locator('link[rel="manifest"]')
    .evaluate(async (el) => {
      const response = await fetch(el.href);
      if (!response.ok) throw Error("Manifest HTTP " + response.status);
      return response.json();
    });
  assert.deepEqual(manifest.icons, icons);
  for (const icon of icons) {
    const dimensions = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = new URL(
        src,
        document.querySelector('link[rel="manifest"]').href,
      );
      await image.decode();
      return image.naturalWidth + "x" + image.naturalHeight;
    }, icon.src);
    if (icon.sizes !== "any") assert.equal(dimensions, icon.sizes, icon.src);
  }
  return { header, decodedIcons: icons.map((icon) => icon.src) };
}

// Pause only the test request. A fast local response can otherwise replace
// the splash before the browser decodes it.
export async function checkStartup(page, url, roles) {
  const { promise, resolve } = Promise.withResolvers();
  await page.route(
    "**/artists.json",
    async (route) => {
      await promise;
      await route.continue();
    },
    { times: 1 },
  );
  const splash = page.locator("main .splash");
  let path = null;
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const status = page.locator('main[aria-busy="true"] [role="status"]');
    await status.waitFor();
    assert.equal(await status.innerText(), "Loading the archive…");
    if (
      roles.includes("splash") &&
      (await page.evaluate(() => matchMedia("(forced-colors: active)").matches))
    ) {
      assert.equal(await splash.isVisible(), false);
    } else if (roles.includes("splash")) {
      await splash.waitFor();
      assert.equal(await splash.getAttribute("alt"), "");
      path = await splash.evaluate(async (el) => {
        await el.decode();
        return new URL(el.currentSrc).pathname;
      });
      assert.equal(path, "/brand/splash.webp");
    } else assert.equal(await splash.count(), 0);
    assert.ok(
      await status.evaluate(
        (el) =>
          document.documentElement.scrollWidth <= innerWidth &&
          el.getBoundingClientRect().bottom <= innerHeight,
      ),
      "Loading message outside viewport",
    );
  } finally {
    resolve();
  }
  await page.waitForSelector("article");
  assert.equal(
    await page.locator("main[aria-busy], main .loading, main .splash").count(),
    0,
  );
  return path;
}
