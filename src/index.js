import { gatewayModel, runAgent } from "@future-agi/omega-core";

async function main() {
  console.log("🌙 Night Shift Tech Debt Crew starting...");

  const provider = gatewayModel();

  const scanner = {
    name: "Tech Debt Scanner",
    instructions: `
      You are a software quality analysis agent.
      Explain how to identify technical debt using SonarQube.
      Do not invent scan results.
      For now, explain the scanning workflow.
    `,
    model: provider.id
  };

  console.log("🤖 Starting Scanner Agent...");

  const result = await runAgent(
    scanner,
    "Introduce yourself and explain your role in the Night Shift Tech Debt Crew.",
    { providers: [provider] }
  );

  console.log("\n===== AGENT RESPONSE =====\n");
  console.log(result.content);
  console.log("\n===== AGENT FINISHED =====");
}

main().catch(error => {
  console.error("Agent failed:", error);
  process.exitCode = 1;
});
