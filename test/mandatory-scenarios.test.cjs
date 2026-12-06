const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const gateway = process.env.PARIKSHAHUB_GATEWAY_URL || "http://localhost:4000";
let authToken;

async function request(path, method = "GET", body) {
  const response = await fetch(`${gateway}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(authToken ? { authorization: `Bearer ${authToken}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data };
}

test("Scenario 1: payment retry, failure recovery and duplicate callbacks", async () => {
  const candidate = await request("/api/application/register", "POST", {
    email: `payment-${Date.now()}-${Math.random()}@example.com`,
    password: "Password123",
    name: "Payment Candidate"
  });
  assert.equal(candidate.status, 201);
  authToken = candidate.data.token;
  const application = await request("/api/application/applications", "POST", {
    candidateId: candidate.data.id,
    preferences: ["North", "South", "Central"],
    accessibility: { groundFloor: false, scribe: false }
  });
  assert.equal(application.status, 201);

  const first = await request("/api/payment/payments", "POST", {
    applicationId: application.data.id,
    idempotencyKey: `idem-${candidate.data.id}`
  });
  assert.equal(first.status, 201);
  assert.equal(first.data.amount, 500);

  const repeated = await request("/api/payment/payments", "POST", {
    applicationId: application.data.id,
    idempotencyKey: `idem-${candidate.data.id}`
  });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.data.id, first.data.id);
  assert.equal(repeated.data.duplicate, true);

  const conflict = await request("/api/payment/payments", "POST", {
    applicationId: crypto.randomUUID(),
    idempotencyKey: `idem-${candidate.data.id}`
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.error, "IDEMPOTENCY_KEY_CONFLICT");

  const failedCallback = await request(`/api/payment/payments/${first.data.id}/callback`, "POST", {
    callbackId: crypto.randomUUID(), status: "FAILED"
  });
  assert.equal(failedCallback.status, 200);
  assert.equal(failedCallback.data.status, "FAILED");

  const successCallbackId = crypto.randomUUID();
  const callbackOne = await request(`/api/payment/payments/${first.data.id}/callback`, "POST", {
    callbackId: successCallbackId, status: "COMPLETED"
  });
  const callbackTwo = await request(`/api/payment/payments/${first.data.id}/callback`, "POST", {
    callbackId: successCallbackId, status: "COMPLETED"
  });
  assert.equal(callbackOne.status, 200);
  assert.equal(callbackTwo.status, 200);
  assert.equal(callbackTwo.data.status, "COMPLETED");
  assert.equal(callbackTwo.data.duplicate, true);

  const late = await request(`/api/payment/payments/${first.data.id}/callback`, "POST", {
    callbackId: successCallbackId, status: "COMPLETED"
  });
  assert.equal(late.data.duplicate, true);
  assert.equal(late.data.status, "COMPLETED");
});

test("Scenario 2: deterministic, capacity-safe allocation", async () => {
  const applicationId = crypto.randomUUID();
  const candidateId = crypto.randomUUID();
  const input = {
    applicationId,
    candidateId,
    preferences: ["North", "South", "Central"],
    accessibility: { groundFloor: true, scribe: false }
  };
  const noCapacity = await request("/api/allocation/allocation/allocate", "POST", {
    ...input,
    preferences: ["Unknown North", "Unknown South", "Unknown Central"]
  });
  assert.equal(noCapacity.status, 409);
  assert.equal(noCapacity.data.error, "NO_CAPACITY_FOR_PREFERENCES");

  const first = await request("/api/allocation/allocation/allocate", "POST", input);
  const second = await request("/api/allocation/allocation/allocate", "POST", input);
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.deepEqual(second.data, first.data);
  assert.equal(second.data.accessibilityAdjusted, true);
});

test("Scenario 4: admit-card crash checkpoint and resume without duplicates", async () => {
  const candidateIds = Array.from({ length: 100 }, (_, index) => `candidate-${index}`);
  const invalidBulk = await request("/api/admit-card/admit-cards/bulk", "POST", { candidateIds: [] });
  assert.equal(invalidBulk.status, 400);

  const bulk = await request("/api/admit-card/admit-cards/bulk", "POST", { candidateIds });
  assert.equal(bulk.status, 200);
  assert.equal(bulk.data.status, "GENERATING");
  assert.equal(bulk.data.checkpoint, 50);

  const crash = await request("/api/admit-card/admit-cards/worker/crash", "POST");
  assert.equal(crash.data.crashed, true);
  assert.equal(crash.data.checkpoint, 50);

  const resume = await request("/api/admit-card/admit-cards/bulk/resume", "POST");
  assert.equal(resume.status, 200);
  assert.equal(resume.data.status, "COMPLETED");
  assert.equal(resume.data.resumed, 50);
  assert.equal(resume.data.checkpoint, 100);

  const first = await request("/api/admit-card/admit-cards/candidate-0");
  const repeatedResume = await request("/api/admit-card/admit-cards/bulk/resume", "POST");
  const repeatedVerify = await request("/api/admit-card/admit-cards/candidate-0/verify");
  assert.equal(first.status, 200);
  assert.equal(first.data.version, 1);
  assert.equal(repeatedResume.data.resumed, 0);
  assert.equal(repeatedVerify.data.valid, true);
});

test("Scenario 7: resumable duplicate scan chunk upload", async () => {
  const batchId = `batch-${crypto.randomUUID()}`;
  const chunkZero = await request(`/api/scanning/batches/${batchId}/chunks`, "POST", {
    chunk: 0, bytes: 1024, sha256: "a".repeat(64)
  });
  assert.equal(chunkZero.status, 200);

  const resumed = await request(`/api/scanning/batches/${batchId}/chunks`, "POST", {
    chunk: 0, bytes: 1024, sha256: "a".repeat(64)
  });
  assert.equal(resumed.data.duplicate, true);

  const incomplete = await request(`/api/scanning/batches/${batchId}/complete`, "POST", {
    chunkCount: 2, corruptImages: 1
  });
  assert.equal(incomplete.status, 409);
  assert.deepEqual(incomplete.data.missing, [1]);

  await request(`/api/scanning/batches/${batchId}/chunks`, "POST", {
    chunk: 1, bytes: 1024, sha256: "b".repeat(64)
  });
  const complete = await request(`/api/scanning/batches/${batchId}/complete`, "POST", {
    chunkCount: 2, corruptImages: 1
  });
  assert.equal(complete.status, 200);
  assert.equal(complete.data.status, "COMPLETE");
  assert.equal(complete.data.corruptIsolated, 1);
});

test("Scenario 10: revised key, dropped question, re-score and normalization", async () => {
  const sheetId = `sheet-${crypto.randomUUID()}`;
  const answers = Array.from({ length: 150 }, () => 1);
  const invalidScore = await request(`/api/scoring/sheets/${sheetId}/score`, "POST", {
    answers: answers.slice(1),
    shiftMean: 40,
    shiftStdDev: 10,
    overallMean: 50,
    overallStdDev: 12
  });
  assert.equal(invalidScore.status, 400);

  const baselineKey = await request("/api/scoring/answer-keys", "POST", {
    changes: [
      { question: 1, correct: [2] },
      { question: 150, correct: [1] }
    ]
  });
  assert.equal(baselineKey.status, 200);

  const initial = await request(`/api/scoring/sheets/${sheetId}/score`, "POST", {
    answers,
    shiftMean: 40,
    shiftStdDev: 10,
    overallMean: 50,
    overallStdDev: 12
  });
  assert.equal(initial.status, 201);
  assert.equal(initial.data.keyVersion, baselineKey.data.keyVersion);

  const published = await request("/api/scoring/answer-keys", "POST", {
    changes: [
      { question: 1, correct: [1, 2] },
      { question: 2, correct: [3] },
      { question: 3, correct: [4] },
      { question: 150, correct: [1], dropped: true }
    ]
  });
  assert.equal(published.status, 200);
  assert.equal(typeof published.data.keyVersion, "number");
  assert.equal(published.data.keyVersion, baselineKey.data.keyVersion + 1);

  const score = await request(`/api/scoring/sheets/${sheetId}/score`, "POST", {
    answers,
    shiftMean: 40,
    shiftStdDev: 10,
    overallMean: 50,
    overallStdDev: 12
  });
  assert.equal(score.status, 201);
  assert.equal(score.data.keyVersion, published.data.keyVersion);
  assert.notEqual(score.data.raw, initial.data.raw);
  assert.equal(score.data.reason.some(reason => reason.includes("Q150")), true);

  const repeated = await request(`/api/scoring/sheets/${sheetId}/score`, "POST", {
    answers,
    shiftMean: 40,
    shiftStdDev: 10,
    overallMean: 50,
    overallStdDev: 12
  });
  assert.equal(repeated.status, 201);
  assert.deepEqual(repeated.data, score.data);
});
