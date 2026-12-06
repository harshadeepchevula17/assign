# Solution Design

## Assumptions

- The PDF was not available as a separate tagged file in the workspace. The master build prompt is treated as the source of truth.
- For the minimum submission, the platform starts with Application, Payment and Allocation services; additional lifecycle areas are added through independent services.
- Public APIs use JWT bearer authentication and a gateway-issued correlation ID.
- Each service owns a PostgreSQL schema and never reads another service schema directly.
- RabbitMQ is the primary event broker. Database updates that publish events use an outbox table and the processed-event table for duplicate suppression.

## Service boundaries

| Service | Responsibility |
| --- | --- |
| Gateway | Authentication, validation, routing, correlation IDs |
| Application | Candidates, profiles, photographs, applications, preferences |
| Payment | Fee and refund transactions, gateway callbacks and reconciliation |
| Allocation | Centres, shifts, seat capacity and deterministic allocation |

## Architecture decisions

- PostgreSQL provides durable business state and relational invariants.
- Redis is used for coordination and cache only, never for durable financial or allocation state.
- RabbitMQ exchanges and queues are durable. Consumers acknowledge only after successful processing.
- Event payloads contain stable event envelopes and versioned payloads.
- Retry and dead-letter behaviour is isolated from business transactions.
- The PDF is available as `take-home_assessment_____software_engineer__full_stack_.pdf` in the local Downloads folder and was reviewed.

## Conflicting requirements and decisions

- Fast result access conflicts with publishing only after final scoring. The decision is to publish a rebuildable immutable read model only after an explicit publication gate; pre-publication lookups fail or return no result.
- Fair deterministic allocation conflicts with cancellation reallocation. The decision is to allocate from sorted application time and preference, preserving unaffected allocations and recording every move.
- Poor-network resumable uploads conflict with duplicate prevention. The decision is to key chunks and batch IDs and make chunk insertion idempotent.
- SMS cost and reliability conflict with result notification guarantees. The decision is to reconcile silent failures and fall back to WhatsApp with a per-candidate, per-channel deduplication key.

## Status

Implemented and locally verified:
- Monorepo and Docker Compose foundation.
- API Gateway, Application, Payment and Allocation services.
- Three-district profile validation and application submission.
- ₹500 fee payment initiation and duplicate callback suppression.
- Capacity-aware deterministic allocation and allocation lookup.
- Event envelope schema and unique event IDs.
- Candidate React portal shell and role navigation.
- Five mandatory HTTP scenarios are asserted in `test/mandatory-scenarios.test.cjs`.

Implemented but not tested end-to-end under infrastructure:
- Prisma schemas and migration ownership.
- Prisma schema validation, because PostgreSQL and Docker are unavailable in this environment.
- Objection, result, notification and department service HTTP behavior.

Partially implemented:
- Payment and application state currently use process-local storage; PostgreSQL persistence must be activated before a production deployment.
- RabbitMQ, Redis and MinIO are present in Compose configuration but are not wired as live service dependencies.
- Admit cards, scanning, scoring, objections, results and department services are process-local prototypes.

Not implemented:
- Full PDF/QR admit cards.
- Bulk scanning and worker recovery.
- Answer-key versioning and re-scoring.
- Notifications and department signatures.
- Complete Docker health startup verification (Docker CLI is unavailable in this environment).
