import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { merge, validate } from "./pipeline.js";

// Archive milestones can arrive in append order. Keep equal-year order intact.
function chronologicalExport(raw) {
  try {
    return validate(raw);
  } catch (error) {
    if (error.message !== "Timeline out of order") throw error;
    const copy = structuredClone(raw);
    for (const artist of copy.artists)
      artist.timeline.sort((a, b) => a.year - b.year);
    return validate(copy);
  }
}

export function selectExports(index, catalog, readExport) {
  if (index.schema_version !== 1 || !Array.isArray(index.artists))
    throw Error("Unsupported research index");
  const existing = new Map(
    validate(catalog).artists.map((a) => [a.artist_id, a]),
  );
  const seen = new Set(),
    pending = [];
  for (const entry of index.artists) {
    const { artist_id: id, revision, status } = entry;
    if (
      typeof id !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{0,95}$/.test(id) ||
      seen.has(id)
    )
      throw Error("Invalid or duplicate index ID: " + id);
    seen.add(id);
    if (status !== "APP_READY") continue;
    if (!Number.isSafeInteger(revision) || revision < 1)
      throw Error("Invalid revision: " + id);
    const old = existing.get(id);
    if (old && old.revision > revision)
      throw Error("Stale research revision: " + id);
    let batch;

try {
  batch = chronologicalExport(
    readExport("research/exports/" + id + ".json")
  );
} catch (error) {
  if (error.message !== "Incomplete artwork clearance") {
    throw error;
  }

  console.warn(
    `[ARTWORK HOLD] ${id}: ${error.message}`
  );

  continue;
}
    const [artist] = batch.artists;
    if (
      batch.artists.length !== 1 ||
      artist.artist_id !== id ||
      artist.revision !== revision
    )
      throw Error("Index and export disagree: " + id);
    // Reject changed content under an existing revision before skipping repeats.
    merge(catalog, batch);
    if (!old || old.revision < revision) pending.push(artist);
  }
  return validate({ schema_version: 1, artists: pending });
}

if (import.meta.main) {
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }).trim();
  const commit = git(
    "rev-parse",
    "--verify",
    "refs/remotes/origin/research/artist-archive^{commit}",
  );
  const read = (path) => JSON.parse(git("show", commit + ":" + path));
  const index = read("research/progress/index.json");
  const batch = selectExports(
    index,
    JSON.parse(readFileSync("content/catalog.json", "utf8")),
    read,
  );
  const report = {
    commit,
    indexed: index.artists.length,
    ready: index.artists.filter((a) => a.status === "APP_READY").length,
    changes: batch.artists.map(({ artist_id, revision }) => ({
      artist_id,
      revision,
    })),
  };
  if (batch.artists.length) {
    mkdirSync("work/inbox", { recursive: true });
    report.file =
      mkdtempSync("work/inbox/" + commit.slice(0, 12) + "-") + "/batch.json";
    writeFileSync(report.file, JSON.stringify(batch, null, 2) + "\n", {
      flag: "wx",
    });
  }
  console.log(JSON.stringify(report, null, 2));
}
