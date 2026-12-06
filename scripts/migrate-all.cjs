const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const baseUrl = process.env.DATABASE_URL ||
  `postgresql://${encodeURIComponent(process.env.POSTGRES_USER || "pariksha")}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || "pariksha")}@${process.env.POSTGRES_HOST || "localhost"}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || "parikshahub"}`;
const services = ["application", "payment", "allocation"];

for (const service of services) {
  const url = new URL(baseUrl);
  url.searchParams.set("schema", service);
  const result = spawnSync(process.execPath, [
    path.join(root, "node_modules", "prisma", "build", "index.js"),
    "migrate", "deploy", "--schema", path.join(root, "services", service, "prisma", "schema.prisma")
  ], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "inherit"
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
