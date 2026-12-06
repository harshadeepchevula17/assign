const { spawn } = require("node:child_process");

let spawnFailed = false;
const child = spawn("docker", ["compose", "up", "--build", "--wait", "--wait-timeout", "300"], {
  stdio: "inherit"
});

child.once("error", error => {
  spawnFailed = true;
  if (error.code === "ENOENT") {
    console.error("INFRASTRUCTURE PRECHECK FAILED: Docker Compose is unavailable. Install Docker Desktop with Compose v2 and enable its Linux container engine.");
    process.exitCode = 2;
    return;
  }
  console.error("Docker Compose could not be started:", error.message);
  process.exitCode = 2;
});

child.once("exit", (code, signal) => {
  if (spawnFailed) return;
  if (code === 0) {
    console.log("ParikshaHub is running: http://localhost:5173 (gateway readiness verified by Compose).");
    console.log("Stop it with: docker compose down");
    return;
  }
  if (code !== null) process.exitCode = code;
  else {
    console.error(`Docker Compose exited after signal ${signal || "unknown"}.`);
    process.exitCode = 1;
  }
});
