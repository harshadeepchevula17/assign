const assert = require("node:assert/strict");

const gateway = "http://localhost:4000";

async function request(path, method = "GET", body) {
  const response = await fetch(`${gateway}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
  return data;
}

async function main() {
  const candidate = await request("/api/application/register", "POST", {
    email: `scenario-${Date.now()}@example.com`,
    password: "Password123",
    name: "Scenario Candidate"
  });
  const application = await request("/api/application/applications", "POST", {
    candidateId: candidate.id,
    preferences: ["North", "South", "Central"],
    accessibility: { groundFloor: true, scribe: false }
  });

  const payment = await request("/api/payment/payments", "POST", {
    applicationId: application.id,
    idempotencyKey: `idem-${candidate.id}`
  });
  const callbackId = "11111111-1111-4111-8111-111111111111";
  await request(`/api/payment/payments/${payment.id}/callback`, "POST", {
    callbackId,
    status: "COMPLETED"
  });
  const duplicateCallback = await request(`/api/payment/payments/${payment.id}/callback`, "POST", {
    callbackId,
    status: "COMPLETED"
  });
  assert.equal(duplicateCallback.duplicate, true);
  assert.equal(duplicateCallback.status, "COMPLETED");

  const allocationBody = {
    applicationId: application.id,
    candidateId: candidate.id,
    preferences: application.preferences,
    accessibility: application.accessibility
  };
  const allocation = await request("/api/allocation/allocation/allocate", "POST", allocationBody);
  const repeatedAllocation = await request("/api/allocation/allocation/allocate", "POST", allocationBody);
  assert.deepEqual(repeatedAllocation, allocation);

  const candidateIds = Array.from({ length: 100 }, (_, index) => `candidate-${index}`);
  await request("/api/admit-card/admit-cards/bulk", "POST", { candidateIds });
  await request("/api/admit-card/admit-cards/worker/crash", "POST");
  const resumedCards = await request("/api/admit-card/admit-cards/bulk/resume", "POST");
  assert.equal(resumedCards.status, "COMPLETED");

  await request("/api/scanning/batches/scene-7/chunks", "POST", {
    chunk: 0, bytes: 1024, sha256: "a".repeat(64)
  });
  const duplicateChunk = await request("/api/scanning/batches/scene-7/chunks", "POST", {
    chunk: 0, bytes: 1024, sha256: "a".repeat(64)
  });
  await request("/api/scanning/batches/scene-7/chunks", "POST", {
    chunk: 1, bytes: 1024, sha256: "b".repeat(64)
  });
  const completeBatch = await request("/api/scanning/batches/scene-7/complete", "POST", {
    chunkCount: 2, corruptImages: 1
  });
  assert.equal(duplicateChunk.duplicate, true);
  assert.equal(completeBatch.status, "COMPLETE");

  await request("/api/scoring/answer-keys", "POST", {
    changes: [
      { question: 1, correct: [1, 2] },
      { question: 2, correct: [3] },
      { question: 3, correct: [4] },
      { question: 150, correct: [1], dropped: true }
    ]
  });
  const answers = Array.from({ length: 150 }, () => 1);
  const rescored = await request("/api/scoring/sheets/sheet-1/score", "POST", {
    answers,
    shiftMean: 40,
    shiftStdDev: 10,
    overallMean: 50,
    overallStdDev: 12
  });
  assert.equal(rescored.keyVersion, 2);
  assert.equal(rescored.reason.some((reason) => reason.includes("Q150")), true);

  console.log(JSON.stringify({
    passed: true,
    scenario: "minimum_scenarios_1_2_4_7_10",
    candidateId: candidate.id,
    applicationId: application.id,
    allocation
  }, null, 2));
}

main().catch(error => {
  console.error(JSON.stringify({ passed: false, error: error.message }, null, 2));
  process.exit(1);
});
