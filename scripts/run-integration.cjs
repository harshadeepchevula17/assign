const { spawn } = require("node:child_process");
const amqp = require("amqplib");
const { PrismaClient: ApplicationClient } = require("../services/application/generated/client");
const { PrismaClient: PaymentClient } = require("../services/payment/generated/client");
const { PrismaClient: AllocationClient } = require("../services/allocation/generated/client");

const urls = {
  APPLICATION_DATABASE_URL: process.env.APPLICATION_DATABASE_URL,
  PAYMENT_DATABASE_URL: process.env.PAYMENT_DATABASE_URL,
  ALLOCATION_DATABASE_URL: process.env.ALLOCATION_DATABASE_URL,
  RABBITMQ_URL: process.env.RABBITMQ_URL
};
const missing = Object.entries(urls).filter(([, value]) => !value).map(([name]) => name);

if (missing.length) {
  console.error(`INFRASTRUCTURE PRECHECK FAILED: set ${missing.join(", ")} to run real PostgreSQL/RabbitMQ integration tests.`);
  process.exit(2);
}

const application = new ApplicationClient({ datasources: { db: { url: urls.APPLICATION_DATABASE_URL } } });
const payment = new PaymentClient({ datasources: { db: { url: urls.PAYMENT_DATABASE_URL } } });
const allocation = new AllocationClient({ datasources: { db: { url: urls.ALLOCATION_DATABASE_URL } } });

async function verifyInfrastructure() {
  const checks = [
    ["Application PostgreSQL schema/migrations", async () => application.processedEvent.count()],
    ["Payment PostgreSQL schema/migrations", async () => payment.payment.count()],
    ["Allocation PostgreSQL schema/migrations", async () => allocation.centre.count()],
    ["RabbitMQ connection", async () => {
      const connection = await amqp.connect(urls.RABBITMQ_URL);
      await connection.close();
    }]
  ];
  const failed = [];
  for (const [name, check] of checks) {
    try {
      await check();
      console.log(`Infrastructure ready: ${name}`);
    } catch (error) {
      failed.push(`${name}: ${error.message}`);
    }
  }
  if (failed.length) {
    console.error("INFRASTRUCTURE PRECHECK FAILED; integration assertions were not run:");
    for (const failure of failed) console.error(`- ${failure}`);
    return false;
  }
  return true;
}

async function runTests() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [
      "--test",
      "test/integration/postgres-rabbitmq.test.cjs",
      "test/integration/service-restart.test.cjs"
    ], {
      stdio: "inherit",
      env: process.env
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code !== 0) console.error("Integration assertions started after infrastructure checks; the test output above contains the actual failure.");
      if (signal) console.error(`Integration runner stopped by ${signal}.`);
      process.exitCode = code ?? 1;
      resolve();
    });
  });
}

async function main() {
  let ready = false;
  try {
    ready = await verifyInfrastructure();
  } finally {
    await Promise.all([
      application.$disconnect(),
      payment.$disconnect(),
      allocation.$disconnect()
    ]);
  }
  if (ready) await runTests();
  else process.exitCode = 2;
}

main().catch(error => {
  console.error("Integration infrastructure check failed:", error);
  process.exitCode = 2;
});
