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

const defaultDistricts = [
  "North", "South", "East", "West", "Central",
  ...Array.from({ length: 25 }, (_, index) => `District ${String(index + 6).padStart(2, "0")}`)
];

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

async function seedCentres() {
  const centreRows = Array.from({ length: 450 }, (_, index) => ({
    id: `centre-${String(index + 1).padStart(3, "0")}`,
    district: defaultDistricts[index % defaultDistricts.length],
    groundFloorSeats: 240,
    regularSeats: 2160
  }));
  await prisma.centre.createMany({ data: centreRows, skipDuplicates: true });
  const shiftRows = centreRows.flatMap(centre => Array.from({ length: 6 }, (_, index) => ({
    id: `${centre.id}-shift-${index + 1}`,
    centreId: centre.id,
    name: `Day ${Math.floor(index / 3) + 1} Shift ${(index % 3) + 1}`,
    capacity: 400,
    groundFloorCapacity: 40
  })));
  await prisma.examinationShift.createMany({ data: shiftRows, skipDuplicates: true });
}

async function allocateInTransaction(
  tx: Prisma.TransactionClient,
  input: { applicationId: string; candidateId: string; preferences: string[]; accessibility: { groundFloor: boolean; scribe: boolean } },
  correlation: string
) {
  const existing = await tx.seatAllocation.findUnique({ where: { applicationId: input.applicationId } });
  if (existing) return { allocation: existing, created: false };

  const centres = await tx.centre.findMany({
    where: { district: { in: input.preferences } },
    include: { shifts: true }
  });
  const candidates = centres
    .map(centre => ({ centre, preferenceRank: input.preferences.indexOf(centre.district) }))
    .sort((a, b) => a.preferenceRank - b.preferenceRank || a.centre.id.localeCompare(b.centre.id))
    .flatMap(({ centre }) => centre.shifts.sort((a, b) => a.id.localeCompare(b.id)));

  for (const shift of candidates) {
    const needsGroundFloor = input.accessibility.groundFloor || input.accessibility.scribe;
    const reserved = await tx.examinationShift.updateMany({
      where: {
        id: shift.id,
        used: { lt: shift.capacity },
        ...(needsGroundFloor ? { groundFloorUsed: { lt: shift.groundFloorCapacity } } : {})
      },
      data: { used: { increment: 1 }, ...(needsGroundFloor ? { groundFloorUsed: { increment: 1 } } : {}) }
    });
    if (!reserved.count) continue;

    const allocation = await tx.seatAllocation.create({
      data: {
        applicationId: input.applicationId, candidateId: input.candidateId,
        centreId: shift.centreId, shiftId: shift.id,
        groundFloor: needsGroundFloor, scribe: input.accessibility.scribe
      }
    });
    const event = createEvent("CandidateAllocated", input.applicationId, {
      applicationId: input.applicationId, candidateId: input.candidateId,
      centreId: allocation.centreId, shiftId: allocation.shiftId,
      groundFloor: allocation.groundFloor, scribe: allocation.scribe
    }, correlation);
    await saveOutbox(tx, event);
    return { allocation, created: true };
  }
  return null;
}

app.get("/health", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ status: "ok", service: "allocation", database: "connected" });
  } catch (error) { return next(error); }
});

app.post("/centres", async (req, res, next) => {
  const input = z.object({
    district: z.string().min(1), groundFloorSeats: z.number().int().nonnegative(),
    regularSeats: z.number().int().nonnegative(), shifts: z.array(z.object({
      name: z.string().min(1), capacity: z.number().int().positive(),
      groundFloorCapacity: z.number().int().nonnegative()
    })).min(1)
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const centre = await prisma.centre.create({
      data: {
        id: crypto.randomUUID(), district: input.data.district,
        groundFloorSeats: input.data.groundFloorSeats, regularSeats: input.data.regularSeats,
        shifts: { create: input.data.shifts }
      },
      include: { shifts: true }
    });
    return res.status(201).json(centre);
  } catch (error) { return next(error); }
});

app.post("/allocation/allocate", async (req, res, next) => {
  const input = z.object({
    applicationId: z.string().uuid(), candidateId: z.string().uuid(),
    preferences: z.array(z.string()).length(3)
      .refine(values => new Set(values).size === 3, "District preferences must be unique"),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() })
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const allocation = await prisma.$transaction(tx =>
        allocateInTransaction(tx, input.data, correlationId(req)),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
      if (!allocation) return res.status(409).json({ error: "NO_CAPACITY_FOR_PREFERENCES" });
      return res.status(allocation.created ? 201 : 200).json({
        candidateId: allocation.allocation.candidateId, applicationId: allocation.allocation.applicationId,
        centreId: allocation.allocation.centreId, shiftId: allocation.allocation.shiftId,
        accessibilityAdjusted: allocation.allocation.groundFloor, allocatedAt: allocation.allocation.createdAt.toISOString()
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 3) continue;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const existing = await prisma.seatAllocation.findUnique({ where: { applicationId: input.data.applicationId } });
        if (existing) return res.status(200).json({
          candidateId: existing.candidateId, applicationId: existing.applicationId,
          centreId: existing.centreId, shiftId: existing.shiftId,
          accessibilityAdjusted: existing.groundFloor, allocatedAt: existing.createdAt.toISOString()
        });
      }
      return next(error);
    }
  }
  return res.status(503).json({ error: "ALLOCATION_CONTENTION_RETRY" });
});

app.get("/allocations/:applicationId", async (req, res, next) => {
  try {
    const allocation = await prisma.seatAllocation.findUnique({ where: { applicationId: req.params.applicationId } });
    if (!allocation) return res.status(404).json({ error: "NOT_FOUND" });
    return res.json({
      candidateId: allocation.candidateId, applicationId: allocation.applicationId,
      centreId: allocation.centreId, shiftId: allocation.shiftId,
      accessibilityAdjusted: allocation.groundFloor, allocatedAt: allocation.createdAt.toISOString()
    });
  } catch (error) { return next(error); }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("allocation request failed", error);
  return res.status(500).json({ error: "INTERNAL_ERROR" });
});

async function main() {
  await prisma.$connect();
  await seedCentres();
  const server = app.listen(Number(process.env.PORT || 4103), () => console.log("allocation service listening"));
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
      url: rabbitUrl, queue: "allocation.application-and-payment", routingKeys: ["ApplicationSubmitted", "PaymentCompleted"],
      signal: controller.signal,
      handle: async event => {
        await prisma.$transaction(async tx => {
          const claimed = await tx.processedEvent.createMany({
            data: [{ eventId: event.eventId }], skipDuplicates: true
          });
          if (claimed.count === 0) return;
          if (event.eventType === "ApplicationSubmitted") {
            const payload = z.object({
              applicationId: z.string().uuid(), candidateId: z.string().uuid(), preferences: z.array(z.string()),
              accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() })
            }).parse(event.payload);
            const priorPayment = await tx.paymentConfirmation.findUnique({
              where: { applicationId: payload.applicationId }
            });
            await tx.allocationRequest.upsert({
              where: { applicationId: payload.applicationId },
              create: {
                applicationId: payload.applicationId, candidateId: payload.candidateId,
                preferences: payload.preferences, groundFloor: payload.accessibility.groundFloor,
                scribe: payload.accessibility.scribe, paid: Boolean(priorPayment)
              },
              update: {}
            });
            const request = await tx.allocationRequest.findUnique({ where: { applicationId: payload.applicationId } });
            if (request?.paid) {
              const preferences = z.array(z.string()).parse(request.preferences);
              const allocation = await allocateInTransaction(tx, {
                applicationId: request.applicationId, candidateId: request.candidateId, preferences,
                accessibility: { groundFloor: request.groundFloor, scribe: request.scribe }
              }, event.correlationId);
              if (!allocation) throw new Error(`no seats available for paid application ${request.applicationId}`);
            }
          } else if (event.eventType === "PaymentCompleted") {
            const payload = z.object({ applicationId: z.string().uuid() }).parse(event.payload);
            await tx.paymentConfirmation.upsert({
              where: { applicationId: payload.applicationId },
              create: { applicationId: payload.applicationId, eventId: event.eventId },
              update: {}
            });
            await tx.allocationRequest.updateMany({
              where: { applicationId: payload.applicationId }, data: { paid: true }
            });
            const request = await tx.allocationRequest.findUnique({ where: { applicationId: payload.applicationId } });
            if (request) {
              const preferences = z.array(z.string()).parse(request.preferences);
              const allocation = await allocateInTransaction(tx, {
                applicationId: request.applicationId, candidateId: request.candidateId, preferences,
                accessibility: { groundFloor: request.groundFloor, scribe: request.scribe }
              }, event.correlationId);
              if (!allocation) throw new Error(`no seats available for paid application ${request.applicationId}`);
            }
          }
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
  console.error("allocation service failed to start", error);
  process.exitCode = 1;
});
