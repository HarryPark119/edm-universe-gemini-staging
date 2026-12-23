import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  copyFileSync,
} from "node:fs";
import { prepareBrand } from "../prepare-brand.js";
import { buildBrand, verifyDerivative } from "../brand.js";
import inventory from "../content/brand/inventory.json" with { type: "json" };

test("brand review pins private originals and outputs, with no demo leakage", async () => {
  mkdirSync("work", { recursive: true });
  const root = mkdtempSync("work/brand-");
  for (const dir of ["web", "originals", "out"]) mkdirSync(root + "/" + dir);
  const out = root + "/out";
  const reset = () => copyFileSync("src/index.html", out + "/index.html");
  reset();
  const bytes = Buffer.from(
    "UklGRjgAAABXRUJQVlA4ICwAAADQAQCdASoMAAwAAgA0JaACdLoB+AADsAD+9j/f/jduMN+C7/zNExzH8QAAAA==",
    "base64",
  );
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const role = {
    original: "test.webp",
    sha256,
    libraryId: inventory.hero[0],
    rights: "pending",
    files: {},
  };
  const save = () =>
    writeFileSync(
      root + "/review.json",
      JSON.stringify({ version: 1, assets: { hero: role } }),
    );
  writeFileSync(root + "/originals/test.webp", bytes);
  const dir = await prepareBrand("hero", "test.webp", root);
  const pending = JSON.parse(readFileSync(dir + "/pending.json", "utf8")).assets
    .hero;
  assert.equal(pending.rights, "pending");
  assert.equal(pending.sha256, sha256);
  assert.deepEqual(readFileSync(root + "/originals/test.webp"), bytes);
  role.files = pending.files;
  for (const file of Object.keys(role.files))
    copyFileSync(dir + "/" + file, root + "/web/" + file);
  await assert.rejects(verifyDerivative("hero-640.webp", bytes), /dimensions/);
  await assert.rejects(
    verifyDerivative("transparent.webp", bytes),
    /transparency/,
  );
  await assert.rejects(verifyDerivative("mono.webp", bytes.subarray(0, 24)));
  await assert.rejects(prepareBrand("mono", "../test.webp", root), /basename/);
  const icons = await prepareBrand("galaxy", "test.webp", root);
  for (const size of [192, 512]) {
    const name = "icon-" + size + ".png";
    await verifyDerivative(name, readFileSync(icons + "/" + name));
  }
  save();
  await assert.rejects(() => buildBrand(out, false, root), /Unreviewed/);
  role.rights = "private-alpha";
  save();
  await buildBrand(out, false, root);
  const html = readFileSync(out + "/index.html", "utf8");
  assert.match(html, /data-brand="hero"/);
  assert.ok(!html.includes(role.libraryId));
  assert.ok(existsSync(out + "/brand/hero-640.webp"));
  writeFileSync(root + "/web/hero-1440.webp", "changed");
  await assert.rejects(() => buildBrand(out, false, root), /digest mismatch/);
  reset();
  await buildBrand(out, true, root);
  assert.ok(!existsSync(out + "/brand/hero-640.webp"));
  assert.ok(!readFileSync(out + "/index.html", "utf8").includes("data-brand"));
});
