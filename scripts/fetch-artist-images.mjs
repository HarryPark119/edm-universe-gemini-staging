import fs from "node:fs";
import crypto from "node:crypto";

const CATALOG_PATH = "content/catalog.json";
const USER_AGENT = "EDMUniverseBot/1.0 (https://github.com/HarryPark119/edm-universe-gemini-staging)";
const ALLOWED_LICENSES = /^(cc0|cc[- ]by|public domain|pd)/i;
const MAX_PER_RUN = Number(process.env.MAX_ARTISTS || 30);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripHtml(str = "") {
  return String(str).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.json();
}

async function getCommonsMeta(fileTitle) {
  const title = fileTitle.startsWith("File:") ? fileTitle : `File:${fileTitle}`;
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&titles=${encodeURIComponent(title)}` +
    "&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=900";

  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!pages) return null;

  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info || !info.url) return null;

  const mime = info.mime || "";
  if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return null;
  if ((info.width || 0) < 300) return null;

  const meta = info.extmetadata || {};
  const license = stripHtml(meta.LicenseShortName?.value || "");
  if (!ALLOWED_LICENSES.test(license)) return null;

  const credit =
    stripHtml(meta.Artist?.value || meta.Credit?.value || "") ||
    "Wikimedia Commons contributor";

  const imageUrl = info.thumburl || info.url;
  if (!/^https:\/\/[^/@\s]+(\/|$)/.test(imageUrl)) return null;

  return { source: imageUrl, credit: credit.slice(0, 140), license };
}

async function findArtistImage(artist) {
  // 1) Wikipedia 공식 대표 이미지 우선 조회 (정확도 최고)
  const wikiCandidates = [artist.name, `${artist.name} (musician)`, `${artist.name} (DJ)`];
  for (const title of wikiCandidates) {
    const summary = await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    );
    const origUrl = summary?.originalimage?.source || summary?.thumbnail?.source;
    if (origUrl && origUrl.includes("upload.wikimedia.org")) {
      const rawName = decodeURIComponent(origUrl.split("/").pop() || "");
      const fileName = rawName.replace(/^\d+px-/, "");
      if (fileName) {
        const meta = await getCommonsMeta(fileName);
        if (meta) return meta;
      }
    }
    await sleep(250);
  }

  // 2) Wikimedia Commons 직접 검색 (보조)
  const searchUrl =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&list=search&srnamespace=6&srlimit=5&srsearch=${encodeURIComponent(`${artist.name} DJ`)}`;
  const searchData = await fetchJson(searchUrl);
  const hits = searchData?.query?.search || [];

  for (const hit of hits) {
    if (!/\.(jpe?g|png|webp)$/i.test(hit.title)) continue;
    const meta = await getCommonsMeta(hit.title);
    if (meta) return meta;
    await sleep(250);
  }

  return null;
}

async function computeSha256(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  let updated = 0;

  for (const artist of catalog.artists || []) {
    if (updated >= MAX_PER_RUN) break;

    const assets = Array.isArray(artist.assets) ? artist.assets : [];
    const hasVerified = assets.some(
      (a) => a.rights === "verified" && (a.kind === "portrait" || a.kind === "performance")
    );
    if (hasVerified) continue;

    console.log(`Searching image for: ${artist.name}...`);
    try {
      const found = await findArtistImage(artist);
      if (!found) {
        console.log(`  - No verified CC image found for ${artist.name}`);
        continue;
      }

      const sha256 = await computeSha256(found.source);
      const newAsset = {
        version: 1,
        kind: "portrait",
        rights: "verified",
        source: found.source,
        credit: found.credit,
        alt: `${artist.name} portrait`,
        license: found.license,
        sha256,
        placements: ["card", "hero"],
        fallback: "abstract",
      };

      artist.assets = [...assets, newAsset];
      updated++;
      console.log(`  + Added verified portrait for ${artist.name} (${found.license})`);
    } catch (err) {
      console.warn(`  ! Failed for ${artist.name}: ${err.message}`);
    }

    await sleep(400);
  }

  if (updated > 0) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    console.log(`Done! Updated ${updated} artists in ${CATALOG_PATH}.`);
  } else {
    console.log("No new verified images added.");
  }
}

await main();
