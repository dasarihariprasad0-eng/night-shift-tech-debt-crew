import { fetchSonarIssues } from "./sonar.js";

async function test() {
  console.log("Testing SonarQube issue fetch...");
  const issues = await fetchSonarIssues();
  console.log("Fetched issues count:", issues.length);
}

test().catch(err => console.error("Test error:", err));
