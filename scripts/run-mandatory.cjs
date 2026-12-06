const { spawn } = require("node:child_process");

const gatewayUrl = process.env.PARIKSHAHUB_GATEWAY_URL || "http://localhost:4000";
const readyUrl = new URL("/ready", gatewayUrl);
const timeoutMs = Number(process.env.PARIKSHAHUB_HEALTH_TIMEOUT_MS || 15000);
const deadline = Date.now() + timeoutMs;
let lastResult = "gateway did not respond";

async function checkReady() {
  try {
    const response = await fetch(readyUrl, { signal: AbortSignal.timeout(2500) });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status === "ready") return true;
    lastResult = JSON.stringify(body);
  } catch (error) {
    lastResult = error.message;
  }
  return false;
}

async function main() {
  while (Date.now() < deadline) {
    if (await checkReady()) {
      console.log(`Infrastructure ready at ${readyUrl}; running mandatory scenarios.`);
      await runTests();
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.error(`INFRASTRUCTURE PRECHECK FAILED: ${readyUrl} did not report all services ready within ${timeoutMs}ms.`);
  console.error(`Last readiness result: ${lastResult}`);
  console.error("Start the complete stack with `npm run start:all`, then rerun `npm run test:mandatory`.");
  process.exitCode = 2;
}

function runTests() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--test", "test/mandatory-scenarios.test.cjs"], {
      stdio: "inherit",
      env: process.env
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) {
        console.log("Mandatory scenario assertions completed.");
        resolve();
      } else {
        console.error("Scenario execution began with healthy prerequisites; failures below are test/runtime failures, not a startup precheck failure.");
        process.exitCode = code ?? 1;
        if (signal) console.error(`Scenario runner stopped by ${signal}.`);
        resolve();
      }
    });
  });
}

main().catch(error => {
  console.error("Could not run mandatory scenarios:", error);
  process.exitCode = 1;
});
