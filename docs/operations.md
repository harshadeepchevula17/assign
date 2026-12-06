# Operations

## Local start

From the repository root, the single-command startup builds the services and waits for their health checks:

```powershell
npm run start:all
```

Requires Docker Desktop/Engine with Compose v2.20 or newer. The gateway `/ready` endpoint checks all ten upstream APIs; Compose does not mark the gateway healthy until every API is healthy. The frontend waits on the gateway health status. Stop the detached stack with `docker compose down`.

Run the mandatory scenarios only after startup reports ready:

```powershell
npm run test:mandatory
```

The test command polls gateway readiness and exits with a distinct infrastructure-precheck error if dependencies are unavailable. Scenario assertions only run after readiness succeeds.

## Scaling

Workers should scale independently through Docker Compose service replicas. Bulk admit-card and scoring queues use separate priorities so urgent photo regeneration can jump ahead of bulk work.

## Health and shutdown

Each HTTP service exposes `/health`; the gateway exposes `/ready` and reports each upstream's health. RabbitMQ consumers should stop accepting work after a shutdown signal, acknowledge completed work, and leave in-flight work unacknowledged for redelivery.

## Known bottlenecks

- Result lookups need a cached, rebuildable read model for 20 lakh lookups per hour.
- SMS delivery is bounded at 100 messages per second; WhatsApp fallback and silent-drop reconciliation require vendor receipts.
- Admit-card PDFs and photos require object storage rather than database storage.

## Cost and load measurements

No public deployment or representative load environment was available. Values must not be fabricated; real measurements must be added after deployment.
