import fs from "fs";
import path from "path";

const RUNS_DIR = path.resolve("runs");

export function ensureRunsDir() {
  if (!fs.existsSync(RUNS_DIR)) {
    fs.mkdirSync(RUNS_DIR, { recursive: true });
  }
}

export function saveCheckpoint(runId, state) {
  ensureRunsDir();
  const filePath = path.join(RUNS_DIR, `${runId}-checkpoint.json`);
  const data = {
    ...state,
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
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
