import { runNightShiftWorkflow } from "./orchestration/workflow.js";

async function main() {
  console.log("🌙 Night Shift Tech Debt Crew starting workflow...");
  const result = await runNightShiftWorkflow();
  console.log("✨ Workflow result:", result);
}

main().catch(error => {
  console.error("❌ Workflow failed:", error);
  process.exitCode = 1;
});
