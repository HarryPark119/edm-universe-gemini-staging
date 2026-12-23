// Only wire a provider after reviewing its display terms. No live feeds are configured.
const providers = { shows: null, festivals: null };

function eventTime(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    )
  )
    throw Error("Invalid event timestamp");
  // Date.parse silently rolls impossible dates such as February 30 into March.
  // Validate the venue's calendar day before converting its offset to UTC.
  const day = value.slice(0, 10);
  const localDay = new Date(day + "T00:00:00Z");
  const instant = Date.parse(value);
  if (!Number.isFinite(instant) || localDay.toISOString().slice(0, 10) !== day)
    throw Error("Invalid event timestamp");
  return instant;
}

async function requestRows(provider, artistId, timeoutMs) {
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(Error("Event provider timed out"));
        controller.abort();
      }, timeoutMs);
    });
    const rows = await Promise.race([
      provider(artistId, controller.signal),
      deadline,
    ]);
    if (!Array.isArray(rows)) throw Error("Invalid event response");
    return rows;
  } finally {
    clearTimeout(timer);
  }
}

export async function upcomingShows(
  artistId,
  provider = providers.shows,
  now = Date.now(),
  timeoutMs = 8000,
) {
  if (!provider) return null;
  const rows = await requestRows(provider, artistId, timeoutMs);
  return rows
    .filter(
      (row) => row.artist_id === artistId && eventTime(row.starts_at) > now,
    )
    .map((row) => listing(row.venue, row.city, row.starts_at))
    .sort(byDate);
}

export async function festivalLineups(
  artistId,
  provider = providers.festivals,
  now = Date.now(),
  timeoutMs = 8000,
) {
  if (!provider) return null;
  const rows = await requestRows(provider, artistId, timeoutMs);
  return rows
    .filter(
      (row) =>
        Array.isArray(row.artist_ids) &&
        row.artist_ids.includes(artistId) &&
        eventTime(row.ends_at) > now,
    )
    .map((row) => {
      if (eventTime(row.starts_at) >= eventTime(row.ends_at))
        throw Error("Invalid festival interval");
      return listing(row.festival, row.city, row.starts_at);
    })
    .sort(byDate);
}

function listing(name, city, start) {
  if ([name, city].some((value) => typeof value !== "string" || !value.trim()))
    throw Error("Incomplete event");
  return { name, city, start };
}
const byDate = (a, b) => Date.parse(a.start) - Date.parse(b.start);

async function render(target, load, artistId, unavailable, empty) {
  try {
    const events = await load(artistId);
    if (!events || !events.length) {
      target.textContent = events ? empty : unavailable;
      return;
    }
    const list = document.createElement("ul");
    for (const { name, city, start } of events) {
      const item = document.createElement("li");
      const date = document.createElement("time");
      date.dateTime = start;
      date.textContent = start.slice(0, 10);
      item.append(date, " · " + name + " · " + city);
      list.append(item);
    }
    target.replaceChildren(list);
  } catch {
    target.textContent = unavailable;
  }
}

export function renderEvents(root, artistId, feeds = providers) {
  // Capture nodes before awaiting either feed so a late response cannot update another profile.
  return Promise.all([
    render(
      root.querySelector("#shows"),
      (id) => upcomingShows(id, feeds.shows),
      artistId,
      "Show dates unavailable.",
      "No upcoming shows listed.",
    ),
    render(
      root.querySelector("#festivals"),
      (id) => festivalLineups(id, feeds.festivals),
      artistId,
      "Festival lineups unavailable.",
      "No festival appearances listed.",
    ),
  ]);
}
