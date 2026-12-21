import { runNightShiftWorkflow } from "./orchestration/workflow.js";
import { logEvent, ensureRunsDir } from "./orchestration/checkpoint.js";
import path from "path";

export function parseArguments(argv = process.argv.slice(2)) {
  const args = argv;
  let resumeRunId = null;
  let watchMode = false;
  let durationHours = 6;
  let intervalMinutes = 15;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--resume") {
      resumeRunId = args[i + 1];
      if (!resumeRunId) {
        console.error("❌ Error: --resume requires a RUN_ID argument.");
        process.exit(1);
      }
      i++;
    } else if (args[i] === "--watch") {
      watchMode = true;
    } else if (args[i] === "--duration-hours") {
      const val = Number.parseFloat(args[i + 1]);
      if (Number.isNaN(val) || !Number.isFinite(val) || val <= 0) {
        console.error("❌ Error: --duration-hours requires a positive finite number.");
        process.exit(1);
      }
      durationHours = val;
      i++;
    } else if (args[i] === "--interval-minutes") {
      const val = Number.parseFloat(args[i + 1]);
      if (Number.isNaN(val) || !Number.isFinite(val) || val <= 0) {
        console.error("❌ Error: --interval-minutes requires a positive finite number.");
        process.exit(1);
      }
      intervalMinutes = val;
      i++;
    }
  }

  return { resumeRunId, watchMode, durationHours, intervalMinutes };
}

async function handleResume(resumeRunId) {
  console.log(`🌙 Night Shift Tech Debt Crew resuming run: ${resumeRunId}...`);
  const result = await runNightShiftWorkflow(resumeRunId, resumeRunId);
  console.log("✨ Resumed workflow result:", result);
  return result;
}

async function handleWorkflowRun() {
  console.log("🌙 Night Shift Tech Debt Crew starting workflow...");
  const result = await runNightShiftWorkflow();
  console.log("✨ Workflow result:", result);
  return result;
}

class ShutdownManager {
  constructor() {
    this.isShuttingDown = false;
  }

  handleShutdown(sessionRunId, signal) {
    if (this.isShuttingDown) {
      console.log("\n⚠️ Force quitting...");
      process.exit(1);
    }
    this.isShuttingDown = true;
    console.log(`\n🛑 Graceful shutdown requested (${signal}). Waiting for current cycle to finish...`);
    logEvent(sessionRunId, "SHUTDOWN_REQUESTED", { signal });
  }
}

export async function runAutonomousLoop(durationHours, intervalMinutes) {
  ensureRunsDir();
  const sessionRunId = "session-" + Date.now();
  console.log(`🌙🌙 Night Shift Autonomous Mode Started 🌙🌙`);
  console.log(`⏱️ Duration: ${durationHours} hour(s) | Interval: ${intervalMinutes} minute(s) | Session ID: ${sessionRunId}`);

  const startTime = Date.now();
  const maxDurationMs = durationHours * 3600 * 1000;
  const intervalMs = intervalMinutes * 60 * 1000;

  const shutdownManager = new ShutdownManager();

  const handleSigint = () => shutdownManager.handleShutdown(sessionRunId, "SIGINT");
  const handleSigterm = () => shutdownManager.handleShutdown(sessionRunId, "SIGTERM");
  process.on("SIGINT", handleSigint);
  process.on("SIGTERM", handleSigterm);

  let cycleCount = 0;
  let shouldContinue = true;

  while (shouldContinue) {
    const elapsedMs = Date.now() - startTime;
    if (elapsedMs >= maxDurationMs) {
      console.log(`⏱️ Configured duration of ${durationHours} hour(s) reached. Stopping autonomous mode.`);
      logEvent(sessionRunId, "DURATION_REACHED", { elapsedHours: elapsedMs / 3600000 });
      break;
    }

    cycleCount++;
    const cycleRunId = `run-${Date.now()}-c${cycleCount}`;
    const cycleStartTimeIso = new Date().toISOString();
    console.log(`\n--- Starting Autonomous Cycle #${cycleCount} (Run ID: ${cycleRunId}) at ${cycleStartTimeIso} ---`);
    logEvent(sessionRunId, "CYCLE_START", { cycleCount, cycleRunId, cycleStartTime: cycleStartTimeIso });

    const cycleStartTimestamp = Date.now();
    let cycleResult = null;
    let cycleError = null;

    try {
      cycleResult = await runNightShiftWorkflow(cycleRunId);
    } catch (err) {
      cycleError = err.message;
      console.error(`❌ Cycle #${cycleCount} failed:`, cycleError);
    }

    const cycleEndTimeIso = new Date().toISOString();
    const cycleDurationMs = Date.now() - cycleStartTimestamp;

    logEvent(sessionRunId, "CYCLE_COMPLETE", {
      cycleCount,
      cycleRunId,
      cycleStartTime: cycleStartTimeIso,
      cycleEndTime: cycleEndTimeIso,
      durationMs: cycleDurationMs,
      success: !cycleError,
      result: cycleResult,
      error: cycleError
    });

    if (cycleError) {
      console.log(`❌ Cycle #${cycleCount} completed with error in ${Math.round(cycleDurationMs / 1000)}s.`);
    } else {
      console.log(`✅ Cycle #${cycleCount} completed successfully in ${Math.round(cycleDurationMs / 1000)}s.`);
    }

    shouldContinue = !shutdownManager.isShuttingDown;
    if (!shouldContinue) {
      break;
    }

    const currentElapsed = Date.now() - startTime;
    const remainingDurationMs = maxDurationMs - currentElapsed;
    if (remainingDurationMs <= 0) {
      console.log(`⏱️ Configured duration reached after cycle completion.`);
      break;
    }

    const nextInterval = Math.min(intervalMs, remainingDurationMs);
    const nextTimeStr = new Date(Date.now() + nextInterval).toLocaleTimeString();
    console.log(`⏳ Elapsed: ${Math.round(currentElapsed / 60000)}m / Remaining: ${Math.round(remainingDurationMs / 60000)}m. Next cycle at ~${nextTimeStr}.`);
    logEvent(sessionRunId, "SLEEPING", { intervalMinutes, remainingDurationMs, nextScheduled: nextTimeStr });

    const sleepStart = Date.now();
    const sleepSliceMs = 1000;
    while ((Date.now() - sleepStart) < nextInterval && shouldContinue) {
      await new Promise(resolve => setTimeout(resolve, sleepSliceMs));
      shouldContinue = !shutdownManager.isShuttingDown;
    }

    shouldContinue = !shutdownManager.isShuttingDown;
  }

  console.log("🌙 Night Shift Autonomous Mode finished gracefully.");
  logEvent(sessionRunId, "SESSION_FINISHED", { totalCycles: cycleCount });
  process.removeListener("SIGINT", handleSigint);
  process.removeListener("SIGTERM", handleSigterm);
}

export async function main() {
  const { resumeRunId, watchMode, durationHours, intervalMinutes } = parseArguments();

  if (resumeRunId) {
    return await handleResume(resumeRunId);
  }

  if (!watchMode) {
    return await handleWorkflowRun();
  }

  return await runAutonomousLoop(durationHours, intervalMinutes);
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.url.replace(/^file:\/\/\/?/, ""));
if (isDirectExecution) {
  main().catch(error => {
    console.error("❌ Workflow failed:", error);
    process.exitCode = 1;
  });
}
