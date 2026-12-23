import { createHash } from "node:crypto";
import {
  readFileSync,
  existsSync,
  writeFileSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
import sharp from "sharp";
import inventory from "./content/brand/inventory.json" with { type: "json" };

// Reader paths are fixed here. Never use supplied filenames as output paths.
export const filesFor = (role) => {
  if (role === "galaxy") return ["icon-192.png", "icon-512.png"];
  if (["transparent", "mono", "horizontal", "splash"].includes(role))
    return [role + ".webp"];
  return [role + "-640.webp", role + "-1440.webp"];
};
function checked(path, digest) {
  const bytes = readFileSync(path);
  if (createHash("sha256").update(bytes).digest("hex") !== digest)
    throw Error("Brand digest mismatch " + path);
  return bytes;
}
export async function verifyDerivative(name, bytes) {
  const image = sharp(bytes, {
    limitInputPixels: 16_000_000,
    failOn: "warning",
  });
  const { format, width, height, pages = 1, hasAlpha } = await image.metadata();
  const icon = name.endsWith(".png");
  const size = Number(name.match(/-(\d+)\./)?.[1]);
  if (
    format !== (icon ? "png" : "webp") ||
    pages !== 1 ||
    (size && width !== size) ||
    (icon && height !== size)
  )
    throw Error("Invalid brand format or dimensions " + name);
  if (name === "transparent.webp" && !hasAlpha)
    throw Error("Missing mark transparency");
  // Read the full pixel stream, including the end of a potentially truncated file.
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let visible = false,
    clear = false;
  for (let i = info.channels - 1; i < data.length; i += info.channels) {
    if (data[i] > 0) visible = true;
    if (data[i] === 0) clear = true;
    if (visible && clear) break;
  }
  if (!visible || (name === "transparent.webp" && !clear))
    throw Error("Invalid brand opacity " + name);
}
export async function buildBrand(dir, demo, root = "content/brand") {
  const path = root + "/review.json";
  const review =
    !demo && existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : { version: 1, assets: {} };
  if (review.version !== 1) throw Error("Unknown brand version");
  const outputs = new Map();
  for (const [role, record] of Object.entries(review.assets)) {
    if (
      !Object.hasOwn(inventory, role) ||
      record.libraryId !== inventory[role][0] ||
      record.rights !== "private-alpha" ||
      !/^[-a-z0-9_. ]+\.(webp|png|jpe?g)$/i.test(record.original)
    )
      throw Error("Unreviewed brand role " + role);
    checked(root + "/originals/" + record.original, record.sha256);
    for (const name of filesFor(role)) {
      const bytes = checked(root + "/web/" + name, record.files[name]);
      await verifyDerivative(name, bytes);
      outputs.set(name, bytes);
    }
  }
  const enabled = Object.keys(review.assets);
  for (const name of Object.keys(inventory).flatMap(filesFor)) {
    const dest = dir + "/brand/" + name;
    if (outputs.has(name)) {
      mkdirSync(dir + "/brand", { recursive: true });
      writeFileSync(dest, outputs.get(name));
    } else if (existsSync(dest)) unlinkSync(dest);
  }
  if (!enabled.length) return;
  let html = readFileSync(dir + "/index.html", "utf8").replace(
    "<body>",
    '<body data-brand="' + enabled.join(" ") + '">',
  );
  if (enabled.includes("galaxy")) {
    const manifest = JSON.parse(
      readFileSync(dir + "/manifest.webmanifest", "utf8"),
    );
    manifest.icons = [192, 512].map((size) => ({
      src: "brand/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    }));
    writeFileSync(dir + "/manifest.webmanifest", JSON.stringify(manifest));
    html = html.replace(
      'rel="icon" href="icon.svg"',
      'rel="icon" href="brand/icon-192.png"',
    );
  }
  if (enabled.includes("splash"))
    html = html.replace(
      "<main>",
      '<main><img class="splash" alt="" src="brand/splash.webp">',
    );
  writeFileSync(dir + "/index.html", html);
}
