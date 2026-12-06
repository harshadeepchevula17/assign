const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const services = ["application", "payment", "allocation"];
for (const service of services) {
  const serviceRoot = path.join(root, "services", service);
  const migrationDir = path.join(serviceRoot, "prisma", "migrations", "0001_initial");
  fs.mkdirSync(migrationDir, { recursive: true });
  const result = spawnSync(process.execPath, [
    path.join(root, "node_modules", "prisma", "build", "index.js"),
    "migrate", "diff", "--from-empty", "--to-schema-datamodel",
    path.join(serviceRoot, "prisma", "schema.prisma"), "--script"
  ], {
    cwd: root,
    env: {
      ...process.env,
      PRISMA_CLI_QUERY_ENGINE_TYPE: "wasm",
      DATABASE_URL: `postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=${service}`
    },
    encoding: "utf8"
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    process.exit(result.status || 1);
  }
  const capacityConstraints = service === "allocation" ? `
-- Enforce seat counters at the database boundary as well as in allocation transactions.
ALTER TABLE "ExaminationShift"
  ADD CONSTRAINT "ExaminationShift_capacity_check"
  CHECK ("used" >= 0 AND "used" <= "capacity");
ALTER TABLE "ExaminationShift"
  ADD CONSTRAINT "ExaminationShift_ground_floor_capacity_check"
  CHECK ("groundFloorUsed" >= 0 AND "groundFloorUsed" <= "groundFloorCapacity");
` : "";
  const migration = `${result.stdout.trimEnd()}${capacityConstraints}`.trimEnd() + "\n";
  fs.writeFileSync(path.join(migrationDir, "migration.sql"), migration);
  fs.writeFileSync(path.join(serviceRoot, "prisma", "migrations", "migration_lock.toml"), 'provider = "postgresql"\n');
  console.log(`Created initial ${service} migration`);
}
