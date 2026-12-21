import { spawn } from "child_process";

console.log("Testing CLI parser logic with invalid duration...");
const child = spawn(process.execPath, ["src/index.js", "--watch", "--duration-hours", "invalid"], { shell: false });
let output = "";
child.stderr.on("data", d => output += d);
child.on("close", (code) => {
  console.log("Exit code (expected 1):", code);
  console.log("Error output captured:", output.includes("Error") ? "PASS" : "FAIL");
});
