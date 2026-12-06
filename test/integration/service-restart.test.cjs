const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "../..");

async function findFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

function startService(service, port, databaseUrl) {
  const child = spawn(process.execPath, [`services/${service}/dist/server.js`], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATABASE_URL: databaseUrl },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let logs = "";
  child.stdout.on("data", chunk => { logs += chunk.toString(); });
  child.stderr.on("data", chunk => { logs += chunk.toString(); });
  return { child, logs: () => logs, url: `http://127.0.0.1:${port}` };
}

async function waitForHealth(instance) {
  const deadline = Date.now() + 60_000;
  let lastError = "service did not respond";
  while (Date.now() < deadline) {
    if (instance.child.exitCode !== null) {
      throw new Error(`Service exited before becoming healthy.\n${instance.logs()}`);
    }
    try {
      const response = await fetch(`${instance.url}/health`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
      lastError = `health endpoint returned ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Service health timed out: ${lastError}\n${instance.logs()}`);
}

async function stopService(instance) {
  if (!instance || instance.child.exitCode !== null) return;
  const exited = new Promise(resolve => instance.child.once("exit", resolve));
  instance.child.kill("SIGTERM");
  let timer;
  const timedOut = new Promise(resolve => {
    timer = setTimeout(() => resolve(false), 5000);
  });
  const result = await Promise.race([exited.then(() => true), timedOut]);
  clearTimeout(timer);
  if (!result) {
    instance.child.kill("SIGKILL");
    await exited;
  }
}

test("Application, Payment and Allocation retain committed data after process restarts", { timeout: 240_000 }, async t => {
  const services = [
    { name: "application", databaseUrl: process.env.APPLICATION_DATABASE_URL },
    { name: "payment", databaseUrl: process.env.PAYMENT_DATABASE_URL },
    { name: "allocation", databaseUrl: process.env.ALLOCATION_DATABASE_URL }
  ];
  const instances = new Set();
  t.after(async () => {
    await Promise.all([...instances].map(stopService));
  });

  for (const service of services) {
    const port = await findFreePort();
    const first = startService(service.name, port, service.databaseUrl);
    instances.add(first);
    await waitForHealth(first);

    if (service.name === "application") {
      const email = `restart-${crypto.randomUUID()}@example.com`;
      const created = await fetch(`${first.url}/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password: "Password123", name: "Restart Candidate" })
      });
      assert.equal(created.status, 201);
      const candidate = await created.json();
      const submitted = await fetch(`${first.url}/applications`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          candidateId: candidate.id,
          preferences: ["North", "South", "Central"],
          accessibility: { groundFloor: false, scribe: false }
        })
      });
      assert.equal(submitted.status, 201);
      const application = await submitted.json();

      await stopService(first);
      instances.delete(first);
      const restarted = startService(service.name, port, service.databaseUrl);
      instances.add(restarted);
      await waitForHealth(restarted);
      const candidateAfterRestart = await fetch(`${restarted.url}/candidates/${candidate.id}`);
      const applicationAfterRestart = await fetch(`${restarted.url}/applications/${application.id}`);
      assert.equal(candidateAfterRestart.status, 200);
      assert.equal((await candidateAfterRestart.json()).email, email);
      assert.equal(applicationAfterRestart.status, 200);
      assert.equal((await applicationAfterRestart.json()).id, application.id);
      await stopService(restarted);
      instances.delete(restarted);
    } else if (service.name === "payment") {
      const input = {
        applicationId: crypto.randomUUID(),
        idempotencyKey: `restart-${crypto.randomUUID()}`
      };
      const created = await fetch(`${first.url}/payments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input)
      });
      assert.equal(created.status, 201);
      const payment = await created.json();

      await stopService(first);
      instances.delete(first);
      const restarted = startService(service.name, port, service.databaseUrl);
      instances.add(restarted);
      await waitForHealth(restarted);
      const paymentAfterRestart = await fetch(`${restarted.url}/payments/${payment.id}`);
      assert.equal(paymentAfterRestart.status, 200);
      assert.equal((await paymentAfterRestart.json()).id, payment.id);
      await stopService(restarted);
      instances.delete(restarted);
    } else {
      const applicationId = crypto.randomUUID();
      const candidateId = crypto.randomUUID();
      const allocated = await fetch(`${first.url}/allocation/allocate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          applicationId,
          candidateId,
          preferences: ["North", "South", "Central"],
          accessibility: { groundFloor: false, scribe: false }
        })
      });
      assert.equal(allocated.status, 201);

      await stopService(first);
      instances.delete(first);
      const restarted = startService(service.name, port, service.databaseUrl);
      instances.add(restarted);
      await waitForHealth(restarted);
      const allocationAfterRestart = await fetch(`${restarted.url}/allocations/${applicationId}`);
      assert.equal(allocationAfterRestart.status, 200);
      assert.equal((await allocationAfterRestart.json()).applicationId, applicationId);
      await stopService(restarted);
      instances.delete(restarted);
    }
  }
});
