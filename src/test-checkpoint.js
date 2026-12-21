import { ensureRunsDir, saveCheckpoint, loadCheckpoint, logEvent } from "./orchestration/checkpoint.js";

ensureRunsDir();
const runId = "test-run-123";
saveCheckpoint(runId, { stage: "scanning", issues: [] });
logEvent(runId, "INFO", { message: "Test log entry" });
const loaded = loadCheckpoint(runId);
console.log("Checkpoint loaded successfully:", loaded.stage === "scanning");
