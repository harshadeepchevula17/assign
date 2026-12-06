import express from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createEvent, eventEnvelopeSchema, publishPersistent } from "@parikshahub/events";
import crypto from "node:crypto";

const app = express();
app.use(express.json({ limit: "5mb" }));

const candidates = new Map<string, {
  id: string; email: string; passwordHash: string; name: string; role: "candidate";
  accessibility: { groundFloor: boolean; scribe: boolean }; preferences: string[];
}>();
const applications = new Map<string, {
  id: string; candidateId: string; status: "DRAFT" | "SUBMITTED"; preferences: string[];
  accessibility: { groundFloor: boolean; scribe: boolean };
}>();

app.use((req, _res, next) => {
  (req as express.Request & { correlationId: string }).correlationId =
    (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
  next();
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(2)
});

app.post("/register", async (req, res) => {
  const input = registerSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  if ([...candidates.values()].some(c => c.email === input.data.email)) {
    return res.status(409).json({ error: "CANDIDATE_EXISTS" });
  }
  const id = crypto.randomUUID();
  const candidate = {
    id, email: input.data.email, passwordHash: await bcrypt.hash(input.data.password, 10),
    name: input.data.name, role: "candidate" as const,
    accessibility: { groundFloor: false, scribe: false }, preferences: []
  };
  candidates.set(id, candidate);
  const event = createEvent("CandidateRegistered", id, { email: candidate.email, name: candidate.name });
  eventEnvelopeSchema.parse(event);
  return res.status(201).json({ id, email: candidate.email, name: candidate.name });
});

app.post("/login", async (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT" });
  const candidate = [...candidates.values()].find(c => c.email === input.data.email);
  if (!candidate || !(await bcrypt.compare(input.data.password, candidate.passwordHash))) {
    return res.status(401).json({ error: "INVALID_CREDENTIALS" });
  }
  const secret = process.env.JWT_SECRET || "development-secret";
  const token = jwt.sign({ sub: candidate.id, role: candidate.role }, secret, { expiresIn: "8h" });
  return res.json({ token });
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "application" }));

app.get("/candidates/:id", (req, res) => {
  const candidate = candidates.get(req.params.id);
  if (!candidate) return res.status(404).json({ error: "NOT_FOUND" });
  return res.json({ id: candidate.id, email: candidate.email, name: candidate.name,
    accessibility: candidate.accessibility, preferences: candidate.preferences });
});

app.put("/candidates/:id/profile", (req, res) => {
  const candidate = candidates.get(req.params.id);
  if (!candidate) return res.status(404).json({ error: "NOT_FOUND" });
  const input = z.object({
    name: z.string().min(2).optional(),
    preferences: z.array(z.string().min(1)).length(3).optional(),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() }).optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  if (input.data.name) candidate.name = input.data.name;
  if (input.data.preferences) candidate.preferences = input.data.preferences;
  if (input.data.accessibility) candidate.accessibility = input.data.accessibility;
  return res.json({ id: candidate.id, email: candidate.email, name: candidate.name,
    accessibility: candidate.accessibility, preferences: candidate.preferences });
});

app.post("/applications", (req, res) => {
  const input = z.object({
    candidateId: z.string().uuid(),
    preferences: z.array(z.string().min(1)).length(3),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() }).optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  if (!candidates.has(input.data.candidateId)) return res.status(404).json({ error: "CANDIDATE_NOT_FOUND" });
  const id = crypto.randomUUID();
  const application = { id, candidateId: input.data.candidateId, status: "SUBMITTED" as const,
    preferences: input.data.preferences, accessibility: input.data.accessibility || { groundFloor: false, scribe: false } };
  applications.set(id, application);
  return res.status(201).json(application);
});

app.get("/applications/:id", (req, res) => {
  const application = applications.get(req.params.id);
  if (!application) return res.status(404).json({ error: "NOT_FOUND" });
  return res.json(application);
});

const port = Number(process.env.PORT || 4101);
app.listen(port, () => console.log(`application service listening on ${port}`));
