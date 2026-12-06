import express from "express";
import { z } from "zod";
import crypto from "node:crypto";

const app = express();
app.use(express.json());

type Centre = { id: string; district: string; groundFloorSeats: number; regularSeats: number };
type Shift = { id: string; centreId: string; name: string; capacity: number; used: number };
type Allocation = { candidateId: string; applicationId: string; centreId: string; shiftId: string;
  accessibilityAdjusted: boolean; allocatedAt: string };

const centres = new Map<string, Centre>();
const shifts = new Map<string, Shift>();
const allocations = new Map<string, Allocation>();

function seed() {
  if (centres.size) return;
  for (let index = 1; index <= 30; index++) {
    const district = ["North","South","East","West","Central"][index % 5];
    const centre: Centre = { id: `centre-${index}`, district, groundFloorSeats: 100, regularSeats: 900 };
    centres.set(centre.id, centre);
    shifts.set(`shift-${index}-a`, { id: `shift-${index}-a`, centreId: centre.id, name: "Morning", capacity: 500, used: 0 });
    shifts.set(`shift-${index}-b`, { id: `shift-${index}-b`, centreId: centre.id, name: "Afternoon", capacity: 500, used: 0 });
  }
}
seed();

app.get("/health", (_req, res) => res.json({ status: "ok", service: "allocation", centres: centres.size }));

app.post("/centres", (req, res) => {
  const input = z.object({ district: z.string(), groundFloorSeats: z.number().int().nonnegative(),
    regularSeats: z.number().int().nonnegative() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });
  const id = crypto.randomUUID();
  centres.set(id, { id, ...input.data });
  return res.status(201).json(centres.get(id));
});

app.post("/allocation/allocate", (req, res) => {
  const input = z.object({
    applicationId: z.string().uuid(),
    candidateId: z.string().uuid(),
    preferences: z.array(z.string()).length(3),
    accessibility: z.object({ groundFloor: z.boolean(), scribe: z.boolean() })
  }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "INVALID_INPUT", details: input.error.flatten() });

  const existing = [...allocations.values()].find(a => a.applicationId === input.data.applicationId);
  if (existing) return res.status(200).json(existing);

  const preferred = [...centres.values()].find(c => input.data.preferences.includes(c.district));
  if (!preferred) return res.status(409).json({ error: "NO_CENTRE_AVAILABLE" });
  const candidates = [...shifts.values()].filter(s => s.centreId === preferred.id && s.used < s.capacity)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!candidates.length) return res.status(409).json({ error: "NO_SHIFT_CAPACITY" });
  const shift = candidates[0];
  shift.used++;
  const allocation: Allocation = {
    candidateId: input.data.candidateId, applicationId: input.data.applicationId,
    centreId: preferred.id, shiftId: shift.id,
    accessibilityAdjusted: input.data.accessibility.groundFloor || input.data.accessibility.scribe,
    allocatedAt: new Date().toISOString()
  };
  allocations.set(input.data.applicationId, allocation);
  return res.status(201).json(allocation);
});

app.get("/allocations/:applicationId", (req, res) => {
  const allocation = allocations.get(req.params.applicationId);
  if (!allocation) return res.status(404).json({ error: "NOT_FOUND" });
  return res.json(allocation);
});

const port = Number(process.env.PORT || 4103);
app.listen(port, () => console.log(`allocation service listening on ${port}`));
