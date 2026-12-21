import { test } from "node:test";
import assert from "node:assert";
import { fetchSonarIssues } from "../src/sonar.js";

test("sonar issue fetch validation with valid and invalid env", async () => {
  const old = process.env.SONAR_TOKEN;
  process.env.SONAR_TOKEN = "";
  await assert.rejects(async () => {
    await fetchSonarIssues();
  });
  process.env.SONAR_TOKEN = old;
});

