import test from "node:test";
import assert from "node:assert/strict";
import { classify, genreIndex, taxonomyVersion } from "../src/genres.js";
import catalog from "../content/catalog.json" with { type: "json" };
import demo from "./fixtures.json" with { type: "json" };

test("v10 umbrella aliases and descriptive tags never imply a narrow genre", () => {
  assert.equal(taxonomyVersion, 10);
  const raw = [
    "EDM",
    "Electronic",
    "Electronic Dance Music",
    "dance / electronic",
    "E.D.M.",
    "E.D.M",
    "E D M",
    "EDM (Electronic Dance Music)",
    "Dance and Electronic",
    "Electronic and Dance",
    "Electronic music",
  ];
  const result = classify(raw);
  assert.deepEqual(result.labels, []);
  assert.equal(result.facets.size, 0);
  assert.deepEqual(result.review, []);
  const dnb = classify([" DnB ", "Drum & Bass", "drum-and-bass", "D&B"]);
  assert.deepEqual(dnb.labels, ["Drum & Bass"]);
  assert.deepEqual([...classify(["Heavy bass"]).facets.keys()], ["bass"]);
  for (const tag of ["Melodic bass", "Folk bass", "Bass house", "Future bass"])
    assert.ok(!classify([tag]).facets.has("dubstep"));
  for (const tag of ["metal step", "Riddim dubstep", "Melodic-Dubstep"]) {
    const { facets, labels } = classify(["Dubstep", tag]);
    assert.ok(facets.has("dubstep") && facets.has("bass"));
    assert.equal(labels.length, 1);
  }
});
test("experimental bass and downtempo keep independent ancestry", () => {
  const { restore, records } = genreIndex(catalog.artists);
  const artist = records.find((a) => a.artist_id === "inzo");
  assert.deepEqual(artist.genreIds, new Set(["experimental-bass", "bass", "future-bass", "downtempo"]));
  assert.deepEqual(restore(["tag:experimental bass", "down-tempo"]), ["experimental-bass", "downtempo"]);
  assert.deepEqual([...classify(["Downtempo"]).facets.keys()], ["downtempo"]);
  assert.ok(classify(["Experimental bass"]).facets.has("bass"));
});
test("unmapped tags retain their evidence, are reviewable and acquire no parents", () => {
  const tags = ["Odd Wave", "odd-wave", "__proto__"];
  const result = classify(tags);
  assert.deepEqual(result.review, tags);
  assert.deepEqual(result.labels, ["Odd Wave", "__proto__"]);
  assert.equal(result.facets.size, 2);
  const { restore } = genreIndex([{ genres: tags }]);
  assert.deepEqual(restore(["ODD wave", "tag:odd wave", null, "Techno"]), [
    "tag:odd wave",
  ]);
});
test("verified and sample vocabularies are derived independently", () => {
  const snapshot = structuredClone(catalog);
  const { records, restore } = genreIndex(catalog.artists);
  assert.deepEqual(catalog, snapshot);
  assert.equal(records.length, catalog.artists.length);
  const has = (id, genre) =>
    records.find((a) => a.artist_id === id).genreIds.has(genre);
  for (const id of [
    "excision",
    "seven-lions",
    "trivecta",
    "william-black",
    "wooli",
    "sullivan-king",
  ])
    assert.ok(has(id, "dubstep") && has(id, "bass"), id);
  assert.ok(!has("dabin", "dubstep") && !has("excision", "house"));
  assert.deepEqual(restore("Heavy bass"), ["bass"]);
  assert.deepEqual(
    restore(["EDM", "Electronic", "Future Bass", "futurebass"]),
    ["future-bass"],
  );
  const sample = genreIndex(demo.artists);
  assert.ok(sample.available.has("techno") && !sample.available.has("dubstep"));
  assert.equal(sample.records.length, 6);
});

test("reviewed aliases migrate provisional history IDs only when present", () => {
  const { restore } = genreIndex([{ genres: ["Drum & Bass", "Techno"] }]);
  assert.deepEqual(
    restore([
      "tag:dnb",
      "tag:drum n bass",
      "Techno",
      "tag:edm",
      "tag:futurebass",
    ]),
    ["drum-and-bass", "techno"],
  );
});

test("GRiZ genres migrate without implying future bass", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const artist = records.find((a) => a.artist_id === "griz");
  assert.deepEqual(artist.genres, ["Future funk", "Electro-soul", "Dubstep"]);
  assert.deepEqual(
    restore([
      "tag:future funk",
      "tag:electro soul",
      "futurefunk",
      "electrosoul",
    ]),
    ["future-funk", "electro-soul"],
  );
  assert.deepEqual(
    [...classify(["futurefunk", "electro soul"]).facets.keys()],
    ["future-funk", "electro-soul"],
  );
  assert.ok(!artist.genreIds.has("future-bass"));
});

test("Electro house inherits House while Indie electronic stays independent", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const porter = records.find((a) => a.artist_id === "porter-robinson");
  assert.deepEqual(porter.genres, [
    "Electro house",
    "Indie electronic",
    "Electronic pop",
  ]);
  assert.ok(porter.genreIds.has("house"));
  assert.ok(!porter.genreIds.has("bass-house"));
  assert.deepEqual(
    [...classify(["Indie electronic"]).facets.keys()],
    ["indie-electronic"],
  );
  assert.deepEqual(
    restore(["tag:electro house", "electrohouse", "tag:indie electronic"]),
    ["electro-house", "indie-electronic"],
  );
});

test("Disco is independent and Calvin Harris keeps both House and Trance", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const artist = records.find((a) => a.artist_id === "calvin-harris");
  assert.deepEqual(artist.genres, [
    "Dance-pop",
    "Electro house",
    "Disco",
    "Trance",
  ]);
  assert.ok(artist.genreIds.has("house") && artist.genreIds.has("trance"));
  assert.deepEqual([...classify(["DISCO"]).facets.keys()], ["disco"]);
  assert.ok(!classify(["House", "Future funk"]).facets.has("disco"));
  assert.deepEqual(restore(["tag:disco", "Disco"]), ["disco"]);
});

test("typographic Drum & Bass aliases migrate without adding unsupported facets", () => {
  const tags = [
    "Drum ‘n’ Bass",
    "Drum’n’Bass",
    "drum'n'bass",
    "Drum n’ Bass",
    "Drum and bass music",
  ];
  const { searchGenre, restore, records } = genreIndex([{ genres: tags }]);
  assert.deepEqual(records[0].genres, ["Drum & Bass"]);
  assert.deepEqual(classify(tags).review, []);
  assert.deepEqual(restore(tags.map((tag) => "tag:" + tag)), ["drum-and-bass"]);
  for (const tag of tags) {
    assert.equal(searchGenre(tag).id, "drum-and-bass");
    assert.equal(genreIndex([{ genres: ["House"] }]).searchGenre(tag), null);
  }
  for (const text of ["-", "___", "—", " - "])
    assert.equal(searchGenre(text), null);
  assert.deepEqual(classify(["Drum’n’Bass crossover"]).review, [
    "Drum’n’Bass crossover",
  ]);
});

test("Midtempo bass inherits only Bass music and migrates provisional labels", () => {
  const index = genreIndex([{ genres: ["Mid tempo bass", "midtempo bass"] }]);
  assert.deepEqual([...index.records[0].genreIds], ["midtempo-bass", "bass"]);
  assert.deepEqual(index.restore(["tag:midtempo bass", "mid-tempo bass"]), [
    "midtempo-bass",
  ]);
  assert.deepEqual(classify(["midtempo"]).review, ["midtempo"]);
});

test("Electro stays distinct from Electronic, Electro house and Electro-soul", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const artist = records.find((a) => a.artist_id === "ninajirachi");
  assert.deepEqual(artist.genreIds, new Set(["electro", "dance-pop", "trance"]));
  assert.deepEqual(restore(["tag:electro", "Electronic"]), ["electro"]);
});

test("progressive subgenres retain separate parents and migrate saved filters", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const trio = records.find((a) => a.artist_id === "above-and-beyond");
  assert.deepEqual(trio.genres, ["Progressive trance", "Progressive house"]);
  assert.deepEqual(trio.genreIds, new Set(["trance", "progressive-trance", "house", "progressive-house"]));
  for (const family of ["house", "trance"]) {
    const tag = "progressive " + family;
    assert.deepEqual(restore("tag:" + tag), ["progressive-" + family]);
    assert.deepEqual([...classify([tag]).facets.keys()], ["progressive-" + family, family]);
  }
  assert.deepEqual(classify(["progressive"]).review, ["progressive"]);
});

test("Big room house and Progressive house share one House membership", () => {
  const { records, restore } = genreIndex(catalog.artists);
  const artist = records.find(a => a.artist_id === "martin-garrix");
  assert.deepEqual(artist.genreIds, new Set(["big-room-house", "house", "progressive-house", "dance-pop"]));
  assert.deepEqual(restore(["tag:big room house", "Bigroom House", "big-room house"]), ["big-room-house"]);
  assert.deepEqual(classify(["big room"]).review, ["big room"]);
});
