import fs from "node:fs";

const CATALOG_PATH = "content/catalog.json";
const API_KEY = process.env.GEMINI_API_KEY;
const MAX_NEW = Number(process.env.MAX_NEW_ARTISTS || 20);
const USER_AGENT = "EDMUniverseBot/1.0 (https://github.com/HarryPark119/edm-universe-gemini-staging)";

const TOP_100_DJS = [
  "Martin Garrix", "David Guetta", "Dimitri Vegas & Like Mike", "Alok", "Timmy Trumpet",
  "Armin van Buuren", "Afrojack", "Fisher", "Vintage Culture", "Peggy Gou",
  "Calvin Harris", "Tiesto", "Steve Aoki", "Alan Walker", "Don Diablo",
  "R3HAB", "KSHMR", "W&W", "Skrillex", "Fred again..",
  "Charlotte de Witte", "Amelie Lens", "Carl Cox", "Anyma", "Tale Of Us",
  "John Summit", "Dom Dolla", "Subtronics", "Excision", "Illenium",
  "Seven Lions", "Slander", "Gryffin", "Said The Sky", "Dabin",
  "Porter Robinson", "Madeon", "Zedd", "Marshmello", "The Chainsmokers",
  "Kygo", "Lost Frequencies", "Robin Schulz", "Oliver Heldens", "Nicky Romero",
  "Hardwell", "Swedish House Mafia", "Alesso", "deadmau5", "Eric Prydz",
  "Above & Beyond", "Gareth Emery", "Paul van Dyk", "Ferry Corsten", "Aly & Fila",
  "Rezz", "Alison Wonderland", "RL Grime", "ISOxo", "Knock2",
  "Sullivan King", "Wooli", "Ray Volpe", "SVDDEN DEATH", "Liquid Stranger",
  "LSDREAM", "CloZee", "GRiZ", "Zeds Dead", "Ganja White Night",
  "Sub Focus", "Dimension", "Wilkinson", "Chase & Status", "Pendulum",
  "Kaytranada", "Disclosure", "RUFUS DU SOL", "ODESZA", "Flume",
  "Lane 8", "Ben Bohmer", "Rufus Du Sol", "Black Coffee", "Keinemusik",
  "Boris Brejcha", "Solomun", "Nina Kraviz", "Sara Landry", "I Hate Models",
  "Mau P", "Chris Lake", "Gorgon City", "CamelPhat", "Meduza",
  "James Hype", "Acraze", "Biscits", "Wax Motif", "Tchami"
];

const toSlug = (str) =>
  str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 95);

async function fetchWikiSummary(name) {
  for (const q of [name, `${name} (DJ)`, `${name} (musician)`]) {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q)}`,
      { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.extract && data.content_urls?.desktop?.page) {
        return {
          title: data.title,
          extract: data.extract,
          url: data.content_urls.desktop.page,
        };
      }
    }
  }
  return null;
}

async function generateArtistRecord(name, wiki, existingIds) {
  const artistId = toSlug(name);
  const prompt = `Create a strictly valid JSON object for the EDM artist "${name}" matching this exact schema:
{
  "artist_id": "${artistId}",
  "revision": 1,
  "language": "en-US",
  "status": "APP_READY",
  "name": "${name}",
  "origin": "City, Country",
  "aliases": [],
  "genres": ["Primary Genre", "Secondary Genre"],
  "summary": "2-3 sentence editorial summary.",
  "deep_dive": [
    { "heading": "Sound and artistic identity", "body": "Detailed paragraph." },
    { "heading": "Breakthrough and live impact", "body": "Detailed paragraph." }
  ],
  "timeline": [
    { "year": 2015, "event": "Key career milestone." },
    { "year": 2020, "event": "Major release or festival milestone." }
  ],
  "tracks": [
    { "track_id": "${artistId}-track-1", "title": "Famous Track 1", "reason": "Why it matters." },
    { "track_id": "${artistId}-track-2", "title": "Famous Track 2", "reason": "Why it matters." }
  ],
  "related": [],
  "sources": [
    { "title": "${wiki ? wiki.title + " - Wikipedia" : name + " profile"}", "url": "${wiki ? wiki.url : "https://en.wikipedia.org/wiki/" + encodeURIComponent(name.replace(/ /g, "_"))}" }
  ]
}
Rules:
- Output ONLY raw JSON, no markdown fences.
- Do NOT include any extra keys not shown above.
- "track_id" must match ^[a-z0-9][a-z0-9_-]{0,95}$.
- "related" must ONLY contain IDs from this list (pick up to 3 relevant ones, or []): ${JSON.stringify(existingIds.slice(0, 60))}
- Ground facts in this Wikipedia excerpt if provided: ${wiki ? wiki.extract : "N/A"}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
    }),
  });

  if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error("Empty Gemini response");

  const parsed = JSON.parse(raw);
  // 안전장치: 스키마 필수값 및 허용 ID 필터링
  parsed.artist_id = artistId;
  parsed.revision = 1;
  parsed.language = "en-US";
  parsed.status = "APP_READY";
  parsed.related = (parsed.related || []).filter((id) => existingIds.includes(id) && id !== artistId);
  parsed.tracks = (parsed.tracks || []).map((t, i) => ({
    track_id: toSlug(`${artistId}-${t.title || i + 1}`),
    title: String(t.title || "Untitled").trim(),
    reason: String(t.reason || "Signature track.").trim(),
  }));

  return parsed;
}

async function main() {
  if (!API_KEY) throw new Error("GEMINI_API_KEY is required");

  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  const existingIds = catalog.artists.map((a) => a.artist_id);
  const existingNames = new Set(catalog.artists.map((a) => a.name.toLowerCase()));

  const candidates = TOP_100_DJS.filter(
    (name) => !existingNames.has(name.toLowerCase()) && !existingIds.includes(toSlug(name))
  );

  let added = 0;
  for (const name of candidates) {
    if (added >= MAX_NEW) break;
    console.log(`Researching & adding: ${name}...`);
    try {
      const wiki = await fetchWikiSummary(name);
      const record = await generateArtistRecord(name, wiki, existingIds);
      catalog.artists.push(record);
      existingIds.push(record.artist_id);
      added++;
      console.log(`  + Added ${name} (${record.artist_id})`);
    } catch (err) {
      console.warn(`  ! Skipped ${name}: ${err.message}`);
    }
  }

  if (added > 0) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    console.log(`Done! Added ${added} new artists.`);
  } else {
    console.log("No new artists added.");
  }
}

await main();
