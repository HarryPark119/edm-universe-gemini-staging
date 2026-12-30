import fs from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";

const apiKey = process.env.GEMINI_API_KEY;

// 중복 코드 생성을 줄이기 위해 상위 모델을 우선 배치
const models = [...new Set([
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-helium",
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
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
// 자가 수정 루프와 503 재시도를 위해 전체 시간 예산을 18분으로 확장
const deadline = started + 1080000;

function extractTestSummary(content) {
  const lines = content.split("\n");
  const important = lines.filter(line =>
    /test\(|it\(|locator\(|getBy|querySelector|#[a-zA-Z0-9_-]+|data-|aria-label|assert\./.test(line)
  );
  return important.join("\n").slice(0, 6000);
}

// 실패한 테스트 이름을 로그에서 추출해 test/browser.test.js의 실제 테스트 코드를 잘라냄
function extractFailingTestCode(failureLog) {
  if (!fs.existsSync("test/browser.test.js")) return "";
  const testFile = fs.readFileSync("test/browser.test.js", "utf8");
  const testLines = testFile.split("\n");

  const titles = [...failureLog.matchAll(/not ok \d+ - (.+)/g)]
    .map(m => m[1].trim())
    .filter(t => !/^desktop and mobile discovery$|^verified directory and Seven Lions reading flow$/i.test(t));

  const snippets = [];
  for (const title of [...new Set(titles)].slice(0, 3)) {
    const probe = title.replace(/\s+at\s+\d+$/, "").slice(0, 35);
    const idx = testLines.findIndex(line => line.includes(probe));
    if (idx >= 0) {
      const start = Math.max(0, idx - 2);
      const end = Math.min(testLines.length, idx + 45);
      snippets.push(`// Failing test: ${title}\n${testLines.slice(start, end).join("\n")}`);
    }
  }
  return snippets.join("\n\n").slice(0, 5000);
}

function readContext() {
  return contextFiles
    .filter(file => fs.existsSync(file))
    .map(file => {
      let content = fs.readFileSync(file, "utf8");

      if (file === "PROGRESS.md" || file === "CHANGELOG.md") {
        content = content.slice(-4000);
      } else if (file === "test/browser.test.js") {
        content = extractTestSummary(content);
      } else if (file === "src/app.js" || file === "src/style.css") {
        if (content.length > 25000) {
          content = content.slice(0, 6000) + "\n\n/* ... middle omitted ... */\n\n" + content.slice(-18000);
        }
      }

      return `\n--- FILE: ${file} ---\n${content}`;
    })
    .join("\n");
}

const instructions = `
You are the lead autonomous frontend engineer for EDM Universe (Gemini Edition).

MISSION:
Prioritize commercial-grade polish, visual craft, and native-app UX.
Build a production-ready, mobile-first EDM artist discovery PWA by adding ONE NEW, unimplemented, self-contained enhancement module per run.

CRITICAL ANTI-DUPLICATION RULE:
- Carefully read CHANGELOG.md and the bottom of src/app.js BEFORE choosing a feature.
- NEVER re-implement a feature that already exists in src/app.js or CHANGELOG.md!
- If backlog items are already implemented, invent and implement a NEW high-impact commercial-grade UX feature (e.g., Mini-Player volume/mute & keyboard Spacebar pause, Smooth Page Transition animations, Copy/Share Artist Profile link toast, BPM/Energy visual badge on tracks, or Mobile Haptic/Visual Press Feedback).

CRITICAL SAFETY RULES (100% TEST PASS REQUIRED):
- You may ONLY APPEND self-contained code to the end of src/app.js and/or src/style.css using <APPEND>.
- NEVER modify src/index.html.
- NEVER modify existing functions, existing DOM IDs, existing button counts in the search/genre header, or default artist sorting order.
- Wrap all appended JS inside an IIFE: (() => { ... })(); so variable names never collide with existing code.
- Any external fetch() MUST be wrapped in try/catch and fail silently without console errors or unhandled rejections.
- Any injected buttons or links MUST use tabindex="-1" and NEVER be placed inside the search/genre header, inside #reading, or before #combine.
- NEVER add a.external inside #reading, and NEVER cause horizontal overflow (scrollWidth > innerWidth) at 320px width.
- NEVER leave any injected <details> element open by default.

OUTPUT FORMAT (DO NOT USE JSON. Use ONLY <SUMMARY> and <APPEND>):
<SUMMARY>
Honest, concise description of the exact NEW feature implemented
</SUMMARY>

<APPEND path="src/app.js">
(() => {
  // Self-contained NEW feature module
})();
</APPEND>

<APPEND path="src/style.css">
/* Self-contained NEW feature styles */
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

  if (remaining < 15000) {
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
          maxOutputTokens: 16384
        }
      }),
      signal: AbortSignal.timeout(
        Math.min(90000, remaining)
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

async function generateWithRecovery(prompt, startIndex = 0) {
  let lastError;
  const maxRounds = 2;

  for (let round = 1; round <= maxRounds; round++) {
    const initialM = round === 1 ? startIndex : 0;

    for (let m = initialM; m < models.length; m++) {
      const model = models[m];
      if (Date.now() >= deadline - 20000) break;

      console.log(`[Round ${round}/${maxRounds}] Trying model: ${model}`);

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const result = await generate(model, prompt);
          console.log(`Successful model: ${model}`);
          return { result, model, modelIndex: m };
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

          if (Date.now() + delay >= deadline - 20000) {
            break;
          }

          console.log(`Waiting ${delay / 1000} seconds.`);
          await sleep(delay);
        }
      }
    }

    if (round < maxRounds && Date.now() + 25000 < deadline) {
      console.log("All models busy (503/timeout). Cooling down 20s before retry round...");
      await sleep(20000);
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
    throw new Error(`Rejected trivial or duplicate modification (+${totalAddedLines} unique lines)`);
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
    const basePrompt =
      instructions +
      "\nProject context:\n" +
      readContext();

    console.log(`Context size: ${basePrompt.length} characters`);

    let result, model, changed, touchedFiles, changedLines;
    let nextModelIdx = 0;

    for (let tryNum = 1; tryNum <= 2; tryNum++) {
      const prompt = tryNum === 1
        ? basePrompt
        : basePrompt + "\n\nPREVIOUS ATTEMPT WAS REJECTED AS DUPLICATE OR TRIVIAL. Pick a COMPLETELY DIFFERENT, UNIMPLEMENTED feature and write fresh JS/CSS inside <APPEND> tags.";

      const gen = await generateWithRecovery(prompt, nextModelIdx);
      result = gen.result;
      model = gen.model;
      nextModelIdx = gen.modelIndex + 1;

      try {
        const applied = applyChanges(result);
        changed = applied.changed;
        touchedFiles = applied.touchedFiles;
        changedLines = applied.changedLines;
        break;
      } catch (applyErr) {
        console.warn(`Apply attempt ${tryNum} failed: ${applyErr.message}`);
        restore();
        if (tryNum === 2 || nextModelIdx >= models.length) throw applyErr;
      }
    }

    if (!changed) {
      console.log("No safe changes proposed.");
      return;
    }

    // 자가 수정(Self-Healing) 루프: 최대 3회까지 실패 로그 + 실패 테스트 코드를 보고 수정 후 재검증
    const MAX_REPAIRS = 3;
    let check = runCheck();
    let repairCount = 0;
    let lastApplyHint = "";

    while (!check.ok && repairCount < MAX_REPAIRS) {
      if (Date.now() >= deadline - 60000) {
        console.warn("Not enough time remaining for another self-healing pass.");
        break;
      }

      repairCount++;
      console.log(`Attempting self-healing repair (${repairCount}/${MAX_REPAIRS})...`);

      const currentFiles = [...allowedFiles]
        .filter(f => fs.existsSync(f))
        .map(f => `\n--- CURRENT FILE (TAIL): ${f} ---\n${fs.readFileSync(f, "utf8").slice(-15000)}`)
        .join("\n");

      const failingTestCode = extractFailingTestCode(check.failureLog);

      const repairPrompt = `
You are fixing Playwright/Node test failures in EDM Universe.
Recent change summary: "${result.summary}"
${lastApplyHint ? `\nIMPORTANT FIX NOTE: ${lastApplyHint}\n` : ""}
TEST FAILURE OUTPUT:
${check.failureLog}

${failingTestCode ? `RELEVANT FAILING TEST CODE (from test/browser.test.js):\n${failingTestCode}\n` : ""}
RULES:
- Fix the root cause in src/app.js or src/style.css using <CHANGE> so ALL tests pass.
- You may fix ANY conflicting selector, link, <details> element, overflow, or focus issue in the tail of src/app.js or src/style.css.
- Copy <OLD> lines VERBATIM from the CURRENT FILE below so replacement succeeds cleanly.
- Return ONLY <SUMMARY> and <CHANGE path="..."><OLD>...</OLD><NEW>...</NEW></CHANGE>.

${currentFiles}
`;
      try {
        const repair = await generateWithRecovery(repairPrompt);
        const fixRes = applyChanges(repair.result, { allowSmallFix: true });
        touchedFiles = [...new Set([...touchedFiles, ...fixRes.touchedFiles])];
        lastApplyHint = "";
        console.log(`Applied self-healing fix #${repairCount}. Re-running validation...`);
        check = runCheck();
      } catch (repairErr) {
        console.warn(`Self-healing attempt #${repairCount} failed to apply: ${repairErr.message}`);
        lastApplyHint = `Previous <CHANGE> failed (${repairErr.message}). Copy exact verbatim lines from CURRENT FILE into <OLD>.`;
      }
    }

    if (!check.ok) {
      throw new Error(`Tests still failing after ${repairCount} self-healing attempts. Rolling back.`);
    }

    if (repairCount > 0) {
      model = `${model} (self-healed x${repairCount})`;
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
    console.log("All internal checks passed. Ready for workflow preview verification.");

  } catch (error) {
    restore();
    console.error(redact(error.message));
    process.exitCode = 1;
  }
}

await main();
