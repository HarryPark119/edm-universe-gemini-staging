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

async function getCommonsMeta(fileTitle, isLogo = false) {
  const title = fileTitle.startsWith("File:") ? fileTitle : `File:${fileTitle}`;
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&titles=${encodeURIComponent(title)}` +
    `&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=${isLogo ? 800 : 1000}`;

  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!pages) return null;

  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info || !info.url) return null;

  const mime = info.mime || "";
  if (isLogo) {
    if (!/^image\/(svg\+xml|png|webp)$/i.test(mime)) return null;
  } else {
    if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return null;
    const w = info.width || 0;
    const h = info.height || 0;
    if (w < 400 || h < 300) return null;
    const ratio = w / h;
    if (ratio < 0.5 || ratio > 2.6) return null;
  }

  const meta = info.extmetadata || {};
  const license = stripHtml(meta.LicenseShortName?.value || "");
  if (!ALLOWED_LICENSES.test(license)) return null;

  // 로고는 원본 SVG 우선, 일반 사진은 적정 크기 썸네일 사용
  const imageUrl = isLogo && mime === "image/svg+xml" ? info.url : (info.thumburl || info.url);
  if (!/^https:\/\/[^/@\s]+(\/|$)/.test(imageUrl)) return null;

  return {
    source: imageUrl,
    license,
    noCreditRequired: NO_CREDIT_LICENSES.test(license),
    isSvg: mime === "image/svg+xml",
    resolution: (info.width || 0) * (info.height || 0),
  };
}

async function findArtistLogo(artist) {
  const searchUrl =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&list=search&srnamespace=6&srlimit=6&srsearch=${encodeURIComponent(`"${artist.name}" logo`)}`;
  const searchData = await fetchJson(searchUrl);
  const hits = searchData?.query?.search || [];

  const candidates = [];
  for (const hit of hits) {
    if (!/\.(svg|png|webp)$/i.test(hit.title)) continue;
    const meta = await getCommonsMeta(hit.title, true);
    if (meta) candidates.push(meta);
    await sleep(200);
  }

  if (candidates.length === 0) return null;

  // SVG 우선, 그다음 해상도 순
  candidates.sort((a, b) => {
    if (a.isSvg !== b.isSvg) return a.isSvg ? -1 : 1;
    return b.resolution - a.resolution;
  });

  return candidates[0];
}

async function findArtistImage(artist) {
  const candidates = [];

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
        const meta = await getCommonsMeta(fileName, false);
        if (meta) candidates.push(meta);
      }
    }
    await sleep(200);
  }

  const searchUrl =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&list=search&srnamespace=6&srlimit=8&srsearch=${encodeURIComponent(`${artist.name} DJ OR live`)}`;
  const searchData = await fetchJson(searchUrl);
  const hits = searchData?.query?.search || [];

  for (const hit of hits) {
    if (!/\.(jpe?g|png|webp)$/i.test(hit.title)) continue;
    const meta = await getCommonsMeta(hit.title, false);
    if (meta) candidates.push(meta);
    await sleep(200);
  }

  if (candidates.length === 0) return null;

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
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  let updated = 0;
  let cleaned = 0;

  // 기존 목록(card) 인물 사진은 hero 전용으로 정리 + 크레딧 제거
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

    const assets = Array.isArray(artist.assets) ? [...artist.assets] : [];
    const hasPortrait = assets.some(
      (a) => a.rights === "verified" && (a.kind === "portrait" || a.kind === "performance")
    );
    const hasLogo = assets.some((a) => a.rights === "verified" && a.kind === "logo");

    if (hasPortrait && hasLogo) continue;

    let changed = false;

    // 1) 목록 카드용 아티스트 로고 수집
    if (!hasLogo) {
      console.log(`Searching logo for: ${artist.name}...`);
      try {
        const logo = await findArtistLogo(artist);
        if (logo) {
          const sha256 = await computeSha256(logo.source);
          assets.push({
            version: 1,
            kind: "logo",
            rights: "verified",
            source: logo.source,
            alt: `${artist.name} logo`,
            license: logo.license,
            sha256,
            placements: ["card"],
            fallback: "abstract",
          });
          changed = true;
          console.log(`  + Added card logo for ${artist.name} (${logo.license})`);
        }
      } catch (err) {
        console.warn(`  ! Logo failed for ${artist.name}: ${err.message}`);
      }
    }

    // 2) 상세 페이지용 아티스트 인물 사진 수집
    if (!hasPortrait) {
      console.log(`Searching hero portrait for: ${artist.name}...`);
      try {
        const found = await findArtistImage(artist);
        if (found) {
          const sha256 = await computeSha256(found.source);
          assets.push({
            version: 1,
            kind: "portrait",
            rights: "verified",
            source: found.source,
            alt: `${artist.name} portrait`,
            license: found.license,
            sha256,
            placements: ["hero"],
            fallback: "abstract",
          });
          changed = true;
          console.log(`  + Added hero portrait for ${artist.name} (${found.license})`);
        }
      } catch (err) {
        console.warn(`  ! Portrait failed for ${artist.name}: ${err.message}`);
      }
    }

    if (changed) {
      artist.assets = assets;
      updated++;
    }

    await sleep(300);
  }

  if (updated > 0 || cleaned > 0) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    console.log(`Done! Updated ${updated} artists, cleaned ${cleaned} existing entries.`);
  } else {
    console.log("No changes needed.");
  }
}

await main();
