# Operations

## Local start

Docker Compose provides PostgreSQL, Redis, RabbitMQ, MinIO and the application services:

```bash
docker compose up --build
```

Docker must be installed on the reviewer machine. It was not available in the development environment used for local verification.

## Scaling

Workers should scale independently through Docker Compose service replicas. Bulk admit-card and scoring queues use separate priorities so urgent photo regeneration can jump ahead of bulk work.

## Health and shutdown

Each HTTP service exposes `/health`. RabbitMQ consumers should stop accepting work after a shutdown signal, acknowledge completed work, and leave in-flight work unacknowledged for redelivery.

## Known bottlenecks

- Result lookups need a cached, rebuildable read model for 20 lakh lookups per hour.
- SMS delivery is bounded at 100 messages per second; WhatsApp fallback and silent-drop reconciliation require vendor receipts.
- Admit-card PDFs and photos require object storage rather than database storage.

## Cost and load measurements

No public deployment or representative load environment was available. Values must not be fabricated; real measurements must be added after deployment.
