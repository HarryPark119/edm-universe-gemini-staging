// Local discovery vocabulary. Archive tags remain the source of evidence.
export const taxonomyVersion = 10;
const key = (value) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s*([&/])\s*/gu, "$1")
    .replace(/[\s_‐‑–—-]+/gu, " ")
    .trim();
const aliases = new Map();
const nodes = new Map();
function define(id, name, group, parent, other = []) {
  nodes.set(id, { id, name, group, parent });
  for (const alias of [id, name, ...other]) aliases.set(key(alias), id);
}
for (const term of [
  "EDM",
  "E.D.M.",
  "E.D.M",
  "E D M",
  "EDM (Electronic dance music)",
  "Electronic and dance",
  "Dance and electronic",
  "Electronic",
  "Electronica",
  "Electronic music",
  "Electronic dance",
  "Electronic dance music",
  "Dance music",
  "EDM/Electronic",
  "Electronic/EDM",
  "Electronic dance music (EDM)",
  "Dance",
  "EDM music",
  "Dance/Electronic",
  "Electronic/Dance",
  "Dance & Electronic",
  "Electronic & Dance",
  "All genres",
])
  aliases.set(key(term), "");
define("bass", "Bass music", "Bass", null, ["Bass", "Heavy bass"]);
define("midtempo-bass", "Midtempo bass", "Bass", "bass", ["mid tempo bass"]);
define("melodic-bass", "Melodic bass", "Bass", "bass");
define("future-bass", "Future bass", "Bass", "bass", ["futurebass"]);
define("experimental-bass", "Experimental bass", "Bass", "bass");
define("downtempo", "Downtempo", "More genres", null, ["down tempo"]);
define("trap", "Trap", "Bass", "bass", ["EDM trap"]);
define("dubstep", "Dubstep", "Dubstep", "bass");
define("melodic-dubstep", "Melodic dubstep", "Dubstep", "dubstep", [
  "melodic dub step",
]);
define("riddim", "Riddim", "Dubstep", "dubstep", ["riddim dubstep"]);
define("metalstep", "Metalstep", "Dubstep", "dubstep", ["metal step"]);
define("house", "House", "House", null, ["house music"]);
define("big-room-house", "Big room house", "House", "house", ["bigroom house"]);
define("progressive-house", "Progressive house", "House", "house");
define("electro-house", "Electro house", "House", "house", ["electrohouse"]);
define("bass-house", "Bass house", "House", "house");
define("future-funk", "Future funk", "Funk & soul", null, ["futurefunk"]);
define("electro-soul", "Electro-soul", "Funk & soul", null, ["electrosoul"]);
define("electro", "Electro", "More genres");
define("disco", "Disco", "More genres");
define("trance", "Trance", "Trance", null, ["trance music"]);
define("progressive-trance", "Progressive trance", "Trance", "trance");
define("techno", "Techno", "More genres");
define("drum-and-bass", "Drum & Bass", "More genres", null, [
  "dnb",
  "d&b",
  "drum n bass",
  "drum&bass",
  "drum 'n' bass",
  "drum ‘n’ bass",
  "drum ’n’ bass",
  "drum'n'bass",
  "drum’n’bass",
  "drum n' bass",
  "drum n’ bass",
  "drum n bass music",
  "drum and bass music",
]);
for (const [id, name, other] of [
  ["indie-electronic", "Indie electronic"],
  ["folk-bass", "Folk bass"],
  ["electronic-pop", "Electronic pop", ["electropop", "electro pop"]],
  ["alternative-pop", "Alternative pop", ["alt pop"]],
  ["dance-pop", "Dance-pop", ["dancepop"]],
  ["rock-crossover", "Rock crossover"],
])
  define(id, name, "Crossovers", null, other);

function resolve(value) {
  if (typeof value !== "string") return "";
  const normalized = key(value);
  return aliases.get(normalized) ?? (normalized ? "tag:" + normalized : "");
}
export function classify(tags) {
  const labels = new Map(),
    facets = new Map(),
    review = [];
  for (const tag of tags) {
    const id = resolve(tag);
    if (!id) continue;
    const known = nodes.get(id);
    if (!known) review.push(tag);
    if (labels.has(id)) continue;
    let node = known ?? { id, name: tag.trim(), group: "Other tags" };
    labels.set(id, node.name);
    while (node) {
      facets.set(node.id, node);
      node = nodes.get(node.parent);
    }
  }
  // A specific tag already implies its ancestors.
  for (const { parent } of facets.values()) labels.delete(parent);
  return { labels: [...labels.values()], facets, review };
}
export function genreIndex(artists) {
  const available = new Map();
  const records = artists.map((a) => {
    const { labels, facets } = classify(a.genres);
    for (const [id, node] of facets)
      if (!available.has(id)) available.set(id, node);
    return { ...a, genres: labels, genreIds: new Set(facets.keys()) };
  });
  const groups = new Map();
  for (const node of [
    ...nodes.values(),
    ...[...available.values()].filter((n) => !nodes.has(n.id)),
  ]) {
    if (!available.has(node.id)) continue;
    if (!groups.has(node.group)) groups.set(node.group, []);
    groups.get(node.group).push(node);
  }
  function restore(value) {
    const ids = (Array.isArray(value) ? value : [value]).map((v) =>
      // A previously unclassified tag may now have an explicit alias.
      available.has(v)
        ? v
        : resolve(
            typeof v === "string" && v.startsWith("tag:") ? v.slice(4) : v,
          ),
    );
    return [...new Set(ids.filter((id) => available.has(id)))];
  }
  // Search accepts archive labels and aliases, without exposing history-only tag prefixes.
  function searchGenre(text) {
    // Separators alone normalize to an empty key, never an umbrella alias.
    if (!key(text)) return null;
    const id = resolve(text);
    return id === "" ? { id, name: "All genres" } : (available.get(id) ?? null);
  }
  return { records, groups, available, restore, searchGenre };
}
