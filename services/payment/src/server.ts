import express from "express";
import { z } from "zod";
import crypto from "node:crypto";
import { Prisma, PrismaClient } from "../generated/client";
import {
  consumeWithRetry, createEvent, createRabbitPublisher, drainOutbox, EventEnvelope
} from "@parikshahub/events";

const app = express();
const prisma = new PrismaClient();
app.use(express.json());

function correlationId(req: express.Request) {
  return (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
}

async function saveOutbox(tx: Prisma.TransactionClient, event: EventEnvelope) {
  await tx.outboxEvent.create({
    data: {
      id: event.eventId, eventType: event.eventType,
      payload: event as unknown as Prisma.InputJsonValue, correlationId: event.correlationId
    }
  });
}

app.get("/health", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ status: "ok", service: "payment", database: "connected" });
  } catch (error) { return next(error); }
});

app.post("/payments", async (req, res, next) => {
  const input = z.object({
    applicationId: z.string().uuid(),
    idempotencyKey: z.string().min(8),
    waiveFee: z.boolean().optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const existingByKey = await prisma.payment.findUnique({ where: { idempotencyKey: input.data.idempotencyKey } });
    if (existingByKey) {
      if (existingByKey.applicationId !== input.data.applicationId) {
        return res.status(409).json({ error: "IDEMPOTENCY_KEY_CONFLICT" });
      }
      return res.status(200).json({
        id: existingByKey.id, status: existingByKey.status, amount: existingByKey.amount, duplicate: true
      });
    }
    const existingByApplication = await prisma.payment.findUnique({ where: { applicationId: input.data.applicationId } });
    if (existingByApplication) {
      return res.status(200).json({
        id: existingByApplication.id, status: existingByApplication.status, amount: existingByApplication.amount,
        duplicate: true
      });
    }
    const created = await prisma.$transaction(async tx => {
      const payment = await tx.payment.create({
        data: {
          applicationId: input.data.applicationId,
          idempotencyKey: input.data.idempotencyKey,
          amount: input.data.waiveFee ? 0 : 500,
          status: input.data.waiveFee ? "COMPLETED" : "INITIATED",
          waived: Boolean(input.data.waiveFee)
        }
      });
      const event = createEvent(
        input.data.waiveFee ? "PaymentCompleted" : "PaymentInitiated",
        payment.id,
        { paymentId: payment.id, applicationId: payment.applicationId, amount: payment.amount, waived: payment.waived },
        correlationId(req)
      );
      await saveOutbox(tx, event);
      return payment;
    });
    return res.status(201).json({ id: created.id, status: created.status, amount: created.amount });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const byKey = await prisma.payment.findUnique({ where: { idempotencyKey: input.data.idempotencyKey } });
      if (byKey && byKey.applicationId !== input.data.applicationId) {
        return res.status(409).json({ error: "IDEMPOTENCY_KEY_CONFLICT" });
      }
      const current = await prisma.payment.findUnique({ where: { applicationId: input.data.applicationId } });
      if (current) return res.status(200).json({
        id: current.id, status: current.status, amount: current.amount, duplicate: true
      });
    }
    return next(error);
  }
});

app.post("/payments/:id/callback", async (req, res, next) => {
  const input = z.object({
    callbackId: z.string().uuid(),
    status: z.enum(["COMPLETED", "FAILED"])
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const updated = await prisma.$transaction(async tx => {
      const payment = await tx.payment.findUnique({ where: { id: req.params.id } });
      if (!payment) return null;
      const prior = await tx.paymentTransaction.findUnique({ where: { callbackId: input.data.callbackId } });
      if (prior) return { payment, duplicate: true };
      await tx.paymentTransaction.create({
        data: { paymentId: payment.id, callbackId: input.data.callbackId, status: input.data.status }
      });
      const nextStatus = payment.status === "COMPLETED" ? "COMPLETED" : input.data.status;
      const changed = await tx.payment.update({ where: { id: payment.id }, data: { status: nextStatus } });
      if (payment.status !== "COMPLETED" && nextStatus === "COMPLETED") {
        const event = createEvent("PaymentCompleted", payment.id, {
          paymentId: payment.id, applicationId: payment.applicationId, amount: payment.amount
        }, correlationId(req));
        await saveOutbox(tx, event);
      } else if (payment.status !== "COMPLETED" && nextStatus === "FAILED") {
        const event = createEvent("PaymentFailed", payment.id, {
          paymentId: payment.id, applicationId: payment.applicationId, amount: payment.amount
        }, correlationId(req));
        await saveOutbox(tx, event);
      }
      return { payment: changed, duplicate: false };
    });
    if (!updated) return res.status(404).json({ error: "NOT_FOUND" });
    return res.status(200).json({
      id: updated.payment.id, status: updated.payment.status, duplicate: updated.duplicate
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
      if (payment) return res.status(200).json({ id: payment.id, status: payment.status, duplicate: true });
    }
    return next(error);
  }
});

app.get("/payments/:id", async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
    if (!payment) return res.status(404).json({ error: "NOT_FOUND" });
    return res.json({
      id: payment.id, applicationId: payment.applicationId, amount: payment.amount,
      status: payment.status, waived: payment.waived
    });
  } catch (error) { return next(error); }
});

app.post("/refunds", async (req, res, next) => {
  const input = z.object({
    objectionId: z.string().uuid(), amount: z.literal(100), idempotencyKey: z.string().min(8)
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const refund = await prisma.refund.upsert({
      where: { objectionId: input.data.objectionId },
      create: { objectionId: input.data.objectionId, amount: 100, status: "COMPLETED" },
      update: {}
    });
    return res.status(200).json({
      id: refund.id, objectionId: refund.objectionId, amount: refund.amount, status: refund.status
    });
  } catch (error) { return next(error); }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("payment request failed", error);
  return res.status(500).json({ error: "INTERNAL_ERROR" });
});

async function main() {
  await prisma.$connect();
  const server = app.listen(Number(process.env.PORT || 4102), () => console.log("payment service listening"));
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  const rabbitUrl = process.env.RABBITMQ_URL;
  if (rabbitUrl) {
    const publisher = createRabbitPublisher(rabbitUrl);
    void drainOutbox({
      fetch: async () => {
        const now = new Date();
        const candidates = await prisma.outboxEvent.findMany({
          where: { publishedAt: null, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
          orderBy: { createdAt: "asc" }, take: 100
        });
        const claimed = [];
        for (const candidate of candidates) {
          const result = await prisma.outboxEvent.updateMany({
            where: { id: candidate.id, publishedAt: null, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
            data: { lockedUntil: new Date(now.getTime() + 60_000), attempts: { increment: 1 } }
          });
          if (result.count === 1) claimed.push(candidate);
        }
        return claimed;
      },
      markPublished: id => prisma.outboxEvent.updateMany({
        where: { id }, data: { publishedAt: new Date(), lockedUntil: null }
      }),
      publish: publisher, signal: controller.signal
    });
    void consumeWithRetry({
      url: rabbitUrl, queue: "payment.application-submitted", routingKeys: ["ApplicationSubmitted"],
      signal: controller.signal,
      handle: async event => {
        await prisma.$transaction(async tx => {
          const claimed = await tx.processedEvent.createMany({
            data: [{ eventId: event.eventId }], skipDuplicates: true
          });
          if (claimed.count === 0) return;
          const payload = z.object({
            applicationId: z.string().uuid(), candidateId: z.string().uuid(),
            preferences: z.array(z.string()), accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() })
          }).parse(event.payload);
          await tx.applicationReference.upsert({
            where: { id: payload.applicationId },
            create: {
              id: payload.applicationId, candidateId: payload.candidateId,
              preferences: payload.preferences, groundFloor: payload.accessibility.groundFloor,
              scribe: payload.accessibility.scribe
            },
            update: {}
          });
        });
      }
    });
  }
  controller.signal.addEventListener("abort", () => {
    server.close();
    void prisma.$disconnect();
  }, { once: true });
}

main().catch(error => {
  console.error("payment service failed to start", error);
  process.exitCode = 1;
});
