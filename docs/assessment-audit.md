# Assessment Readiness Audit

## Verification summary

The implementation was audited against the source code and the actual PDF. The mandatory HTTP scenario suite passes. However, PostgreSQL runtime persistence, migrations, RabbitMQ event publication/consumption, transactional outbox execution, and Docker startup are not yet verified and must not be represented as complete.

## Mandatory scenarios

| Scenario | Exact implementation | Input | Assertions | Status |
| --- | --- | --- | --- | --- |
| 1 Payment timeout/callback duplicates | `test/mandatory-scenarios.test.cjs` | Unique application and payment, one callback ID repeated three times | 500 fee, repeated payment key returns same ID, repeated callbacks return `duplicate: true`, status remains `COMPLETED` | Implemented and tested |
| 2 Deterministic allocation | `test/mandatory-scenarios.test.cjs` | Random UUID application/candidate, North/South/Central, ground floor | First allocation is created, repeated call returns exact same object and accessibility adjustment | Implemented and tested |
| 4 Worker crash/resume | `test/mandatory-scenarios.test.cjs` | 100 candidate IDs | Bulk stops at checkpoint 50, crash reports checkpoint 50, resume generates remaining 50, card remains valid | Implemented and tested |
| 7 Resumable scan upload | `test/mandatory-scenarios.test.cjs` | Two chunks, duplicate chunk zero | Duplicate returns `duplicate: true`, missing-chunk validation passes, batch completes with corrupt count isolated | Implemented and tested |
| 10 Revised key/re-score | `test/mandatory-scenarios.test.cjs` | Three answer changes and dropped question 150 | Published key version is returned, 150 is marked dropped, repeated scoring is identical | Implemented and tested |

Actual mandatory test output:

```text
Scenario 1 ... passed
Scenario 2 ... passed
Scenario 4 ... passed
Scenario 7 ... passed
Scenario 10 ... passed
5 passed, 0 failed
```

## Feature status

| Area | Status | Evidence |
| --- | --- | --- |
| API Gateway | Implemented and tested | `services/gateway/src/server.ts`; HTTP routing exercised through mandatory scenarios |
| Application | Partially implemented | `services/application/src/server.ts`; registration, login, profile and application APIs work in memory |
| Payment | Implemented and tested for duplicate callbacks | `services/payment/src/server.ts`; repeated callbacks and payment-key conflicts are asserted |
| Allocation | Implemented and tested for repeatability | `services/allocation/src/server.ts`; process-local capacity and exact repeated allocation |
| Admit Card | Implemented and tested for checkpoint resume | `services/admit-card/src/server.ts`; no persistent PDF/object-storage implementation |
| Scanning | Implemented and tested for resumable duplicate chunks | `services/scanning/src/server.ts`; no real object storage or image decoding |
| Scoring | Implemented and tested for re-score versioning | `services/scoring/src/server.ts`; answer key changes and dropped question; no persistent provenance |
| Objection | Implemented but not infrastructure-tested | `services/objection/src/server.ts`; exactly-once in-memory refund map |
| Result | Implemented but not infrastructure-tested | `services/result/src/server.ts`; in-memory immutable revision counter and ranked lookup |
| Notification | Implemented but not infrastructure-tested | `services/notification/src/server.ts`; channel deduplication and fallback reconciliation |
| Department | Implemented but not infrastructure-tested | `services/department/src/server.ts`; signed payload and offline reconciliation |
| React frontend | Implemented and tested to produce a bundle | `frontend/src/main.tsx`; real API calls for candidate, admin, evaluator and department portals |
| Event contracts | Partially implemented | `packages/events/src/index.ts`; schema and unique IDs work, but publishers/consumers are not wired in services |
| Scenario runner | Implemented and tested | `test/mandatory-scenarios.test.cjs`; `scripts/scenario-runner.cjs` |

## Infrastructure verification

| Component | Status | Actual result |
| --- | --- | --- |
| PostgreSQL runtime | Not implemented/tested | Docker and PostgreSQL binaries are unavailable; services use process-local maps |
| Prisma migrations | Partially implemented | Three schema files validate. Migration SQL directories and a migrated PostgreSQL database do not exist |
| RabbitMQ publication/consumption | Not implemented/tested | RabbitMQ appears in Docker Compose but no service publishes or consumes live RabbitMQ messages |
| Transactional outbox | Schema-only/partially implemented | Prisma models exist, but no outbox publisher/drain worker or database transaction executes |
| Duplicate processed-event suppression | Schema-only/partially implemented | `ProcessedEvent` models exist; consumers do not use them against live events |
| Docker Compose startup | Not tested | `docker` is not installed or available on this machine |
| Frontend production build | Implemented and tested | `npm run build --workspace @parikshahub/frontend` created `frontend/dist/` using esbuild |

## Remaining blockers

- Install Docker Desktop or Docker Engine and run `docker compose up --build`.
- Execute PostgreSQL migrations and replace process-local state with Prisma transactions.
- Implement RabbitMQ connection startup, durable exchanges/queues, acknowledgements, retry/DLX and outbox draining in each producer/consumer.
- Add real PDF and object-storage workers.
- Add true 9-lakh/3-lakh scale and peak-load testing.
- Add public deployment and a walkthrough video.

## Local startup without Docker

PowerShell, from the repository root:

```powershell
npm install
npm run dev:application
npm run dev:payment
npm run dev:allocation
npm run dev:admit-card
npm run dev:scanning
npm run dev:scoring
npm run dev:gateway
npm run test:mandatory
npm run build --workspace @parikshahub/frontend
npm --workspace @parikshahub/frontend run preview
```

The remaining services can be started with their `npm --workspace @parikshahub/<name> run dev` commands.

## Three-minute demo walkthrough

1. Show Docker Compose and architecture boundaries, explicitly noting Docker verification is blocked locally.
2. Start the gateway and core services. Register a candidate, submit an application, create a payment, repeat its callback, and allocate a seat.
3. Run `npm run test:mandatory` and show the five passes.
4. Demonstrate admit-card checkpoint and resume, resumable duplicate scanning, and revised-key re-scoring.
5. Show the four React portals and the production frontend build.
