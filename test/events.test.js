import test from "node:test";
import assert from "node:assert/strict";
import { upcomingShows, festivalLineups, renderEvents } from "../src/events.js";

const now = Date.parse("2030-06-01T00:00:00Z");
const id = "sample-0";
const show = {
  artist_id: id,
  venue: "Fictional Hall",
  city: "Sample City",
  starts_at: "2030-06-02T12:00:00-07:00",
};
const festival = {
  artist_ids: [id, "sample-1"],
  festival: "Fictional Festival",
  city: "Sample City",
  starts_at: "2030-05-30T12:00:00Z",
  ends_at: "2030-06-03T00:00:00Z",
};

test("unconfigured providers are distinct from a confirmed empty schedule", async () => {
  for (const load of [upcomingShows, festivalLineups]) {
    assert.equal(await load(id), null);
    assert.deepEqual(await load(id, async () => [], now), []);
  }
});
test("sample shows match exact artist IDs and sort future dates by instant", async () => {
  const first = {
    ...show,
    venue: "Sample Club",
    starts_at: "2030-06-02T16:00:00Z",
  };
  const results = await upcomingShows(
    id,
    async (requested) => {
      assert.equal(requested, id);
      return [
        show,
        { ...show, artist_id: "sample-01" },
        first,
        { ...show, starts_at: "2030-05-01T00:00:00Z" },
      ];
    },
    now,
  );
  assert.deepEqual(
    results.map((x) => x.name),
    [first.venue, show.venue],
  );
});
test("sample festival lineup includes ongoing events and excludes ended or unrelated ones", async () => {
  const results = await festivalLineups(
    id,
    async () => [
      festival,
      { ...festival, ends_at: "2030-06-01T00:00:00Z" },
      { ...festival, artist_ids: ["sample-01"] },
    ],
    now,
  );
  assert.deepEqual(results, [
    { name: festival.festival, city: festival.city, start: festival.starts_at },
  ]);
});
test("malformed sample schedule data fails closed", async () => {
  await assert.rejects(
    upcomingShows(id, async () => [{ ...show, starts_at: "2030-06-02" }], now),
  );
  await assert.rejects(
    festivalLineups(
      id,
      async () => [{ ...festival, starts_at: festival.ends_at }],
      now,
    ),
  );
});

test("sample schedules reject rolled dates and honor leap years and venue offsets", async () => {
  const at = (starts_at) =>
    upcomingShows(id, async () => [{ ...show, starts_at }], 0);
  for (const date of [
    "2030-02-29T12:00Z",
    "2032-02-30T00:00Z",
    "2030-04-31T12:00Z",
    "2030-01-01T24:00Z",
    "2030-05-01T12:00+24:00",
  ]) {
    await assert.rejects(at(date), /Invalid event timestamp/);
  }
  const start = "2032-02-29T00:15:00+14:00";
  assert.equal((await at(start))[0].start, start);
});

test("sample feeds exclude exact start and end boundaries across offsets", async () => {
  const boundary = "2030-05-31T17:00:00-07:00";
  assert.deepEqual(
    await upcomingShows(
      id,
      async () => [{ ...show, starts_at: boundary }],
      now,
    ),
    [],
  );
  assert.deepEqual(
    await festivalLineups(
      id,
      async () => [{ ...festival, ends_at: boundary }],
      now,
    ),
    [],
  );
});

test("each feed has an independent deadline even when its provider ignores abort", async () => {
  for (const load of [upcomingShows, festivalLineups]) {
    let signal;
    await assert.rejects(
      load(
        id,
        (_, s) => {
          signal = s;
          return new Promise(() => {});
        },
        now,
        10,
      ),
      /timed out/,
    );
    assert.equal(signal.aborted, true);
    await assert.rejects(
      load(id, async () => ({}), now),
      /Invalid event response/,
    );
  }
});

test("a failed show lookup leaves a successful empty festival response intact and vice versa", async () => {
  const targets = { "#shows": {}, "#festivals": {} };
  const root = { querySelector: (key) => targets[key] };
  const fail = async () => {
    throw Error("Sample provider unavailable");
  };
  const empty = async () => [];
  await renderEvents(root, id, { shows: fail, festivals: empty });
  assert.equal(targets["#shows"].textContent, "Show dates unavailable.");
  assert.equal(
    targets["#festivals"].textContent,
    "No festival appearances listed.",
  );
  await renderEvents(root, id, { shows: empty, festivals: fail });
  assert.equal(targets["#shows"].textContent, "No upcoming shows listed.");
  assert.equal(
    targets["#festivals"].textContent,
    "Festival lineups unavailable.",
  );
});
