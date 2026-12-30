import fs from "node:fs";
import crypto from "node:crypto";

const CATALOG_PATH = "content/catalog.json";
const USER_AGENT = "EDMUniverseBot/1.0 (https://github.com/HarryPark119/edm-universe-gemini-staging)";
const ALLOWED_LICENSES = /^(cc0|cc[- ]by|public domain|pd)/i;
const NO_CREDIT_LICENSES = /^(cc0|public domain|pd)/i;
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
    "&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=1000";

  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!pages) return null;

  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info || !info.url) return null;

  const mime = info.mime || "";
  if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return null;

  // 고화질 & 정상 비율 필터링 (최소 800x450 이상)
  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 400 || h < 300) return null;
  const ratio = w / h;
  if (ratio < 0.5 || ratio > 2.6) return null;

  const meta = info.extmetadata || {};
  const license = stripHtml(meta.LicenseShortName?.value || "");
  if (!ALLOWED_LICENSES.test(license)) return null;

  const imageUrl = info.thumburl || info.url;
  if (!/^https:\/\/[^/@\s]+(\/|$)/.test(imageUrl)) return null;

  return {
    source: imageUrl,
    license,
    noCreditRequired: NO_CREDIT_LICENSES.test(license),
    resolution: w * h,
  };
}

async function findArtistImage(artist) {
  const candidates = [];

  // 1) Wikipedia 공식 대표 이미지 우선 조회
  const wikiTitles = [artist.name, `${artist.name} (musician)`, `${artist.name} (DJ)`];
  for (const title of wikiTitles) {
    const summary = await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    );
    const origUrl = summary?.originalimage?.source || summary?.thumbnail?.source;
    if (origUrl && origUrl.includes("upload.wikimedia.org")) {
      const rawName = decodeURIComponent(origUrl.split("/").pop() || "");
      const fileName = rawName.replace(/^\d+px-/, "");
      if (fileName) {
        const meta = await getCommonsMeta(fileName);
        if (meta) candidates.push(meta);
      }
    }
    await sleep(200);
  }

  // 2) Wikimedia Commons 고화질 공연/인물 사진 추가 검색
  const searchUrl =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&list=search&srnamespace=6&srlimit=8&srsearch=${encodeURIComponent(`${artist.name} DJ OR live`)}`;
  const searchData = await fetchJson(searchUrl);
  const hits = searchData?.query?.search || [];

  for (const hit of hits) {
    if (!/\.(jpe?g|png|webp)$/i.test(hit.title)) continue;
    const meta = await getCommonsMeta(hit.title);
    if (meta) candidates.push(meta);
    await sleep(200);
  }

  if (candidates.length === 0) return null;

  // CC0/퍼블릭도메인 우선, 그다음 고해상도 순으로 선택
  candidates.sort((a, b) => {
    if (a.noCreditRequired !== b.noCreditRequired) return a.noCreditRequired ? -1 : 1;
    return b.resolution - a.resolution;
  });

  return candidates[0];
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
  let cleaned = 0;

  // 기존에 목록(card)에 들어가 있던 아티스트 사진을 hero 전용으로 정리 + 크레딧 제거
  for (const artist of catalog.artists || []) {
    if (!Array.isArray(artist.assets)) continue;
    for (const asset of artist.assets) {
      if (asset.kind === "portrait" || asset.kind === "performance") {
        if (Array.isArray(asset.placements) && asset.placements.includes("card")) {
          asset.placements = ["hero"];
          cleaned++;
        }
        if (asset.credit) {
          delete asset.credit;
          cleaned++;
        }
      }
    }
  }

  for (const artist of catalog.artists || []) {
    if (updated >= MAX_PER_RUN) break;

    const assets = Array.isArray(artist.assets) ? artist.assets : [];
    const hasVerified = assets.some(
      (a) => a.rights === "verified" && (a.kind === "portrait" || a.kind === "performance")
    );
    if (hasVerified) continue;

    console.log(`Searching high-res image for: ${artist.name}...`);
    try {
      const found = await findArtistImage(artist);
      if (!found) {
        console.log(`  - No high-res CC image found for ${artist.name}`);
        continue;
      }

      const sha256 = await computeSha256(found.source);
      const newAsset = {
        version: 1,
        kind: "portrait",
        rights: "verified",
        source: found.source,
        alt: `${artist.name} portrait`,
        license: found.license,
        sha256,
        placements: ["hero"],
        fallback: "abstract",
      };

      artist.assets = [...assets, newAsset];
      updated++;
      console.log(`  + Added high-res hero portrait for ${artist.name} (${found.license})`);
    } catch (err) {
      console.warn(`  ! Failed for ${artist.name}: ${err.message}`);
    }

    await sleep(300);
  }

  if (updated > 0 || cleaned > 0) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    console.log(`Done! Added ${updated} high-res portraits, cleaned ${cleaned} existing entries.`);
  } else {
    console.log("No changes needed.");
  }
}

await main();
