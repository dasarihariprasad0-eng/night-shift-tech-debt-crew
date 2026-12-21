import { saveCheckpoint, loadCheckpoint, logEvent } from "./orchestration/checkpoint.js";
import fs from "fs";

console.log("Testing checkpoint persistence and atomic writes...");
const testRunId = "test-atomic-" + Date.now();

saveCheckpoint(testRunId, { stage: "SCANNED", issues: [{ key: "ISSUE-1" }] });
const loaded1 = loadCheckpoint(testRunId);
console.log("Checkpoint loaded after save:", loaded1 && loaded1.stage === "SCANNED" ? "PASS" : "FAIL");

// Test updating checkpoint
saveCheckpoint(testRunId, { stage: "PLANNING_COMPLETE", issues: [{ key: "ISSUE-1" }], plan: "Fix it" });
const loaded2 = loadCheckpoint(testRunId);
console.log("Checkpoint loaded after update:", loaded2 && loaded2.stage === "PLANNING_COMPLETE" ? "PASS" : "FAIL");

// Test logging
logEvent(testRunId, "TEST_EVENT", { detail: "atomic test" });
const logExists = fs.existsSync(`runs/${testRunId}-run.log`);
console.log("Log file generation:", logExists ? "PASS" : "FAIL");
