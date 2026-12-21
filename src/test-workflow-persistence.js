import { test } from "node:test";
import assert from "node:assert";
import { runNightShiftWorkflow } from "../src/orchestration/workflow.js";
import { saveCheckpoint } from "../src/orchestration/checkpoint.js";

test("Workflow test - issue selected and planning/tirion branch", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      issues: [
        { key: "ISSUE-101", rule: "js:S100", message: "Fix naming convention", component: "src/index.js" }
      ]
    })
  });

  const runId = "workflow-test-issue-" + Date.now();
  try {
    const res = await runNightShiftWorkflow(runId);
    assert.strictEqual(res.success, true);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Workflow test - issue with resume from ISSUE_SELECTED stage", async () => {
  const runId = "workflow-test-resume-selected-" + Date.now();
  saveCheckpoint(runId, {
    stage: "ISSUE_SELECTED",
    selectedIssue: { key: "ISSUE-102", rule: "js:S101", message: "Class naming", component: "src/app.js" }
  });

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ issues: [] })
  });

  try {
    const res = await runNightShiftWorkflow(runId, runId);
    assert.strictEqual(res.success, true);
  } finally {
    global.fetch = originalFetch;
  }
});
