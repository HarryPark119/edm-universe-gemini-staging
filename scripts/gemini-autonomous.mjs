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

const allowedFiles = new Set([
  "src/app.js",
  "src/style.css",
  "src/index.html"
]);

const contextFiles = [
  "ROADMAP.md",
  "PROGRESS.md",
  "CHANGELOG.md",
  "GENRES.md",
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
  return important.join("\n").slice(0, 8000);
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
Build a commercial-grade, mobile-first EDM artist discovery PWA.
Continue existing development rather than rebuilding the project.

CONCRETE FEATURE BACKLOG (Pick ONE uncompleted, high-impact feature per run):
1. Directory Sort Controls: Add a clean, accessible sort control ("Default", "A-Z", "Z-A", "Favorites First") placed in its own row or below the search/genre bar. CRITICAL: The initial/default mode MUST be "Default" and MUST leave the existing artist ordering 100% untouched until the user explicitly chooses another sort option!
2. Artist Profile Share & Quick Actions: Add a "Share / Copy Link" button on artist profiles with visual toast/feedback confirmation.
3. Offline / Network Status Indicator: Add a subtle, non-intrusive offline status banner/indicator for PWA users when navigator.onLine is false.
4. Search UX & Empty State Upgrade: Add a quick clear-search ("X") button inside the search bar and a helpful empty-state card with quick genre suggestions when no artists match.
5. Artist Profile Deep Dive & Timeline Polish: Enhance the visual hierarchy of the artist career timeline, representative tracks section, and external listening links (Spotify, Apple Music, YouTube, SoundCloud) for mobile readability.
6. Favorites Experience: Add a clear Favorites count badge and quick toggle/filter feedback so users can easily manage their saved EDM artists.
7. Mobile Scroll-to-Top & Ergonomics: Add a smooth floating "Back to top" button that appears after scrolling down the artist directory on mobile/desktop.

CRITICAL TEST-SAFETY & LAYOUT RULES:
- Carefully review the extracted selectors/tests from test/browser.test.js before making ANY change.
- DO NOT rename, remove, or break any existing DOM IDs, classes, data attributes, ARIA labels, routes, or interactive behaviors.
- NEVER change the default artist list ordering (relevance/favorites/history order) on initial load or search! Only re-sort if the user explicitly selects a non-default sort option.
- NEVER shrink, squeeze, or crowd the search <input> width! Place any new toolbar/sort controls on a separate row or below the search/genre bar.
- Implement ONLY ONE well-scoped, complete feature per run so all existing tests remain 100% green.

STRICT ANTI-TRIVIALITY & HONESTY RULES:
- DO NOT make 1-line text tweaks, color hex tweaks, whitespace-only, or comment-only edits.
- Your SUMMARY must accurately and strictly match the exact code changes you made.
- Preserve existing approved brand colors, dark mode palette, and brand assets.
- Avoid repeating features already listed in PROGRESS.md or CHANGELOG.md.

TECHNICAL RULES:
- You may ONLY modify: src/app.js, src/style.css, src/index.html.
- All other files are strictly read-only. Never create, delete, or rename files.
- Never invent artist facts, music statistics, or image licenses.
- Never modify tests, workflows, dependencies, or security settings.

OUTPUT FORMAT (DO NOT USE JSON. Use these exact XML-like tags):
<SUMMARY>
Honest, concise description of the exact feature implemented
</SUMMARY>

1. To modify src/index.html, ALWAYS output the complete updated file using <FILE> (NEVER use <CHANGE> for src/index.html):
<FILE path="src/index.html">
<!doctype html>
...complete updated html...
</html>
</FILE>

2. To add new CSS to src/style.css, ALWAYS use <APPEND>:
<APPEND path="src/style.css">
/* New feature styles */
.my-new-class { display: flex; }
</APPEND>

3. To add self-contained JS to the bottom of src/app.js, prefer <APPEND path="src/app.js">. If you must edit inside src/app.js, use <CHANGE> with a short 2-5 line exact <OLD> snippet:
<CHANGE path="src/app.js">
<OLD>
exact existing code snippet
</OLD>
<NEW>
replacement code snippet
</NEW>
</CHANGE>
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

  const fileRegex = /<FILE\s+path=["']([^"']+)["']\s*>\r?\n?([\s\S]*?)\r?\n?<\/FILE>/gi;
  let match;
  while ((match = fileRegex.exec(text)) !== null) {
    changes.push({
      mode: "overwrite",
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

  const appendRegex = /<APPEND\s+path=["']([^"']+)["']\s*>\r?\n?([\s\S]*?)\r?\n?<\/APPEND>/gi;
  while ((match = appendRegex.exec(text)) !== null) {
    changes.push({
      mode: "append",
      path: match[1].trim(),
      oldText: "",
      newText: match[2]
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
          temperature: 0.25,
          maxOutputTokens: 32768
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
    result.changes.length > 15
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

    if (change.mode === "overwrite") {
      const next = change.newText.trim() + "\n";
      if (change.path === "src/index.html" && (!next.includes("</html>") || next.length < current.length * 0.7)) {
        throw new Error("Unsafe overwrite of src/index.html");
      }
      pending.set(change.path, next);
      continue;
    }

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

  if (!allowSmallFix && totalAddedLines < 3) {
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
      const snippet = lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 25)).join("\n");
      failing.push(snippet);
      i += 20;
    }
  }

  const failureLog = (failing.join("\n---\n") || combined.slice(-4000)).slice(0, 7000);
  console.warn("Internal validation failed. Extracted errors:\n" + failureLog.slice(0, 2000));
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
    const basePrompt =
      instructions +
      "\nProject context:\n" +
      readContext();

    console.log(`Context size: ${basePrompt.length} characters`);

    let result, model, changed, touchedFiles, changedLines;

    for (let tryNum = 1; tryNum <= 2; tryNum++) {
      const prompt = tryNum === 1
        ? basePrompt
        : basePrompt + "\n\nPREVIOUS ATTEMPT FAILED WITH REPLACEMENT MISMATCH. Use <FILE path=\"src/index.html\"> for HTML, <APPEND path=\"src/style.css\"> for CSS, and <APPEND path=\"src/app.js\"> for JS.";

      const gen = await generateWithRecovery(prompt);
      result = gen.result;
      model = gen.model;

      try {
        const applied = applyChanges(result);
        changed = applied.changed;
        touchedFiles = applied.touchedFiles;
        changedLines = applied.changedLines;
        break;
      } catch (applyErr) {
        console.warn(`Apply attempt ${tryNum} failed: ${applyErr.message}`);
        restore();
        if (tryNum === 2) throw applyErr;
      }
    }

    if (!changed) {
      console.log("No safe changes proposed.");
      return;
    }

    const check1 = runCheck();
    if (!check1.ok) {
      console.log("Attempting self-healing repair (1 retry)...");
      const currentFiles = [...allowedFiles]
        .filter(f => fs.existsSync(f))
        .map(f => `\n--- CURRENT FILE: ${f} ---\n${fs.readFileSync(f, "utf8")}`)
        .join("\n");

      const repairPrompt = `
You are fixing test failures caused by your recent change: "${result.summary}".

TEST FAILURE OUTPUT:
${check1.failureLog}

RULES:
- Fix the bug in src/app.js, src/style.css, or src/index.html so ALL tests pass while keeping the new feature working.
- NEVER change the default artist list ordering unless the user explicitly selects a non-default sort option.
- NEVER shrink or crowd the search <input> width.
- Use <FILE path="src/index.html"> for HTML, <APPEND path="src/style.css"> for CSS, and <CHANGE> or <APPEND> for src/app.js.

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
