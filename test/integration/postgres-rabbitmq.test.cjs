const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { PrismaClient: PaymentClient } =
  require("../../services/payment/generated/client");
const { PrismaClient: ApplicationClient, Prisma: ApplicationPrisma } =
  require("../../services/application/generated/client");
const { connectConfirmedChannel, consumeWithRetry, createEvent, publishConfirmed } =
  require("../../packages/events/dist");

const paymentDatabaseUrl = process.env.PAYMENT_DATABASE_URL || process.env.DATABASE_URL;
const applicationDatabaseUrl = process.env.APPLICATION_DATABASE_URL || process.env.DATABASE_URL;
const rabbitUrl = process.env.RABBITMQ_URL;

test("PostgreSQL persists payment state across independent Prisma clients and rolls back outbox atomically", {
  skip: !paymentDatabaseUrl && "Set PAYMENT_DATABASE_URL (or DATABASE_URL) to a migrated PostgreSQL instance"
}, async () => {
  const firstClient = new PaymentClient({ datasources: { db: { url: paymentDatabaseUrl } } });
  const secondClient = new PaymentClient({ datasources: { db: { url: paymentDatabaseUrl } } });
  const applicationId = crypto.randomUUID();
  const idempotencyKey = `integration-${crypto.randomUUID()}`;
  let created;
  try {
    created = await firstClient.payment.create({
      data: { applicationId, idempotencyKey, amount: 500, status: "INITIATED" }
    });
    const observedAfterIndependentConnection = await secondClient.payment.findUnique({
      where: { id: created.id }
    });
    assert.equal(observedAfterIndependentConnection.applicationId, applicationId);
    assert.equal(observedAfterIndependentConnection.amount, 500);

    const rolledBackPaymentId = crypto.randomUUID();
    const rolledBackEventId = crypto.randomUUID();
    await assert.rejects(firstClient.$transaction(async tx => {
      await tx.payment.create({
        data: {
          id: rolledBackPaymentId, applicationId: crypto.randomUUID(), idempotencyKey: `rollback-${crypto.randomUUID()}`,
          amount: 500, status: "INITIATED"
        }
      });
      await tx.outboxEvent.create({
        data: {
          id: rolledBackEventId, eventType: "PaymentInitiated", payload: {},
          correlationId: crypto.randomUUID(), paymentId: rolledBackPaymentId
        }
      });
      throw new Error("force transaction rollback");
    }), /force transaction rollback/);
    assert.equal(await firstClient.payment.findUnique({ where: { id: rolledBackPaymentId } }), null);
    assert.equal(await firstClient.outboxEvent.findUnique({ where: { id: rolledBackEventId } }), null);

    const idempotentPayment = await firstClient.payment.upsert({
      where: { applicationId },
      create: { applicationId, idempotencyKey: `second-key-${crypto.randomUUID()}`, amount: 500, status: "INITIATED" },
      update: {}
    });
    assert.equal(idempotentPayment.id, created.id);
  } finally {
    if (created) await firstClient.payment.delete({ where: { id: created.id } });
    await firstClient.$disconnect();
    await secondClient.$disconnect();
  }
});

test("RabbitMQ redelivers after handler failure and processed-event uniqueness suppresses duplicate effects", {
  skip: (!applicationDatabaseUrl || !rabbitUrl) && "Set APPLICATION_DATABASE_URL (or DATABASE_URL) and RABBITMQ_URL with migrations applied"
}, async () => {
  const appClient = new ApplicationClient({ datasources: { db: { url: applicationDatabaseUrl } } });
  const queue = `integration.dedup.${crypto.randomUUID()}`;
  const event = createEvent("IntegrationProbe", crypto.randomUUID(), { probe: true });
  const controller = new AbortController();
  let attempts = 0;
  let effects = 0;
  let received;
  let resolveDedup;
  const duplicateHandled = new Promise(resolve => { resolveDedup = resolve; });

  const consumerTask = consumeWithRetry({
      url: rabbitUrl, queue, routingKeys: [event.eventType], retryDelaysMs: [100], maxRetries: 1,
      signal: controller.signal,
      handle: async current => {
        attempts++;
        const inserted = await appClient.$transaction(async tx => {
          try {
            await tx.processedEvent.create({ data: { eventId: current.eventId } });
            effects++;
            return true;
          } catch (error) {
            if (error instanceof ApplicationPrisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
            throw error;
          }
        });
        if (attempts === 1) throw new Error("injected post-commit worker crash");
        if (!inserted) resolveDedup();
      }
    });
  void consumerTask.catch(error => {
    if (!controller.signal.aborted) console.error("integration consumer stopped unexpectedly", error);
  });

  let channel;
  try {
    channel = await connectConfirmedChannel(rabbitUrl);
    await new Promise(resolve => setTimeout(resolve, 300));
    await publishConfirmed(channel, event);
    await Promise.race([duplicateHandled, new Promise((_, reject) => {
      received = setTimeout(() => reject(new Error("RabbitMQ retry delivery timed out")), 15_000);
    })]);
    await publishConfirmed(channel, event);
    const duplicateDeadline = Date.now() + 5000;
    while (attempts < 3 && Date.now() < duplicateDeadline) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(attempts >= 2);
    assert.equal(effects, 1);
    const count = await appClient.processedEvent.count({ where: { eventId: event.eventId } });
    assert.equal(count, 1);
  } finally {
    clearTimeout(received);
    controller.abort();
    await channel?.connection.close().catch(() => undefined);
    await appClient.processedEvent.deleteMany({ where: { eventId: event.eventId } });
    await appClient.$disconnect();
  }
});
