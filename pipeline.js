import { buildBrand } from "./brand.js";
import { classify, taxonomyVersion } from "./src/genres.js";
import {
  readFileSync,
  readdirSync,
  unlinkSync,
  existsSync,
  writeFileSync,
  renameSync,
  copyFileSync,
  mkdirSync,
} from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import Ajv from "ajv";
import formats from "ajv-formats";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const catalog = "content/catalog.json";
const schema = read("content/archive-v1.schema.json");
const ajv = formats(new Ajv({ allErrors: true }));
const ready = ajv.compile(schema);
const fixtureSchema = structuredClone(schema);
fixtureSchema.properties.artists.items.properties.status.const = "SAMPLE";
const sample = ajv.compile(fixtureSchema);
function unique(ids) {
  if (new Set(ids).size !== ids.length)
    throw Error("Duplicate ID: " + ids.join(", "));
}
export function validate(data, demo = false) {
  const check = demo ? sample : ready;
  if (!check(data)) throw Error(ajv.errorsText(check.errors));
  unique(data.artists.map((a) => a.artist_id));
  for (const a of data.artists) {
    if (!demo && a.artist_id.startsWith("sample-"))
      throw Error("Reserved sample ID");
    unique(a.tracks.map((t) => t.track_id));
    if (a.related.includes(a.artist_id))
      throw Error("Self reference: " + a.artist_id);
    if (a.timeline.some((e, i) => i && e.year < a.timeline[i - 1].year))
      throw Error("Timeline out of order");
    for (const asset of a.assets ?? []) {
      if (asset.rights !== "verified") continue;
      if (
        !asset.credit ||
        !asset.license ||
        !asset.alt ||
        !asset.sha256 ||
        !asset.placements?.length
      )
        throw Error("Incomplete artwork clearance");
      if (
        asset.placements.includes("track") &&
        !a.tracks.some((t) => t.track_id === asset.track_id)
      )
        throw Error("Unknown artwork track");
    }
    for (const { url } of [
      ...a.sources,
      ...(a.assets ?? []).map((x) => ({ url: x.source })),
      ...a.tracks,
      ...(a.required_notices ?? []),
    ]) {
      if (url) {
        const u = new URL(url);
        if (
          u.username ||
          u.password ||
          (!demo && /(^|\.)example\.(com|net|org)$/.test(u.hostname))
        )
          throw Error("Invalid reference URL");
      }
    }
  }
  return data;
}
export function merge(current, batch) {
  const map = new Map(validate(current).artists.map((a) => [a.artist_id, a]));
  for (const a of validate(batch).artists) {
    const old = map.get(a.artist_id);
    if (
      old &&
      (old.revision > a.revision ||
        (old.revision === a.revision && !isDeepStrictEqual(old, a)))
    )
      throw Error("Stale or conflicting revision: " + a.artist_id);
    map.set(a.artist_id, a);
  }
  return validate({ schema_version: 1, artists: [...map.values()] });
}
// Keep the complete editorial record in the catalog. Only ship reader fields.
function prose(text) {
  return text
    .replace(/[ \t]*\[(?:\d+(?:\s*[,–-]\s*\d+)*|\^[\w-]+)\](?!\()/g, "")
    .trim();
}
function artwork(a, output) {
  const result = [];
  for (const asset of a.assets ?? []) {
    if (asset.rights !== "verified") continue;
    const { sha256, kind, alt, credit, placements, track_id } = asset;
    const file = sha256 + ".webp";
    const path = "content/assets/" + file;
    if (!existsSync(path)) {
      console.warn("Missing artwork, using fallback", file);
      continue;
    }
    const bytes = readFileSync(path);
    if (
      createHash("sha256").update(bytes).digest("hex") !== sha256 ||
      bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WEBP"
    )
      throw Error("Invalid artwork: " + file);
    if (output) writeFileSync(output + "/" + file, bytes);
    result.push({
      src: "art/" + file,
      kind,
      alt,
      credit,
      placements,
      ...(track_id ? { track_id } : {}),
    });
  }
  return result;
}
// A reader edit may change prose only. Preserve the exact archive revision for replays.
export function editorialCopy(record, edition) {
  if (edition.revision !== record.revision)
    throw Error("Review editorial revision for " + record.artist_id);
  const events = edition.timeline_events;
  if (
    events !== undefined &&
    (!Array.isArray(events) || events.length !== record.timeline.length)
  )
    throw Error("Review editorial timeline for " + record.artist_id);
  const notes = edition.track_notes;
  if (
    !notes ||
    Object.keys(notes).length !== record.tracks.length ||
    record.tracks.some((t) => !Object.hasOwn(notes, t.track_id))
  )
    throw Error("Review editorial track IDs");
  const artist = {
    ...record,
    summary: edition.summary,
    timeline: events
      ? record.timeline.map((item, i) => ({ ...item, event: events[i] }))
      : record.timeline,
    deep_dive: edition.deep_dive,
    tracks: record.tracks.map((t) => ({ ...t, reason: notes[t.track_id] })),
  };
  validate({ schema_version: 1, artists: [artist] });
  return artist;
}
export function readerArtist(a, output) {
  const path = "content/editorial/" + a.artist_id + ".json";
  if (a.status === "APP_READY" && existsSync(path))
    a = editorialCopy(a, read(path));
  return {
    assets: artwork(a, output),
    artist_id: a.artist_id,
    name: a.name,
    aliases: a.aliases,
    origin: a.origin,
    genres: a.genres,
    related: a.related,
    summary: prose(a.summary),
    deep_dive: a.deep_dive.map(({ heading, body }) => ({
      heading: prose(heading),
      body: prose(body),
    })),
    tracks: a.tracks.map((t) => ({ ...t, reason: prose(t.reason) })),
    timeline: a.timeline.map((t) => ({ ...t, event: prose(t.event) })),
    required_notices: a.required_notices ?? [],
  };
}
export async function build(data, demo, dir = demo ? "work/demo" : "dist") {
  const output = dir + "/art";
  mkdirSync(output, { recursive: true });
  const readers = data.artists.map((a) => readerArtist(a, output));
  const active = new Set(readers.flatMap((a) => a.assets.map((x) => x.src)));
  for (const file of readdirSync(output)) {
    if (/^[a-f0-9]{64}\.webp$/.test(file) && !active.has("art/" + file))
      unlinkSync(output + "/" + file);
  }
  const shell = [
    "index.html",
    "app.js",
    "events.js",
    "genres.js",
    "style.css",
    "icon.svg",
    "manifest.webmanifest",
  ];
  for (const file of shell)
    copyFileSync("src/" + file, dir + "/" + file);
  await buildBrand(dir, demo);
  const font = "node_modules/@fontsource-variable/space-grotesk/";
  copyFileSync(
    font + "files/space-grotesk-latin-wght-normal.woff2",
    dir + "/space.woff2",
  );
  copyFileSync(font + "LICENSE", dir + "/font-license.txt");
  writeFileSync(
    dir + "/artists.json",
    JSON.stringify({
      schema_version: data.schema_version,
      artists: readers,
      demo,
    }),
  );
  if (!demo) {
    const files = [...shell, "space.woff2", "font-license.txt", "artists.json"];
    const digests = Object.fromEntries(files.map((file) => [
      file, "sha256-" + createHash("sha256").update(readFileSync(dir + "/" + file)).digest("base64"),
    ]));
    const worker = readFileSync("src/offline-worker.js", "utf8");
    const manifest = JSON.stringify(digests);
    const id = createHash("sha256").update(manifest).update(worker).digest("hex");
    writeFileSync(dir + "/offline-worker.js",
      `const BUILD_ID = "${id}", DIGESTS = ${manifest};\n` + worker);
  }
}
if (import.meta.main) {
  const [command, ...files] = process.argv.slice(2);
  const demo = command === "demo";
  let data = validate(read(demo ? "test/fixtures.json" : catalog), demo);
  if (command === "import") {
    if (!files.length) throw Error("Supply an archive JSON file");
    const next = files.reduce(
      (current, file) => merge(current, read(file)),
      data,
    );
    if (!isDeepStrictEqual(next, data)) {
      writeFileSync(catalog + ".tmp", JSON.stringify(next, null, 2) + "\n");
      renameSync(catalog + ".tmp", catalog);
    }
    data = next;
    const report = {
      last_success: new Date().toISOString(),
      files: files.length,
      artists: data.artists.length,
    };
    writeFileSync(
      "content/last-import.json",
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(report);
  } else if (demo || command === "build") await build(data, demo);
  else if (command !== "validate") throw Error("Unknown command");
  for (const artist of data.artists) {
    const { review } = classify(artist.genres);
    if (review.length)
      console.warn(
        JSON.stringify({
          taxonomyVersion,
          artist_id: artist.artist_id,
          genre_review: review,
        }),
      );
  }
  console.log(
    data.artists.length,
    demo ? "fictional samples" : "APP_READY artists",
  );
}
