import fs from "fs";
import path from "path";

const RUNS_DIR = path.resolve("runs");

export function ensureRunsDir() {
  if (!fs.existsSync(RUNS_DIR)) {
    fs.mkdirSync(RUNS_DIR, { recursive: true });
  }
}

/**
 * Atomic checkpoint save using temporary file + rename.
 */
export function saveCheckpoint(runId, state) {
  ensureRunsDir();
  const filePath = path.join(RUNS_DIR, `${runId}-checkpoint.json`);
  const tempPath = path.join(RUNS_DIR, `${runId}-checkpoint.tmp.${Date.now()}`);

  const data = {
    ...state,
    updatedAt: new Date().toISOString()
  };

  try {
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try { fs.unlinkSync(tempPath); } catch {}
    }
    console.error("Failed to save checkpoint atomically:", err);
    throw err;
  }
}

export function loadCheckpoint(runId) {
  const filePath = path.join(RUNS_DIR, `${runId}-checkpoint.json`);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to parse checkpoint:", err);
    return null;
  }
}

export function logEvent(runId, eventType, details) {
  ensureRunsDir();
  const logPath = path.join(RUNS_DIR, `${runId}-run.log`);
  const entry = {
    timestamp: new Date().toISOString(),
    runId,
    type: eventType,
    ...details
  };
  fs.appendFileSync(logPath, JSON.stringify(entry) + "\n", "utf-8");
}
