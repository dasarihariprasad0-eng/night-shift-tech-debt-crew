import test from "node:test";
import assert from "node:assert";
import { EventEmitter } from "events";
import { PassThrough } from "stream";
import fs from "fs";
import path from "path";
import { ensureRunsDir, saveCheckpoint, loadCheckpoint, logEvent } from "../src/orchestration/checkpoint.js";
import { fetchSonarIssues } from "../src/sonar.js";
import { invokeTirion } from "../src/integrations/tirion.js";
import { runNightShiftWorkflow } from "../src/orchestration/workflow.js";
import { main, parseArguments, runAutonomousLoop } from "../src/index.js";

// --- 1. Checkpoint & Logging Tests ---
test("Checkpoint & Logging module test - comprehensive paths", async () => {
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

test("SonarQube API scanner test - mock API response with pagination and multiple auth attempts", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token-for-test";

  let callCount = 0;
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    callCount++;
    if (callCount === 1) {
      return { ok: false, status: 401, text: async () => "Unauthorized" };
    }
    return {
      ok: true,
      json: async () => ({
        total: 1,
        issues: [{ key: "ISSUE-MOCK", rule: "js:S123", message: "Mock issue", component: "src/index.js" }]
      })
    };
  };

  try {
    const issues = await fetchSonarIssues();
    assert.strictEqual(issues.length, 1);
    assert.strictEqual(issues[0].key, "ISSUE-MOCK");
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

test("SonarQube API scanner test - all auth attempts fail", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token-for-test";

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 403,
    statusText: "Forbidden",
    text: async () => "Access denied"
  });

  try {
    await assert.rejects(async () => {
      await fetchSonarIssues();
    }, /SonarQube API error \(403\)/);
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

// --- 3. Tirion Integration Tests ---
test("Tirion CLI handles close, spawn error, and timeout events", async () => {
  const createChild = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => {};
    return child;
  };

  const successfulChild = createChild();
  const successPromise = invokeTirion("test prompt", {
    cwd: process.cwd(),
    spawnProcess: (executable, args, options) => {
      assert.match(executable, /tirion\.exe$/);
      assert.deepStrictEqual(args, ["--prompt", "test prompt"]);
      assert.strictEqual(options.shell, false);
      setImmediate(() => {
        successfulChild.stdout.write("output");
        successfulChild.stderr.write("warning");
        successfulChild.emit("close", 0);
      });
      return successfulChild;
    }
  });
  assert.deepStrictEqual(await successPromise, {
    success: true,
    code: 0,
    stdout: "output",
    stderr: "warning",
    timedOut: false
  });

  const failedChild = createChild();
  const failure = await invokeTirion("test prompt", {
    spawnProcess: () => {
      setImmediate(() => failedChild.emit("error", new Error("spawn failed")));
      return failedChild;
    }
  });
  assert.strictEqual(failure.success, false);
  assert.strictEqual(failure.stderr, "spawn failed");

  const timedOutChild = createChild();
  const timeout = await invokeTirion("test prompt", {
    timeoutMs: 1,
    spawnProcess: () => {
      timedOutChild.kill = () => setImmediate(() => timedOutChild.emit("close", null));
      return timedOutChild;
    }
  });
  assert.strictEqual(timeout.timedOut, true);
  assert.strictEqual(timeout.code, -1);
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
    const originalArgv = process.argv;
    process.argv = [process.argv[0], "src/index.js"];
    let res;
    try {
      res = await main();
    } finally {
      process.argv = originalArgv;
    }
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.status, "NO_ISSUES");
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

test("Workflow test - scan failure exception handling", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token";

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 500,
    statusText: "Internal Error",
    text: async () => "Server down"
  });

  try {
    await assert.rejects(async () => {
      await runNightShiftWorkflow("workflow-test-fail-" + Date.now());
    }, /SonarQube API error/);
  } finally {
    global.fetch = originalFetch;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

test("Workflow test - completed run resume path reconstructs invalid report", async () => {
  const runId = "workflow-test-resume-reconstruct-" + Date.now();
  saveCheckpoint(runId, { stage: "COMPLETED", status: "VERIFIED", issues: [{ key: "I1" }], selectedIssue: { key: "I1" } });
  
  const reportPath = path.resolve("runs", `${runId}-report.json`);
  fs.writeFileSync(reportPath, "invalid JSON", "utf-8");
  const originalArgv = process.argv;
  process.argv = [process.argv[0], "src/index.js", "--resume", runId];
  let res;
  try {
    res = await main();
  } finally {
    process.argv = originalArgv;
  }
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, "VERIFIED");
  assert.strictEqual(fs.existsSync(reportPath), true);
});

test("Workflow test - resumed fixed run validates and completes", async () => {
  const runId = "workflow-test-validate-" + Date.now();
  saveCheckpoint(runId, {
    stage: "FIXED_PENDING_VERIFICATION",
    issues: [{ key: "I2" }],
    selectedIssue: { key: "I2" },
    plan: "Already planned",
    tirionResult: { success: true, code: 0, stdout: "", stderr: "" }
  });

  const res = await runNightShiftWorkflow(runId, runId);
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, "VERIFIED");
  assert.strictEqual(res.report.validationExitCode, 0);
});

test("Workflow test - scans, plans, fixes, and validates an issue", async () => {
  const runId = "workflow-test-complete-" + Date.now();
  const validationChild = new EventEmitter();
  validationChild.stdout = new PassThrough();
  validationChild.stderr = new PassThrough();

  const res = await runNightShiftWorkflow(runId, null, {
    fetchIssues: async () => [{
      key: "I3",
      rule: "js:S100",
      message: "Rename symbol",
      component: "src/example.js"
    }],
    getGatewayModel: () => ({ id: "mock-model" }),
    runPlanner: async () => ({ content: "Rename the symbol" }),
    runTirion: async () => ({ success: true, code: 0, stdout: "", stderr: "" }),
    spawnProcess: () => {
      setImmediate(() => validationChild.emit("close", 0));
      return validationChild;
    }
  });

  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, "VERIFIED");
  assert.strictEqual(loadCheckpoint(runId).plan, "Rename the symbol");
});

test("Workflow test - planning and fixing failures persist their stages", async () => {
  const issue = { key: "I4", rule: "js:S100", message: "Rename symbol", component: "src/example.js" };
  const dependencies = {
    fetchIssues: async () => [issue],
    getGatewayModel: () => ({ id: "mock-model" })
  };

  const planningRunId = "workflow-test-planning-fail-" + Date.now();
  await assert.rejects(
    runNightShiftWorkflow(planningRunId, null, {
      ...dependencies,
      runPlanner: async () => { throw new Error("planner failed"); }
    }),
    /planner failed/
  );
  assert.strictEqual(loadCheckpoint(planningRunId).stage, "PLANNING_FAILED");

  const fixingRunId = "workflow-test-fixing-fail-" + Date.now();
  await assert.rejects(
    runNightShiftWorkflow(fixingRunId, null, {
      ...dependencies,
      runPlanner: async () => ({ content: "Plan" }),
      runTirion: async () => ({ success: false, code: 1, stderr: "fix failed" })
    }),
    /Tirion execution failed with code 1/
  );
  assert.strictEqual(loadCheckpoint(fixingRunId).stage, "FIX_FAILED");
});

test("Workflow test - failed syntax validation remains pending", async () => {
  const runId = "workflow-test-validation-fail-" + Date.now();
  const validationChild = new EventEmitter();
  validationChild.stdout = new PassThrough();
  validationChild.stderr = new PassThrough();
  const res = await runNightShiftWorkflow(runId, null, {
    fetchIssues: async () => [{ key: "I5", rule: "js:S100", message: "Rename", component: "src/x.js" }],
    getGatewayModel: () => ({ id: "mock-model" }),
    runPlanner: async () => ({ content: "Plan" }),
    runTirion: async () => ({ success: true, code: 0, stderr: "" }),
    spawnProcess: () => {
      setImmediate(() => validationChild.emit("close", 1));
      return validationChild;
    }
  });

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.status, "FIXED_PENDING_VERIFICATION");
  assert.strictEqual(loadCheckpoint(runId).stage, "FIXED_PENDING_VERIFICATION");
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

// --- 5. Index CLI parseArguments Tests ---
test("Index parseArguments unit tests", async () => {
  const opts1 = parseArguments(["--watch", "--duration-hours", "2", "--interval-minutes", "10"]);
  assert.strictEqual(opts1.watchMode, true);
  assert.strictEqual(opts1.durationHours, 2);
  assert.strictEqual(opts1.intervalMinutes, 10);

  const opts2 = parseArguments(["--resume", "run-123"]);
  assert.strictEqual(opts2.resumeRunId, "run-123");

  const originalExit = process.exit;
  const exitCodes = [];
  process.exit = (code) => { exitCodes.push(code); };

  try {
    parseArguments(["--resume"]);
    parseArguments(["--duration-hours", "0"]);
    parseArguments(["--interval-minutes", "bad"]);
    assert.deepStrictEqual(exitCodes, [1, 1, 1]);
  } finally {
    process.exit = originalExit;
  }
});

test("Index routes watch mode and stops gracefully on SIGINT", async () => {
  const oldToken = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "dummy-token";
  const originalFetch = global.fetch;
  const originalArgv = process.argv;
  const sigintListeners = process.listenerCount("SIGINT");
  const sigtermListeners = process.listenerCount("SIGTERM");
  process.argv = [process.argv[0], "src/index.js", "--watch", "--duration-hours", "1", "--interval-minutes", "15"];
  global.fetch = async () => {
    process.emit("SIGINT");
    return { ok: true, json: async () => ({ total: 0, issues: [] }) };
  };

  try {
    await main();
    assert.strictEqual(process.listenerCount("SIGINT"), sigintListeners);
    assert.strictEqual(process.listenerCount("SIGTERM"), sigtermListeners);
  } finally {
    global.fetch = originalFetch;
    process.argv = originalArgv;
    if (oldToken) process.env.SONAR_TOKEN = oldToken;
    else delete process.env.SONAR_TOKEN;
  }
});

test("Index watch mode finishes immediately when duration has elapsed", async () => {
  await runAutonomousLoop(0, 15);
});
