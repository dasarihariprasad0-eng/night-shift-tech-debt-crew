import { saveCheckpoint, loadCheckpoint, logEvent } from "./orchestration/checkpoint.js";
import fs from "fs";

const runId = "verify-run-999";
saveCheckpoint(runId, { stage: "TEST", data: "hello" });
logEvent(runId, "TEST_EVENT", { detail: "verification" });

const loaded = loadCheckpoint(runId);
console.log("Checkpoint load verification:", loaded && loaded.stage === "TEST" ? "PASS" : "FAIL");

const logExists = fs.existsSync(`runs/${runId}-run.log`);
console.log("Log file creation verification:", logExists ? "PASS" : "FAIL");
