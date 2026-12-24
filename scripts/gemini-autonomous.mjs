import fs from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";

const apiKey = process.env.GEMINI_API_KEY;

const models = [...new Set([
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-helium"
])];

if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

if (
  process.env.GITHUB_REPOSITORY !==
  "HarryPark119/edm-universe-gemini-staging"
) {
  throw new Error("Unauthorized repository");
}

// 기존 HTML 구조 보호를 위해 JS/CSS만 수정 허용
const allowedFiles = new Set([
  "src/app.js",
  "src/style.css"
]);

const contextFiles = [
  "ROADMAP.md",
  "PROGRESS.md",
  "CHANGELOG.md",
  "GENRES.md",
  "src/index.html",
  "test/browser.test.js",
  ...allowedFiles
];

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

const started = Date.now();
const deadline = started + 480000;

function extractTestSummary(content) {
  const lines = content.split("\n");
  const important = lines.filter(line =>
    /test\(|it\(|locator\(|getBy|querySelector|#[a-zA-Z0-9_-]+|data-|aria-label|assert\./.test(line)
  );
  return important.join("\n").slice(0, 6000);
}

function readContext() {
  return contextFiles
    .filter(file => fs.existsSync(file))
    .map(file => {
      let content = fs.readFileSync(file, "utf8");

      if (file === "PROGRESS.md" || file === "CHANGELOG.md") {
        content = content.slice(-3000);
      } else if (file === "test/browser.test.js") {
        content = extractTestSummary(content);
      }

      return `\n--- FILE: ${file} ---\n${content}`;
    })
    .join("\n");
}

const instructions = `
You are the lead autonomous frontend engineer for EDM Universe (Gemini Edition).

MISSION:
Build a commercial-grade, mobile-first EDM artist discovery PWA by adding safe, self-contained enhancement modules.

CONCRETE FEATURE BACKLOG (Pick ONE uncompleted feature per run, in priority order):
1. Artist Profile Photo, Album Covers & 30s Audio Previews: Append a self-contained JS module + CSS using a MutationObserver on the artist profile view. When an artist profile is rendered, read the artist name from the profile heading and asynchronously (non-blocking, wrapped in try/catch, silent fallback if offline/blocked) fetch:
   - Artist portrait from Wikipedia REST API: https://en.wikipedia.org/api/rest_v1/page/summary/{encodeURIComponent(name)} (use thumbnail.source if available, render a sleek circular avatar/portrait banner).
   - Top 3 tracks with high-res album covers (replace '100x100' with '300x300' on artworkUrl100) and 30-second audio previews (previewUrl) from Apple iTunes Search API: https://itunes.apple.com/search?term={encodeURIComponent(name + ' electronic')}&entity=song&limit=3.
   - Render a sleek "Top Tracks & Previews" card strip at the bottom of the artist profile with album art and a simple play/pause button (tabindex="-1", using a single shared HTML5 Audio instance). Cache responses in memory (Map) so repeated views are instant.
2. Music App Deep Links (Spotify, Apple Music, YouTube Music, SoundCloud): Append a self-contained JS module + CSS using a MutationObserver on the artist profile view to inject a sleek "Listen On" action bar with direct external links (target="_blank" rel="noopener noreferrer", tabindex="-1") to search/open the artist on Spotify, Apple Music, YouTube Music, and SoundCloud.
3. Floating Scroll-to-Top Button: Append a self-contained JS module + CSS that appends a fixed bottom-right "Back to top" button to document.body (with tabindex="-1" so it NEVER affects keyboard Tab order) that fades in when window.scrollY > 300 and smoothly scrolls to top on click.
4. Favorites Toast Feedback: Append a self-contained JS module + CSS that listens for clicks on favorite buttons (event delegation on document, passive/non-blocking) and shows a brief floating toast ("Saved to Favorites" / "Removed from Favorites") at the bottom of the screen.
5. Artist Profile Share / Copy Link Button: Append a self-contained JS module + CSS using a MutationObserver to inject a "Copy Profile Link" button (tabindex="-1") at the very bottom of the artist profile detail view, with a brief toast confirmation.

CRITICAL SAFETY RULES (100% TEST PASS REQUIRED):
- You may ONLY APPEND self-contained code to the end of src/app.js and/or src/style.css using <APPEND>.
- NEVER modify src/index.html.
- NEVER modify existing functions, existing DOM IDs, existing button counts in the search/genre header, or default artist sorting order.
- Wrap all appended JS inside an IIFE: (() => { ... })(); so variable names never collide with existing code.
- Any external fetch() MUST be wrapped in try/catch and fail silently without console errors or unhandled rejections (Playwright tests may run offline or block external hosts).
- Any injected buttons MUST use tabindex="-1" and NEVER be placed inside the search/genre header or before #combine.
- Avoid repeating features already listed in PROGRESS.md or CHANGELOG.md.

OUTPUT FORMAT (DO NOT USE JSON. Use ONLY <SUMMARY> and <APPEND>):
<SUMMARY>
Honest, concise description of the exact feature implemented
</SUMMARY>

<APPEND path="src/app.js">
(() => {
  // Self-contained feature module
})();
</APPEND>

<APPEND path="src/style.css">
/* Self-contained feature styles */
</APPEND>
`;

class ApiError extends Error {
  constructor(status, message, retryMs = 0, daily = false) {
    super(message);
    this.status = status;
    this.retryMs = retryMs;
    this.daily = daily;
  }
}

function redact(value) {
  return String(value).split(apiKey).join("[REDACTED]");
}

function parseTaggedResponse(text) {
  const summaryMatch = text.match(/<SUMMARY>([\s\S]*?)<\/SUMMARY>/i);
  const summary = summaryMatch ? summaryMatch[1].trim() : "";

  const changes = [];

  const appendRegex = /<APPEND\s+path=["']([^"']+)["']\s*>\r?\n?([\s\S]*?)\r?\n?<\/APPEND>/gi;
  let match;
  while ((match = appendRegex.exec(text)) !== null) {
    changes.push({
      mode: "append",
      path: match[1].trim(),
      oldText: "",
      newText: match[2]
    });
  }

  const changeRegex = /<CHANGE\s+path=["']([^"']+)["']\s*>[\s\S]*?<OLD>\r?\n?([\s\S]*?)\r?\n?<\/OLD>[\s\S]*?<NEW>\r?\n?([\s\S]*?)\r?\n?<\/NEW>[\s\S]*?<\/CHANGE>/gi;
  while ((match = changeRegex.exec(text)) !== null) {
    changes.push({
      mode: "replace",
      path: match[1].trim(),
      oldText: match[2],
      newText: match[3]
    });
  }

  if (!summary && changes.length === 0) {
    throw new Error("Invalid tagged response format");
  }

  return { summary, changes };
}

async function generate(model, prompt) {
  const remaining = deadline - Date.now();

  if (remaining < 10000) {
    throw new ApiError(408, "Development time budget exhausted");
  }

  const apiBase = [
    "https:",
    "",
    "generativelanguage.googleapis.com",
    "v1beta",
    "models"
  ].join("/");

  const response = await fetch(
    `${apiBase}/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 16384
        }
      }),
      signal: AbortSignal.timeout(
        Math.min(60000, remaining)
      )
    }
  );

  const raw = await response.text();

  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    throw new ApiError(
      response.status,
      "Invalid API response"
    );
  }

  if (!response.ok) {
    const details = data.error?.details || [];
    const message = redact(
      data.error?.message || "Unknown API error"
    );

    const retryInfo = details.find(
      item => item["@type"]?.endsWith("RetryInfo")
    );

    const retryAfter = response.headers.get("retry-after");
    const headerSeconds = Number(retryAfter);
    const retryDate = Date.parse(retryAfter || "");

    const retryMs = Math.max(
      0,
      (parseFloat(retryInfo?.retryDelay) || 0) * 1000,
      Number.isFinite(headerSeconds)
        ? headerSeconds * 1000
        : 0,
      Number.isFinite(retryDate)
        ? retryDate - Date.now()
        : 0
    );

    const daily = /per.?day|daily|requestsperday/i.test(
      JSON.stringify(details) + " " + message
    );

    console.warn(
      `[API ${response.status}] ${model}: ${message.slice(0, 1500)}`
    );

    throw new ApiError(
      response.status,
      message,
      retryMs,
      daily
    );
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.filter(part => !part.thought)
    .map(part => part.text || "")
    .join("");

  console.log(
    "Token usage:",
    JSON.stringify(data.usageMetadata || {})
  );

  if (!text) {
    throw new Error("Empty Gemini response");
  }

  return parseTaggedResponse(text);
}

async function generateWithRecovery(prompt) {
  let lastError;

  for (const model of models) {
    if (Date.now() >= deadline - 10000) break;

    console.log(`Trying model: ${model}`);

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await generate(model, prompt);
        console.log(`Successful model: ${model}`);
        return { result, model };
      } catch (error) {
        lastError = error;

        console.warn(
          `${model}, attempt ${attempt}: ${redact(error.message)}`
        );

        if ([400, 401, 403].includes(error.status)) {
          throw error;
        }

        if (
          error.status === 404 ||
          error.status === 503 ||
          error.name === "TimeoutError" ||
          (error.status === 429 && error.daily)
        ) {
          console.log(`Skipping ${model}, moving to next model.`);
          break;
        }

        if (attempt === 2) break;

        const retryable =
          error.status === 429 ||
          error.status === 408 ||
          error.status >= 500 ||
          error.name === "TypeError";

        if (!retryable) break;

        const delay = Math.min(
          Math.max(error.retryMs || 0, 5000),
          15000
        );

        if (Date.now() + delay >= deadline - 10000) {
          break;
        }

        console.log(`Waiting ${delay / 1000} seconds.`);
        await sleep(delay);
      }
    }
  }

  throw lastError || new Error("No available Gemini model");
}

function replaceFlexible(current, oldText, newText, filePath) {
  const normCurrent = current.replace(/\r\n/g, "\n");
  const normOld = oldText.replace(/\r\n/g, "\n");
  const normNew = newText.replace(/\r\n/g, "\n");

  const exactIdx = normCurrent.indexOf(normOld);
  if (exactIdx >= 0 && normCurrent.indexOf(normOld, exactIdx + 1) < 0) {
    return (
      normCurrent.slice(0, exactIdx) +
      normNew +
      normCurrent.slice(exactIdx + normOld.length)
    );
  }

  const curLines = normCurrent.split("\n");
  const oldLines = normOld.split("\n");
  const trimmedOld = oldLines.map(l => l.trim());

  const matches = [];
  for (let i = 0; i <= curLines.length - oldLines.length; i++) {
    let ok = true;
    for (let j = 0; j < oldLines.length; j++) {
      if (curLines[i + j].trim() !== trimmedOld[j]) {
        ok = false;
        break;
      }
    }
    if (ok) matches.push(i);
  }

  if (matches.length === 1) {
    const start = matches[0];
    const updated = [
      ...curLines.slice(0, start),
      ...normNew.split("\n"),
      ...curLines.slice(start + oldLines.length)
    ];
    return updated.join("\n");
  }

  throw new Error(`Replacement mismatch: ${filePath}`);
}

function applyChanges(result, { allowSmallFix = false } = {}) {
  if (
    !result ||
    typeof result.summary !== "string" ||
    !Array.isArray(result.changes) ||
    result.changes.length > 10
  ) {
    throw new Error("Invalid development response");
  }

  if (result.changes.length === 0) {
    return { changed: false, touchedFiles: [], changedLines: 0 };
  }

  const pending = new Map();

  for (const change of result.changes) {
    if (!allowedFiles.has(change.path)) {
      throw new Error(
        `Unauthorized file modification: ${JSON.stringify(change.path)}`
      );
    }

    if (fs.lstatSync(change.path).isSymbolicLink()) {
      throw new Error("Symbolic links are not allowed");
    }

    const current =
      pending.get(change.path) ??
      fs.readFileSync(change.path, "utf8");

    if (change.mode === "append") {
      if (typeof change.newText !== "string" || !change.newText.trim()) {
        throw new Error("Invalid append content");
      }
      pending.set(change.path, current.trimEnd() + "\n\n" + change.newText.trim() + "\n");
      continue;
    }

    if (
      typeof change.oldText !== "string" ||
      typeof change.newText !== "string" ||
      !change.oldText
    ) {
      throw new Error("Invalid replacement");
    }

    const nextContent = replaceFlexible(
      current,
      change.oldText,
      change.newText,
      change.path
    );

    pending.set(change.path, nextContent);
  }

  const touchedFiles = [];
  let totalAddedLines = 0;

  for (const [file, content] of pending) {
    const orig = fs.readFileSync(file, "utf8");
    if (content !== orig) {
      const origSet = new Set(orig.split("\n").map(l => l.trim()).filter(Boolean));
      const newLines = content.split("\n").map(l => l.trim()).filter(Boolean);
      for (const line of newLines) {
        if (!origSet.has(line)) totalAddedLines++;
      }
      fs.writeFileSync(file, content);
      touchedFiles.push(file);
    }
  }

  if (!allowSmallFix && totalAddedLines < 5) {
    restore();
    throw new Error(`Rejected trivial modification (+${totalAddedLines} lines)`);
  }

  return { changed: touchedFiles.length > 0, touchedFiles, changedLines: totalAddedLines };
}

function runCheck() {
  console.log("Running internal validation (npm run check)...");
  const res = spawnSync("npm", ["run", "check"], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024
  });

  if (res.status === 0) {
    console.log("Internal validation passed!");
    return { ok: true, failureLog: "" };
  }

  const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
  const lines = combined.split("\n");
  const failing = [];

  for (let i = 0; i < lines.length; i++) {
    if (/not ok|AssertionError|Error:|FAIL/i.test(lines[i])) {
      const snippet = lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 20)).join("\n");
      failing.push(snippet);
      i += 15;
    }
  }

  const failureLog = (failing.join("\n---\n") || combined.slice(-3000)).slice(0, 6000);
  console.warn("Internal validation failed. Extracted errors:\n" + failureLog.slice(0, 1500));
  return { ok: false, failureLog };
}

function restore() {
  execFileSync("git", [
    "restore",
    "--",
    ...allowedFiles,
    "PROGRESS.md",
    "CHANGELOG.md"
  ]);
}

async function main() {
  console.log("Starting Gemini autonomous development.");
  console.log("Model priority:", models.join(", "));

  try {
    const prompt =
      instructions +
      "\nProject context:\n" +
      readContext();

    console.log(`Context size: ${prompt.length} characters`);

    let { result, model } = await generateWithRecovery(prompt);
    let { changed, touchedFiles, changedLines } = applyChanges(result);

    if (!changed) {
      console.log("No safe changes proposed.");
      return;
    }

    const check1 = runCheck();
    if (!check1.ok) {
      console.log("Attempting self-healing repair (1 retry)...");
      const currentFiles = [...allowedFiles]
        .filter(f => fs.existsSync(f))
        .map(f => `\n--- CURRENT FILE (TAIL): ${f} ---\n${fs.readFileSync(f, "utf8").slice(-6000)}`)
        .join("\n");

      const repairPrompt = `
You are fixing test failures caused by your recently appended module: "${result.summary}".

TEST FAILURE OUTPUT:
${check1.failureLog}

RULES:
- Fix the bug in your appended code in src/app.js or src/style.css using <CHANGE> so ALL 145 tests pass.
- Do NOT break existing DOM IDs, Tab order, or button counts.
- Return ONLY <SUMMARY> and <CHANGE path="..."><OLD>...</OLD><NEW>...</NEW></CHANGE>.

${currentFiles}
`;
      const repair = await generateWithRecovery(repairPrompt);
      const fixRes = applyChanges(repair.result, { allowSmallFix: true });
      touchedFiles = [...new Set([...touchedFiles, ...fixRes.touchedFiles])];
      model = `${model} (self-healed)`;
      console.log("Applied self-healing fix.");
    }

    const summary = result.summary
      .replace(/[\r\n]+/g, " ")
      .slice(0, 500);

    const entry =
      `\n- ${new Date().toISOString()} [${model}] (${touchedFiles.join(", ")}, +${changedLines} lines): ${summary}\n`;

    fs.appendFileSync("PROGRESS.md", entry);
    fs.appendFileSync("CHANGELOG.md", entry);

    console.log("Proposed development changes:", summary);
    console.log(`Modified files: ${touchedFiles.join(", ")} (+${changedLines} lines)`);
    console.log("Awaiting workflow validation and preview checks.");

  } catch (error) {
    restore();
    console.error(redact(error.message));
    process.exitCode = 1;
  }
}

await main();
