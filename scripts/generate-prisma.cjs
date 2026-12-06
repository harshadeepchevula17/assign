const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const schemas = [
  "services/application/prisma/schema.prisma",
  "services/payment/prisma/schema.prisma",
  "services/allocation/prisma/schema.prisma"
];
const env = {
  ...process.env,
  PRISMA_CLI_QUERY_ENGINE_TYPE: "wasm",
  DATABASE_URL: process.env.DATABASE_URL || "postgresql://pariksha:pariksha@localhost:5432/parikshahub"
};

for (const schema of schemas) {
  const result = spawnSync(process.execPath, [
    path.join(root, "node_modules", "prisma", "build", "index.js"),
    "generate", "--schema", path.join(root, schema)
  ], { cwd: root, env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
