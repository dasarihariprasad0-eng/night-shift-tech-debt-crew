import test from "node:test";
import assert from "node:assert";
import fs from "fs";
import path from "path";
import { ensureRunsDir, saveCheckpoint, loadCheckpoint, logEvent } from "../src/orchestration/checkpoint.js";
import { fetchSonarIssues } from "../src/sonar.js";
import { invokeTirion } from "../src/integrations/tirion.js";
import { runNightShiftWorkflow } from "../src/orchestration/workflow.js";

// --- 1. Checkpoint & Logging Tests (including error paths & malformed JSON) ---
test("Checkpoint & Logging module test - valid and invalid", async () => {
  ensureRunsDir();
  const runId = "test-run-" + Date.now();
  
  saveCheckpoint(runId, { stage: "SCANNED", issues: [{ key: "ISSUE-1" }] });
  const loaded = loadCheckpoint(runId);
  assert.strictEqual(loaded.stage, "SCANNED");
  assert.strictEqual(loaded.issues.length, 1);

  const missing = loadCheckpoint("non-existent-run-id");
  assert.strictEqual(missing, null);

  const badRunId = "bad-run-" + Date.now();
  fs.writeFileSync(path.resolve("runs", `${badRunId}-checkpoint.json`), "INVALID JSON {{{{", "utf-8");
  const badLoaded = loadCheckpoint(badRunId);
  assert.strictEqual(badLoaded, null);

  logEvent(runId, "TEST_LOG", { message: "hello logging" });
  const logPath = path.resolve("runs", `${runId}-run.log`);
  assert.strictEqual(fs.existsSync(logPath), true);
  const logContent = fs.readFileSync(logPath, "utf-8");
  assert.match(logContent, /TEST_LOG/);
});

// --- 2. SonarQube Scanner Tests ---
test("SonarQube API scanner test - missing token", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  delete process.env.SONAR_TOKEN;
  
  await assert.rejects(async () => {
    await fetchSonarIssues();
  }, /SONAR_TOKEN is not set/);

  if (oldToken) {
    process.env.SONAR_TOKEN = oldToken;
  }
});

test("SonarQube API scanner test - mock API response with pagination", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token-for-test";

  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    if (url.includes("/api/issues/search")) {
      return {
        ok: true,
        json: async () => ({
          total: 1,
          issues: [{ key: "ISSUE-MOCK", rule: "js:S123", message: "Mock issue", component: "src/index.js" }]
        })
      };
    }
    throw new Error("Unexpected fetch URL");
  };

  try {
    const issues = await fetchSonarIssues();
    assert.strictEqual(issues.length, 1);
    assert.strictEqual(issues[0].key, "ISSUE-MOCK");
  } finally {
    global.fetch = originalFetch;
    if (oldToken) {
      process.env.SONAR_TOKEN = oldToken;
    } else {
      delete process.env.SONAR_TOKEN;
    }
  }
});

test("SonarQube API scanner test - HTTP error handling", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token-for-test";

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 401,
    statusText: "Unauthorized",
    text: async () => "Invalid credentials"
  });

  try {
    await assert.rejects(async () => {
      await fetchSonarIssues();
    }, /SonarQube API error \(401\)/);
  } finally {
    global.fetch = originalFetch;
    if (oldToken) {
      process.env.SONAR_TOKEN = oldToken;
    } else {
      delete process.env.SONAR_TOKEN;
    }
  }
});

// --- 3. Tirion Integration Mock Test ---
test("Tirion CLI invocation test with mock execution", async () => {
  const result = await invokeTirion("test prompt", { timeoutMs: 1000 });
  assert.notStrictEqual(result, null);
  assert.strictEqual(typeof result.success, "boolean");
});

// --- 4. Workflow Tests ---
test("Workflow test - no issues found path", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token";

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ total: 0, issues: [] })
  });

  try {
    const res = await runNightShiftWorkflow("workflow-test-clean-" + Date.now());
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.status, "NO_ISSUES");
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

test("Workflow test - completed run resume path", async () => {
  const runId = "workflow-test-resume-" + Date.now();
  saveCheckpoint(runId, { stage: "COMPLETED", status: "VERIFIED", selectedIssue: { key: "ISSUE-1" } });
  
  const reportPath = path.resolve("runs", `${runId}-report.json`);
  fs.writeFileSync(reportPath, JSON.stringify({ runId, status: "VERIFIED" }), "utf-8");

  const res = await runNightShiftWorkflow(runId, runId);
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, "VERIFIED");
});

test("Workflow test - resume non-existent checkpoint fallback", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token";
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ total: 0, issues: [] })
  });

  try {
    const res = await runNightShiftWorkflow("new-run-" + Date.now(), "non-existent-resume-id");
    assert.strictEqual(res.success, true);
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});
