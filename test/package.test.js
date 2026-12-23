import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "../pipeline.js";
import { packagePreview } from "../package-preview.js";
import catalog from "../content/catalog.json" with { type: "json" };

test("private ZIP excludes stray assets and survives a stale build", async () => {
  mkdirSync("work", { recursive: true });
  const root = mkdtempSync("work/package-");
  const dest = root + "/alpha.zip";
  const dist = root + "/dist";
  await build(catalog, false, dist);
  mkdirSync(dist + "/brand", { recursive: true });
  writeFileSync(dist + "/brand/withdrawn.webp", "unreviewed");
  writeFileSync(dist + "/review.json", "private");
  await packagePreview(dest, dist);
  const names = execFileSync("python3", ["-m", "zipfile", "-l", dest], {
    encoding: "utf8",
  });
  assert.doesNotMatch(names, /withdrawn|review.json/);
  assert.match(names, /START-HERE.txt/);
  const guide = execFileSync("python3", [
    "-c", "import sys,zipfile; print(zipfile.ZipFile(sys.argv[1]).read('START-HERE.txt').decode())", dest,
  ], { encoding: "utf8" });
  const tracks = catalog.artists.flatMap((artist) => artist.tracks);
  assert.ok(guide.includes(`${catalog.artists.length} profiles and ${tracks.length} recommendations`));
  assert.ok(guide.includes(`${tracks.filter((t) => t.url).length} tracks have external listening links`));
  const first = readFileSync(dest);
  await packagePreview(dest, dist);
  assert.deepEqual(readFileSync(dest), first);
  writeFileSync(dist + "/artists.json", "stale");
  await assert.rejects(packagePreview(dest, dist), /Command failed/);
  assert.deepEqual(readFileSync(dest), first);
});
