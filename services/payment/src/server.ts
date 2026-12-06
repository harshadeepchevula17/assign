import express from "express";
import { z } from "zod";
import crypto from "node:crypto";

const app = express();
app.use(express.json());

const payments = new Map<string, {
  id: string; applicationId: string; amount: number; status: "INITIATED" | "COMPLETED" | "FAILED";
  callbackIds: Set<string>; waived: boolean;
}>();
const idempotencyKeys = new Map<string, string>();

app.get("/health", (_req, res) => res.json({ status: "ok", service: "payment" }));

app.post("/payments", (req, res) => {
  const input = z.object({
    applicationId: z.string().uuid(),
    idempotencyKey: z.string().min(8),
    waiveFee: z.boolean().optional()
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });

  const existingIdByKey = idempotencyKeys.get(input.data.idempotencyKey);
  if (existingIdByKey) {
    const existing = payments.get(existingIdByKey);
    if (existing) {
      if (existing.applicationId !== input.data.applicationId) {
        return res.status(409).json({ error: "IDEMPOTENCY_KEY_CONFLICT" });
      }
      return res.status(200).json({ id: existing.id, status: existing.status, amount: existing.waived ? 0 : 500,
        duplicate: true });
    }
  }

  for (const payment of payments.values()) {
    if (payment.applicationId === input.data.applicationId) {
      return res.status(200).json({ id: payment.id, status: payment.status, amount: payment.waived ? 0 : 500,
        duplicate: true });
    }
  }
  const id = crypto.randomUUID();
  payments.set(id, {
    id, applicationId: input.data.applicationId, amount: input.data.waiveFee ? 0 : 500,
    status: "INITIATED", callbackIds: new Set(), waived: Boolean(input.data.waiveFee)
  });
  idempotencyKeys.set(input.data.idempotencyKey, id);
  return res.status(201).json({ id, status: "INITIATED", amount: input.data.waiveFee ? 0 : 500 });
});

app.post("/payments/:id/callback", (req, res) => {
  const payment = payments.get(req.params.id);
  if (!payment) return res.status(404).json({ error: "NOT_FOUND" });
  const input = z.object({
    callbackId: z.string().uuid(),
    status: z.enum(["COMPLETED", "FAILED"])
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  if (payment.callbackIds.has(input.data.callbackId)) {
    return res.status(200).json({ id: payment.id, status: payment.status, duplicate: true });
  }
  payment.callbackIds.add(input.data.callbackId);
  if (payment.status !== "COMPLETED") payment.status = input.data.status;
  return res.json({ id: payment.id, status: payment.status, duplicate: false });
});

app.get("/payments/:id", (req, res) => {
  const payment = payments.get(req.params.id);
  if (!payment) return res.status(404).json({ error: "NOT_FOUND" });
  return res.json({ id: payment.id, applicationId: payment.applicationId, amount: payment.waived ? 0 : 500,
    status: payment.status });
});

app.post("/refunds", (req, res) => {
  const input = z.object({ objectionId: z.string().uuid(), amount: z.literal(100),
    idempotencyKey: z.string().min(8) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  return res.status(201).json({ id: crypto.randomUUID(), objectionId: input.data.objectionId,
    amount: 100, status: "COMPLETED" });
});

const port = Number(process.env.PORT || 4102);
app.listen(port, () => console.log(`payment service listening on ${port}`));
