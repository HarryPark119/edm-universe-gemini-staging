import test from "node:test";
import assert from "node:assert/strict";
import { validate, merge, readerArtist, editorialCopy } from "../pipeline.js";
import fixtures from "./fixtures.json" with { type: "json" };
const empty = { schema_version: 1, artists: [] };
function batch() {
  const a = structuredClone(fixtures.artists[0]);
  return {
    ...empty,
    artists: [
      {
        ...a,
        status: "APP_READY",
        artist_id: "test",
        sources: [{ title: "Test", url: "https://archive.invalid/" }],
      },
    ],
  };
}
test("fixture isolation", () => {
  validate(fixtures, true);
  assert.throws(() => validate(fixtures));
  assert.throws(() =>
    validate({
      ...empty,
      artists: [{ ...fixtures.artists[0], status: "APP_READY" }],
    }),
  );
});
test("incremental imports preserve unchanged artists and repeat safely", () => {
  const first = merge(empty, batch());
  assert.deepEqual(merge(first, batch()), first);
  const update = batch();
  update.artists[0].revision++;
  update.artists.push({ ...batch().artists[0], artist_id: "second" });
  const next = merge(first, update);
  assert.equal(next.artists.length, 2);
  assert.throws(() => merge(next, first), /Stale/);
  const conflict = batch();
  conflict.artists[0].name = "changed";
  assert.throws(() => merge(first, conflict), /conflicting/);
  assert.deepEqual(first, batch());
});
for (const [name, change] of Object.entries({
  "missing sources": (a) => (a.sources = []),
  "unsafe track link": (a) => (a.tracks[0].url = "javascript:alert(1)"),
  "unverified record": (a) => (a.status = "DRAFT"),
  "invalid language": (a) => (a.language = "fr"),
  "duplicate track": (a) => a.tracks.push({ ...a.tracks[0], title: "Other" }),
  "blank prose": (a) => (a.deep_dive[0].body = " "),
  "self reference": (a) => (a.related = [a.artist_id]),
  "timeline reversed": (a) => a.timeline.reverse(),
}))
  test(name, () => {
    const data = batch();
    change(data.artists[0]);
    assert.throws(() => merge(empty, data));
  });
test("unknown version and duplicate artists", () => {
  const data = batch();
  assert.throws(() => validate({ ...data, schema_version: 2 }));
  data.artists.push({ ...data.artists[0], revision: 2 });
  assert.throws(() => validate(data));
});

import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
test("CLI validates entire batch before replacing catalog or recording success", () => {
  mkdirSync("work", { recursive: true });
  const cwd = mkdtempSync("work/import-");
  mkdirSync(cwd + "/content");
  copyFileSync(
    "content/archive-v1.schema.json",
    cwd + "/content/archive-v1.schema.json",
  );
  const write = (name, data) =>
    writeFileSync(cwd + "/" + name, JSON.stringify(data));
  const run = (...args) =>
    execFileSync(
      process.execPath,
      [resolve("pipeline.js"), "import", ...args],
      { cwd, stdio: "pipe" },
    );
  write("content/catalog.json", empty);
  write("first.json", batch());
  run("first.json");
  const snapshot = () =>
    ["catalog", "last-import"].map((f) =>
      readFileSync(cwd + "/content/" + f + ".json", "utf8"),
    );
  const before = snapshot();
  assert.deepEqual(JSON.parse(before[0]), batch());
  const next = batch();
  next.artists[0].revision++;
  write("next.json", next);
  write("invalid.json", fixtures);
  assert.throws(() => run("next.json", "invalid.json"));
  assert.deepEqual(snapshot(), before);
});
test("reader data keeps credits while editorial evidence stays internal", () => {
  const data = batch();
  const a = data.artists[0];
  Object.assign(a, {
    verification_records: [{ review: "internal" }],
    licensing: [{ terms: "internal" }],
    citations: [{ chapter: 1, source: 0 }],
    required_notices: [{ text: "Photo [1] © Artist" }],
  });
  a.deep_dive[0].body = "The first beat [1, 2] lands.[^note]";
  const original = structuredClone(data);
  const record = merge(empty, data).artists[0];
  const visible = readerArtist(record);
  assert.deepEqual(record, original.artists[0]);
  assert.equal(visible.deep_dive[0].body, "The first beat lands.");
  assert.deepEqual(visible.required_notices, a.required_notices);
  for (const k of ["sources", "verification_records", "licensing", "citations"])
    assert.ok(!(k in visible));
  a.required_notices[0].url = "javascript:alert(1)";
  assert.throws(() => validate(data));
});

import { createHash } from "node:crypto";
import { symlinkSync, existsSync } from "node:fs";
test("artwork approval is independent of the artist and scoped to permitted uses", () => {
  const data = batch(),
    a = data.artists[0];
  const asset = {
    version: 1,
    source: "https://archive.invalid/photo",
    kind: "portrait",
    rights: "pending",
    fallback: "abstract",
  };
  a.assets = [asset];
  assert.deepEqual(readerArtist(validate(data).artists[0]).assets, []);
  asset.rights = "verified";
  assert.throws(() => validate(data), /clearance/);
  Object.assign(asset, {
    credit: "Photo credit",
    license: "editorial only",
    alt: "Portrait",
    sha256: "0".repeat(64),
    placements: ["track"],
  });
  assert.throws(() => validate(data), /Unknown artwork track/);
  asset.placements = ["hero"];
  asset.sha256 = "../image";
  assert.throws(() => validate(data));
});
test("build checks artwork digest, keeps evidence private and removes revoked files", () => {
  mkdirSync("work", { recursive: true });
  const cwd = mkdtempSync("work/media-");
  mkdirSync(cwd + "/content/assets", { recursive: true });
  for (const path of ["src", "node_modules", "content/archive-v1.schema.json"])
    symlinkSync(resolve(path), cwd + "/" + path);
  const bytes = Buffer.from(
    "UklGRjgAAABXRUJQVlA4ICwAAADQAQCdASoMAAwAAgA0JaACdLoB+AADsAD+9j/f/jduMN+C7/zNExzH8QAAAA==",
    "base64",
  );
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const data = batch(),
    a = data.artists[0];
  const asset = {
    version: 1,
    source: "https://archive.invalid/photo",
    kind: "portrait",
    rights: "verified",
    fallback: "abstract",
    credit: "Photo credit",
    license: "editorial only",
    alt: "Portrait",
    sha256,
    placements: ["card"],
  };
  a.assets = [asset];
  const build = () => {
    writeFileSync(cwd + "/content/catalog.json", JSON.stringify(data));
    execFileSync(process.execPath, [resolve("pipeline.js"), "build"], {
      cwd,
      stdio: "pipe",
    });
    return JSON.parse(readFileSync(cwd + "/dist/artists.json")).artists[0]
      .assets;
  };
  assert.deepEqual(build(), []);
  const path = cwd + "/content/assets/" + sha256 + ".webp";
  writeFileSync(path, "wrong");
  assert.throws(build);
  writeFileSync(path, bytes);
  const [image] = build();
  assert.deepEqual(image, {
    src: "art/" + sha256 + ".webp",
    kind: "portrait",
    credit: "Photo credit",
    alt: "Portrait",
    placements: ["card"],
  });
  assert.deepEqual(readFileSync(cwd + "/dist/" + image.src), bytes);
  asset.rights = "denied";
  assert.deepEqual(build(), []);
  assert.ok(!existsSync(cwd + "/dist/" + image.src));
  assert.ok(existsSync(path));
});

import { selectExports } from "../research-inbox.js";
test("research staging ignores drafts and validates the canonical path and revision", () => {
  const entry = {
    artist_id: "test",
    revision: 1,
    status: "APP_READY",
    export: "other.json",
  };
  const index = {
    schema_version: 1,
    artists: [{ artist_id: "draft", status: "DEEP_DIVE_DRAFT" }, entry],
  };
  const incoming = batch();
  incoming.artists[0].verification_records = [{ review: "checked" }];
  const read = (path) => {
    assert.equal(path, "research/exports/test.json");
    return incoming;
  };
  assert.deepEqual(selectExports(index, empty, read), incoming);
  assert.deepEqual(selectExports(index, incoming, read), empty);
  const newer = structuredClone(incoming);
  newer.artists[0].revision = 2;
  assert.throws(() => selectExports(index, newer, read), /Stale/);
  entry.revision = 2;
  assert.throws(() => selectExports(index, empty, read), /disagree/);
  assert.deepEqual(
    selectExports(index, incoming, () => newer),
    newer,
  );
});
test("research staging rejects conflicting, mismatched, duplicate and sample records", () => {
  const entry = { artist_id: "test", revision: 1, status: "APP_READY" };
  const index = { schema_version: 1, artists: [entry] };
  const incoming = batch();
  incoming.artists[0].name = "Conflicting edit";
  assert.throws(
    () => selectExports(index, batch(), () => incoming),
    /conflicting/,
  );
  assert.throws(() => selectExports(index, empty, () => fixtures));
  incoming.artists[0].artist_id = "other";
  assert.throws(() => selectExports(index, empty, () => incoming), /disagree/);
  index.artists.push(entry);
  assert.throws(() => selectExports(index, empty, batch), /duplicate/);
  entry.artist_id = "../drafts/test";
  assert.throws(() => selectExports(index, empty, batch), /Invalid/);
});

test("reader editions cannot replace archive evidence, rights or track identity", () => {
  const a = batch().artists[0];
  a.required_notices = [{ text: "Required credit" }];
  const original = structuredClone(a);
  const edition = {
    revision: a.revision,
    summary: "Reader introduction",
    timeline_events: a.timeline.map((_, i) => "Edited milestone " + i),
    deep_dive: a.deep_dive,
    track_notes: { [a.tracks[0].track_id]: "Listening note" },
    sources: [],
    required_notices: [],
  };
  const edited = editorialCopy(a, edition);
  assert.deepEqual(a, original);
  assert.deepEqual(
    edited.timeline,
    original.timeline.map((item, i) => ({
      ...item,
      event: "Edited milestone " + i,
    })),
  );
  assert.throws(
    () => editorialCopy(a, { ...edition, timeline_events: [] }),
    /timeline/,
  );
  assert.deepEqual(edited.required_notices, a.required_notices);
  assert.deepEqual(edited.sources, a.sources);
  assert.equal(edited.tracks[0].reason, "Listening note");
  assert.throws(
    () => editorialCopy(a, { ...edition, revision: 99 }),
    /revision/,
  );
  assert.throws(
    () => editorialCopy(a, { ...edition, track_notes: { unknown: "note" } }),
    /IDs/,
  );
  assert.throws(() => editorialCopy(a, { ...edition, summary: " " }));
});

test("staging orders milestones without changing the export or bypassing validation", () => {
  const raw = batch();
  const artist = raw.artists[0];
  artist.timeline = [2026, 2025, 2026, 2025].map((year, i) => ({
    year, event: "Milestone " + i,
  }));
  const original = structuredClone(raw);
  const index = { schema_version: 1, artists: [artist] };
  assert.throws(() => validate(raw), /Timeline out of order/);
  const staged = selectExports(index, empty, () => raw);
  assert.deepEqual(raw, original);
  assert.deepEqual(staged.artists[0].timeline, [1, 3, 0, 2].map(i => artist.timeline[i]));
  assert.deepEqual(selectExports(index, staged, () => raw), empty);
  artist.sources[0].url = "https://example.com/";
  assert.throws(() => selectExports(index, empty, () => raw), /Invalid reference URL/);
});
