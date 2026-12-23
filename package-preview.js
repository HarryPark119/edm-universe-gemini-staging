import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { build, validate } from "./pipeline.js";
import catalog from "./content/catalog.json" with { type: "json" };

// Never enumerate the long-lived preview directory for distribution.
export async function packagePreview(
  destination = "preview/edm-universe-alpha.zip",
  reference = "dist",
) {
  mkdirSync("work", { recursive: true });
  const staging = mkdtempSync("work/verified-");
  try {
    await build(validate(catalog), false, staging);
    execFileSync(
      "python3",
      ["package-preview.py", staging, reference, destination],
      { stdio: "inherit" },
    );
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
if (import.meta.main) await packagePreview();
