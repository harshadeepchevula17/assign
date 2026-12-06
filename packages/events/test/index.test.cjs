const test = require("node:test");
const assert = require("node:assert/strict");
const { createEvent, eventEnvelopeSchema } = require("../dist");

test("event envelope is valid", () => {
  const event = createEvent(
    "PaymentCompleted",
    "payment-1",
    { amount: 500 },
    "11111111-1111-4111-8111-111111111111"
  );
  assert.equal(eventEnvelopeSchema.safeParse(event).success, true);
});

test("event IDs remain unique", () => {
  const first = createEvent("CandidateRegistered", "candidate-1", {});
  const second = createEvent("CandidateRegistered", "candidate-1", {});
  assert.notEqual(first.eventId, second.eventId);
});
