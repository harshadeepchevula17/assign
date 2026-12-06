const { spawn } = require("node:child_process");
const workspace = process.env.SERVICE_WORKSPACE;
if (!workspace) throw new Error("SERVICE_WORKSPACE must be set");

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", args, { stdio: "inherit", env: process.env, shell: process.platform === "win32" });
    const forwardSignal = signal => child.kill(signal);
    process.once("SIGINT", forwardSignal);
    process.once("SIGTERM", forwardSignal);
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      process.removeListener("SIGINT", forwardSignal);
      process.removeListener("SIGTERM", forwardSignal);
      if (code === 0) resolve();
      else reject(new Error(`npm ${args.join(" ")} exited with ${signal || code}`));
    });
  });
}

async function main() {
  if (process.env.RUN_MIGRATIONS === "true") await run(["run", "db:migrate", "--workspace", workspace]);
  await run(["run", "start", "--workspace", workspace]);
}

main().catch(error => {
  console.error("service container startup failed", error);
  process.exitCode = 1;
});
