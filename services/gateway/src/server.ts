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

const routes = [
  { service: "application", pattern: /^\/api\/application/, base: process.env.APPLICATION_URL || "http://localhost:4101" },
  { service: "payment", pattern: /^\/api\/payment/, base: process.env.PAYMENT_URL || "http://localhost:4102" },
  { service: "allocation", pattern: /^\/api\/allocation/, base: process.env.ALLOCATION_URL || "http://localhost:4103" },
  { service: "admit-card", pattern: /^\/api\/admit-card/, base: process.env.ADMIT_CARD_URL || "http://localhost:4104" },
  { service: "scanning", pattern: /^\/api\/scanning/, base: process.env.SCANNING_URL || "http://localhost:4105" },
  { service: "scoring", pattern: /^\/api\/scoring/, base: process.env.SCORING_URL || "http://localhost:4106" },
  { service: "objection", pattern: /^\/api\/objection/, base: process.env.OBJECTION_URL || "http://localhost:4107" },
  { service: "result", pattern: /^\/api\/result/, base: process.env.RESULT_URL || "http://localhost:4108" },
  { service: "notification", pattern: /^\/api\/notification/, base: process.env.NOTIFICATION_URL || "http://localhost:4109" },
  { service: "department", pattern: /^\/api\/department/, base: process.env.DEPARTMENT_URL || "http://localhost:4110" }
];

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gateway" }));

app.get("/ready", async (_req, res) => {
  const services = await Promise.all(routes.map(async route => {
    try {
      const response = await fetch(`${route.base}/health`, { signal: AbortSignal.timeout(2000) });
      return { service: route.service, healthy: response.ok, statusCode: response.status };
    } catch {
      return { service: route.service, healthy: false, statusCode: null };
    }
  }));
  const ready = services.every(service => service.healthy);
  return res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    services
  });
});

app.all("*", async (req, res) => {
  const route = routes.find(candidate => candidate.pattern.test(req.path));
  if (!route) return res.status(404).json({ error: "NOT_FOUND" });
  const suffix = req.path.replace(/^\/api\/(application|payment|allocation|admit-card|scanning|scoring|objection|result|notification|department)/, "");
  try {
    const response = await fetch(`${route.base}${suffix}`, {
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
