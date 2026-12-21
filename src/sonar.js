const SONAR_HOST = "https://sonarcloud.io";
const PROJECT_KEY = "dasarihariprasad0-eng_night-shift-tech-debt-crew";

/**
 * Fetch unresolved issues from SonarQube Cloud for the project key.
 * Reads SONAR_TOKEN from process.env.
 * Supports both Basic auth and Bearer token auth.
 */
export async function fetchSonarIssues() {
  const token = process.env.SONAR_TOKEN;
  if (!token) {
    throw new Error("SONAR_TOKEN is not set in environment variables.");
  }

  const trimmedToken = token.trim();
  // Try Bearer token or Basic auth (token as username)
  const authHeaders = [
    `Bearer ${trimmedToken}`,
    `Basic ${Buffer.from(trimmedToken + ":").toString("base64")}`,
    `Basic ${Buffer.from(":" + trimmedToken).toString("base64")}`
  ];

  let lastError = null;

  for (const authHeader of authHeaders) {
    try {
      const url = `${SONAR_HOST}/api/issues/search?componentKeys=${encodeURIComponent(PROJECT_KEY)}&resolved=false&p=1&ps=100`;
      const response = await fetch(url, {
        headers: {
          "Authorization": authHeader,
          "Accept": "application/json"
        }
      });

      if (response.ok) {
        const data = await response.json();
        const issues = data.issues || [];
        console.log(`✅ Successfully fetched ${issues.length} unresolved issue(s) from SonarQube Cloud.`);
        return issues;
      } else {
        const text = await response.text();
        lastError = new Error(`SonarQube API error (${response.status}): ${text}`);
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("Failed to authenticate with SonarQube Cloud.");
}
