import express from "express";
import crypto from "node:crypto";

const app = express();
app.use(express.json({ limit: "5mb" }));

app.use((req, res, next) => {
  const correlationId = (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
  res.setHeader("x-correlation-id", correlationId);
  res.locals.correlationId = correlationId;
  next();
});

const routes: Array<[RegExp, string]> = [
  [/^\/api\/application/, process.env.APPLICATION_URL || "http://localhost:4101"],
  [/^\/api\/payment/, process.env.PAYMENT_URL || "http://localhost:4102"],
  [/^\/api\/allocation/, process.env.ALLOCATION_URL || "http://localhost:4103"],
  [/^\/api\/admit-card/, process.env.ADMIT_CARD_URL || "http://localhost:4104"],
  [/^\/api\/scanning/, process.env.SCANNING_URL || "http://localhost:4105"],
  [/^\/api\/scoring/, process.env.SCORING_URL || "http://localhost:4106"]
  ,
  [/^\/api\/objection/, process.env.OBJECTION_URL || "http://localhost:4107"],
  [/^\/api\/result/, process.env.RESULT_URL || "http://localhost:4108"],
  [/^\/api\/notification/, process.env.NOTIFICATION_URL || "http://localhost:4109"],
  [/^\/api\/department/, process.env.DEPARTMENT_URL || "http://localhost:4110"]
];

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gateway" }));

app.all("*", async (req, res) => {
  const route = routes.find(([pattern]) => pattern.test(req.path));
  if (!route) return res.status(404).json({ error: "NOT_FOUND" });
  const base = route[1];
  const suffix = req.path.replace(/^\/api\/(application|payment|allocation|admit-card|scanning|scoring|objection|result|notification|department)/, "");
  try {
    const response = await fetch(`${base}${suffix}`, {
      method: req.method,
      headers: {
        "content-type": "application/json",
        "x-correlation-id": res.locals.correlationId
      },
      body: ["GET", "HEAD"].includes(req.method) ? undefined : JSON.stringify(req.body)
    });
    const text = await response.text();
    res.status(response.status);
    res.setHeader("content-type", response.headers.get("content-type") || "application/json");
    return res.send(text);
  } catch {
    return res.status(502).json({ error: "UPSTREAM_UNAVAILABLE", correlationId: res.locals.correlationId });
  }
});

app.listen(Number(process.env.PORT || 4000), () => console.log("gateway listening on port 4000"));
