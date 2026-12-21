import { spawn } from "child_process";

const TIRION_EXEC = "C:\\Users\\CHANDU\\AppData\\Local\\Programs\\tirion\\tirion.exe";

/**
 * Invoke the real Tirion CLI using safe argument array execution and the absolute executable path.
 * Never interpolates untrusted strings into a shell command.
 */
export async function invokeTirion(taskPrompt, options = {}) {
  const timeoutMs = options.timeoutMs || 300000;
  const cwd = options.cwd || process.cwd();
  const spawnProcess = options.spawnProcess || spawn;

  console.log("🛠️ Invoking Tirion CLI with absolute executable path...");

  return new Promise((resolve) => {
    const args = ["--prompt", taskPrompt];
    const child = spawnProcess(TIRION_EXEC, args, {
      cwd,
      shell: false,
      env: process.env
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        resolve({
          success: false,
          code: -1,
          stdout,
          stderr: stderr + "\n[Tirion execution timed out]",
          timedOut: true
        });
      } else {
        resolve({
          success: code === 0,
          code: code !== null ? code : -1,
          stdout,
          stderr,
          timedOut: false
        });
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        success: false,
        code: -1,
        stdout,
        stderr: err.message,
        timedOut: false
      });
    });
  });
}
