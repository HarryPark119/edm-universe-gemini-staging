import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  lstatSync,
} from "node:fs";
import sharp from "sharp";
import inventory from "./content/brand/inventory.json" with { type: "json" };
import { filesFor, verifyDerivative } from "./brand.js";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Only process explicitly selected originals. Review and activation are separate.
export async function prepareBrand(role, original, root = "content/brand") {
  if (
    !Object.hasOwn(inventory, role) ||
    typeof original !== "string" ||
    !/^[-a-z0-9_. ]+\.(webp|png|jpe?g)$/i.test(original)
  )
    throw Error("Supply an inventory role and original basename");
  const path = root + "/originals/" + original;
  if (!lstatSync(path).isFile()) throw Error("Expected regular original");
  const bytes = readFileSync(path);
  const source = sharp(bytes, {
    limitInputPixels: 50_000_000,
    failOn: "warning",
  });
  const { format, pages = 1, width, height } = await source.metadata();
  if (!["png", "webp", "jpeg"].includes(format) || pages !== 1)
    throw Error("Expected a single still image");
  const record = {
    libraryId: inventory[role][0],
    original,
    sha256: digest(bytes),
    width,
    height,
    rights: "pending",
    files: {},
  };
  const generated = new Map();
  for (const name of filesFor(role)) {
    const image = source.clone().autoOrient();
    const size = Number(name.match(/-(\d+)\./)?.[1]);
    let output;
    if (role === "galaxy") {
      output = await image
        .resize(size, size, { fit: "contain", background: "#0b0c10" })
        .flatten({ background: "#0b0c10" })
        .png()
        .toBuffer();
    } else if (size) {
      output = await image
        .resize({ width: size })
        .webp({ quality: 85 })
        .toBuffer();
    } else {
      const limit =
        role === "splash" ? 1440 : role === "horizontal" ? 600 : 128;
      output = await image
        .resize(limit, limit, { fit: "inside", withoutEnlargement: true })
        .webp(role === "splash" ? { quality: 85 } : { lossless: true })
        .toBuffer();
    }
    await verifyDerivative(name, output);
    record.files[name] = digest(output);
    generated.set(name, output);
  }
  mkdirSync("work", { recursive: true });
  const dir = mkdtempSync("work/brand-review-");
  for (const [name, data] of generated) writeFileSync(dir + "/" + name, data);
  writeFileSync(
    dir + "/pending.json",
    JSON.stringify({ version: 1, assets: { [role]: record } }, null, 2) + "\n",
  );
  return dir;
}
if (import.meta.main)
  console.log(await prepareBrand(process.argv[2], process.argv[3]));
