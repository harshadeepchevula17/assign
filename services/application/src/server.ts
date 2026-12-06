import express from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Prisma, PrismaClient } from "../generated/client";
import {
  consumeWithRetry,
  createEvent,
  createRabbitPublisher,
  drainOutbox,
  eventEnvelopeSchema,
  EventEnvelope
} from "@parikshahub/events";
import crypto from "node:crypto";

const app = express();
const prisma = new PrismaClient();
app.use(express.json({ limit: "5mb" }));

app.use((req, _res, next) => {
  (req as express.Request & { correlationId: string }).correlationId =
    (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
  next();
});

function requireCandidate(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "UNAUTHENTICATED" });
  }
  try {
    const payload = jwt.verify(
      authorization.slice("Bearer ".length),
      process.env.JWT_SECRET || "development-secret"
    );
    if (typeof payload === "string" || payload.role !== "candidate" || typeof payload.sub !== "string") {
      return res.status(403).json({ error: "FORBIDDEN" });
    }
    (req as express.Request & { candidateId: string }).candidateId = payload.sub;
    return next();
  } catch {
    return res.status(401).json({ error: "INVALID_TOKEN" });
  }
}

const registerSchema = z.object({
  email: z.string().email().transform(value => value.toLowerCase()),
  password: z.string().min(8),
  name: z.string().min(2)
});

async function saveOutbox(tx: Prisma.TransactionClient, event: EventEnvelope) {
  await tx.outboxEvent.create({
    data: {
      id: event.eventId,
      eventType: event.eventType,
      payload: event as unknown as Prisma.InputJsonValue,
      correlationId: event.correlationId
    }
  });
}

app.post("/register", async (req, res, next) => {
  const input = registerSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(input.data.password, 10);
    const event = createEvent("CandidateRegistered", id, {
      email: input.data.email,
      name: input.data.name
    }, (req as express.Request & { correlationId: string }).correlationId);
    await prisma.$transaction(async tx => {
      await tx.candidate.create({ data: { id, email: input.data.email, passwordHash, name: input.data.name } });
      await saveOutbox(tx, event);
    });
    const secret = process.env.JWT_SECRET || "development-secret";
    const token = jwt.sign({ sub: id, role: "candidate" }, secret, { expiresIn: "8h" });
    return res.status(201).json({ id, email: input.data.email, name: input.data.name, token });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "CANDIDATE_EXISTS" });
    }
    return next(error);
  }
});

app.post("/login", async (req, res, next) => {
  const input = z.object({ email: z.string().email().transform(value => value.toLowerCase()), password: z.string() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT" });
  try {
    const candidate = await prisma.candidate.findUnique({ where: { email: input.data.email } });
    if (!candidate || !(await bcrypt.compare(input.data.password, candidate.passwordHash))) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS" });
    }
    const secret = process.env.JWT_SECRET || "development-secret";
    const token = jwt.sign({ sub: candidate.id, role: "candidate" }, secret, { expiresIn: "8h" });
    return res.json({ token, candidateId: candidate.id });
  } catch (error) { return next(error); }
});

app.get("/health", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ status: "ok", service: "application", database: "connected" });
  } catch (error) { return next(error); }
});

app.get("/candidates/:id", requireCandidate, async (req, res, next) => {
  const candidateId = (req as express.Request & { candidateId: string }).candidateId;
  const requestedId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (candidateId !== requestedId) return res.status(403).json({ error: "FORBIDDEN" });
  try {
    const candidate = await prisma.candidate.findUnique({
      where: { id: requestedId },
      include: { preferences: { orderBy: { rank: "asc" } }, accessibility: true }
    });
    if (!candidate) return res.status(404).json({ error: "NOT_FOUND" });
    return res.json({
      id: candidate.id, email: candidate.email, name: candidate.name, photoUrl: candidate.photoUrl,
      preferences: candidate.preferences.map(preference => preference.district),
      accessibility: candidate.accessibility
        ? { groundFloor: candidate.accessibility.groundFloor, scribe: candidate.accessibility.scribe }
        : { groundFloor: false, scribe: false }
    });
  } catch (error) { return next(error); }
});

app.put("/candidates/:id/profile", requireCandidate, async (req, res, next) => {
  const candidateId = (req as express.Request & { candidateId: string }).candidateId;
  const requestedId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (candidateId !== requestedId) return res.status(403).json({ error: "FORBIDDEN" });
  const input = z.object({
    name: z.string().min(2).optional(),
    preferences: z.array(z.string().min(1)).length(3)
      .refine(values => new Set(values).size === 3, "District preferences must be unique").optional(),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() }).optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  try {
    const candidate = await prisma.$transaction(async tx => {
      const current = await tx.candidate.findUnique({ where: { id: requestedId } });
      if (!current) return null;
      await tx.candidate.update({ where: { id: current.id }, data: { name: input.data.name } });
      if (input.data.preferences) {
        await tx.districtPreference.deleteMany({ where: { candidateId: current.id } });
        await tx.districtPreference.createMany({
          data: input.data.preferences.map((district, index) => ({ candidateId: current.id, district, rank: index + 1 }))
        });
      }
      if (input.data.accessibility) {
        await tx.accessibilityRequirement.upsert({
          where: { candidateId: current.id },
          create: { candidateId: current.id, ...input.data.accessibility },
          update: input.data.accessibility
        });
      }
      return tx.candidate.findUnique({
        where: { id: current.id },
        include: { preferences: { orderBy: { rank: "asc" } }, accessibility: true }
      });
    });
    if (!candidate) return res.status(404).json({ error: "NOT_FOUND" });
    return res.json({
      id: candidate.id, email: candidate.email, name: candidate.name,
      preferences: candidate.preferences.map(preference => preference.district),
      accessibility: candidate.accessibility
        ? { groundFloor: candidate.accessibility.groundFloor, scribe: candidate.accessibility.scribe }
        : { groundFloor: false, scribe: false }
    });
  } catch (error) { return next(error); }
});

app.post("/applications", requireCandidate, async (req, res, next) => {
  const candidateId = (req as express.Request & { candidateId: string }).candidateId;
  const input = z.object({
    candidateId: z.string().uuid(),
    preferences: z.array(z.string().min(1)).length(3)
      .refine(values => new Set(values).size === 3, "District preferences must be unique"),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() }).optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  if (candidateId !== input.data.candidateId) return res.status(403).json({ error: "FORBIDDEN" });
  try {
    const id = crypto.randomUUID();
    const accessibility = input.data.accessibility || { groundFloor: false, scribe: false };
    const event = createEvent("ApplicationSubmitted", id, {
      applicationId: id,
      candidateId: input.data.candidateId,
      preferences: input.data.preferences,
      accessibility
    }, (req as express.Request & { correlationId: string }).correlationId);
    const application = await prisma.$transaction(async tx => {
      const candidate = await tx.candidate.findUnique({ where: { id: input.data.candidateId } });
      if (!candidate) return null;
      const created = await tx.application.create({
        data: {
          id, candidateId: candidate.id, status: "SUBMITTED", submittedAt: new Date(),
          preferences: input.data.preferences, groundFloor: accessibility.groundFloor, scribe: accessibility.scribe
        }
      });
      await saveOutbox(tx, event);
      return created;
    });
    if (!application) return res.status(404).json({ error: "CANDIDATE_NOT_FOUND" });
    return res.status(201).json({
      id: application.id, candidateId: application.candidateId, status: application.status,
      preferences: application.preferences, accessibility
    });
  } catch (error) { return next(error); }
});

app.get("/applications/:id", requireCandidate, async (req, res, next) => {
  const candidateId = (req as express.Request & { candidateId: string }).candidateId;
  const requestedId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  try {
    const application = await prisma.application.findUnique({ where: { id: requestedId } });
    if (!application) return res.status(404).json({ error: "NOT_FOUND" });
    if (candidateId !== application.candidateId) return res.status(403).json({ error: "FORBIDDEN" });
    return res.json({
      id: application.id, candidateId: application.candidateId, status: application.status,
      preferences: application.preferences,
      accessibility: { groundFloor: application.groundFloor, scribe: application.scribe }
    });
  } catch (error) { return next(error); }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("application request failed", error);
  return res.status(500).json({ error: "INTERNAL_ERROR" });
});

async function main() {
  await prisma.$connect();
  const port = Number(process.env.PORT || 4101);
  const server = app.listen(port, () => console.log(`application service listening on ${port}`));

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
        const rows = [];
        for (const candidate of candidates) {
          const claim = await prisma.outboxEvent.updateMany({
            where: { id: candidate.id, publishedAt: null, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
            data: { lockedUntil: new Date(now.getTime() + 60_000), attempts: { increment: 1 } }
          });
          if (claim.count === 1) rows.push(candidate);
        }
        return rows;
      },
      markPublished: id => prisma.outboxEvent.updateMany({
        where: { id }, data: { publishedAt: new Date(), lockedUntil: null }
      }),
      publish: publisher,
      signal: controller.signal
    });
    void consumeWithRetry({
      url: rabbitUrl, queue: "application.payment-status", routingKeys: ["PaymentCompleted", "PaymentFailed"],
      signal: controller.signal,
      handle: async event => {
        await prisma.$transaction(async tx => {
          const claimed = await tx.processedEvent.createMany({
            data: [{ eventId: event.eventId }], skipDuplicates: true
          });
          if (claimed.count === 0) return;
          const applicationId = z.string().uuid().parse(event.payload.applicationId);
          await tx.application.updateMany({
            where: { id: applicationId },
            data: { status: event.eventType === "PaymentCompleted" ? "APPROVED" : "PAYMENT_FAILED" }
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
  console.error("application service failed to start", error);
  process.exitCode = 1;
});
