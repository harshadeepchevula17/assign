# Assessment Readiness Audit

## Evidence boundary

This audit distinguishes source implementation from behavior verified against running infrastructure. Docker is not installed, WSL is not installed, and this Windows account is not an administrator. PostgreSQL and RabbitMQ are not running. No migrations were applied, no RabbitMQ message was observed, and no DB-backed service restart was tested. Current test wrappers detect missing infrastructure and stop before assertions; no scenario pass is claimed.

## Mandatory scenarios

Exact test source: [`test/mandatory-scenarios.test.cjs`](../test/mandatory-scenarios.test.cjs). All requests go through `PARIKSHAHUB_GATEWAY_URL` (default `http://localhost:4000`). The assertions below are implemented in the test file; the current run did not reach them because readiness preflight could not contact the gateway.

| Scenario | Input and expected result | Business/failure/recovery assertions |
| --- | --- | --- |
| 1 — Payment retry and callback recovery | Register a uniquely named candidate; submit an application with North/South/Central; create a 500-unit payment with an application-specific idempotency key. | Repeating the request returns the same payment and `duplicate: true`; reusing that key for another application returns 409 `IDEMPOTENCY_KEY_CONFLICT`. A FAILED callback is followed by a COMPLETED callback, verifying callback recovery; repeating the success callback preserves COMPLETED and is marked duplicate. There is no timer-driven provider-timeout simulation. |
| 2 — Deterministic, capacity-safe allocation | Allocate a random application/candidate ID with three unknown districts, then retry with North/South/Central and ground-floor access, then repeat the successful request. | Unknown districts return 409 `NO_CAPACITY_FOR_PREFERENCES`; valid preferences recover with 201; retry returns 200 and the exact same allocation; the accessibility requirement is reflected in the allocation. Capacity is enforced in the database transaction and schema, but saturation has not been exercised. |
| 4 — Admit-card crash and resume | Submit 100 candidate IDs. | An empty batch returns 400. The valid batch stops at checkpoint 50; the crash endpoint reports that checkpoint; resume generates the remaining 50 and completes at 100. A second resume generates zero, and candidate-0 remains valid with version 1. This service is currently in-memory, so this is not process-restart recovery evidence. |
| 7 — Resumable scan chunks | Upload chunk 0 twice with 1024 bytes and a 64-character hash; request completion for two chunks; upload chunk 1; complete again. | Duplicate chunk is not counted twice. Early completion returns 409 with missing chunk `[1]`; after the missing chunk arrives, completion succeeds and reports one isolated corrupt image. The service is currently in-memory. |
| 10 — Revised key and re-score | Reject a 149-answer score; publish a baseline key for Q1 and Q150; score 150 answers; publish revised changes for Q1-Q3 and drop Q150; score the same sheet again with the same normalization inputs. | Invalid answer count returns 400. Publishing increments key version; re-score uses the new version, differs from the baseline raw score, reports dropped Q150, and a repeated re-score returns identical output. The scoring service is currently in-memory. |

### Actual mandatory-suite output

Command: `npm run test:mandatory` (exit code 2; no tests were started)

```text
INFRASTRUCTURE PRECHECK FAILED: http://localhost:4000/ready did not report all services ready within 15000ms.
Last readiness result: fetch failed
Start the complete stack with `npm run start:all`, then rerun `npm run test:mandatory`.
```

This is a prerequisite failure, not five scenario failures. The previous revision's 0-passed/5-failed output was caused by connection-refused errors before assertions.

## Feature status

Statuses describe both implementation and available evidence. Paths are repository-relative.

| Area | Status | Source evidence and qualification |
| --- | --- | --- |
| API Gateway | Implemented but not tested | `services/gateway/src/server.ts` routes the ten API groups. The browser received upstream 500 responses because services were not running; HTTP routing was not validated end-to-end. |
| Application | Implemented but not tested | `services/application/src/server.ts`, `services/application/prisma/schema.prisma`, and `services/application/prisma/migrations/0001_initial/migration.sql`. Prisma handlers, outbox records and event consumer exist; no live PostgreSQL run. |
| Payment | Implemented but not tested | `services/payment/src/server.ts`, `services/payment/prisma/schema.prisma`, and `services/payment/prisma/migrations/0001_initial/migration.sql`. Payment/callback transactions, uniqueness constraints, outbox and consumer are present; no live DB/broker run. |
| Allocation | Implemented but not tested | `services/allocation/src/server.ts`, `services/allocation/prisma/schema.prisma`, and `services/allocation/prisma/migrations/0001_initial/migration.sql`. Serializable seat reservation and capacity constraints exist; no live DB/broker run. |
| Admit Card | Partially implemented | `services/admit-card/src/server.ts` supports checkpoint/resume and verification in process-local Maps. No persistence, PDF generation, or object-storage workflow. |
| Scanning | Partially implemented | `services/scanning/src/server.ts` tracks chunk hashes and missing chunks in process-local Maps. No durable object storage, image decoding, or restart recovery. |
| Scoring | Partially implemented | `services/scoring/src/server.ts` versions keys and re-scores in process-local Maps. No persisted provenance, durable jobs, or restart recovery. |
| Objection | Partially implemented | `services/objection/src/server.ts` contains submission/review/refund flows backed by process-local Maps. No durable workflow or verified payment-refund integration. |
| Result | Partially implemented | `services/result/src/server.ts` has process-local revisions and rank lookup. No durable result store or scale/load verification. |
| Notification | Partially implemented | `services/notification/src/server.ts` tracks deliveries in process-local Maps. No real SMS/WhatsApp provider or durable delivery receipts. |
| Department | Partially implemented | `services/department/src/server.ts` tracks signed deliveries in process-local Maps. No durable offline reconciliation. |
| React portals | Partially implemented | `frontend/src/main.tsx` provides Candidate, Admin, Evaluator, and Department views and API calls. Vite production bundling and browser rendering were verified; backend interactions were not, and role workflows are incomplete. |
| Event contracts and transport | Implemented but not tested | `packages/events/src/index.ts` defines envelopes, confirmed publish, outbox draining, retries, and consumer handling. Core services wire this to Prisma; no live RabbitMQ verification. |
| Scenario runner | Partially implemented | `scripts/scenario-runner.cjs` exercises a cross-service happy path; `test/mandatory-scenarios.test.cjs` contains five focused HTTP cases. Current mandatory run cannot reach the gateway. |
| Startup/readiness checks | Implemented but not tested | `scripts/start-stack.cjs`, `scripts/run-mandatory.cjs`, and gateway `/ready` coordinate startup and preflight; Docker was unavailable, so runtime order is not verified. |
| Docker Compose | Implemented but not tested | `docker-compose.yml`, `docker/service.Dockerfile`, and `scripts/container-start.cjs` include health dependencies for every API. YAML parsing passed, but Docker Compose schema validation and startup were not run. |
| Assessment documentation | Implemented but not tested | `README.md`, `docs/architecture.md`, `docs/database.md`, `docs/events.md`, `docs/operations.md`, and `docs/openapi.yaml`. Documentation has not been independently reviewed against every PDF requirement. |
| Timed payment-provider timeout simulation | Not implemented | `services/payment/src/server.ts` accepts provider callbacks but has no timer/timeout worker. Scenario 1 tests FAILED-to-COMPLETED callback recovery, not an actual timeout. |
| Production deployment, staff demo accounts, and load evidence | Not implemented | No deployed environment, seeded staff accounts, or representative load-test results are available. |

## Infrastructure and build evidence

| Check | Command | Actual result |
| --- | --- | --- |
| Workspace TypeScript and frontend production build | `npm run build` | Exit 0. All workspaces compiled; Vite 4.5.14/Rollup production build emitted `frontend/dist/`. |
| PostgreSQL/RabbitMQ integration tests | `npm run test:integration` | Build passed; command exited 2 before tests with `INFRASTRUCTURE PRECHECK FAILED: set APPLICATION_DATABASE_URL, PAYMENT_DATABASE_URL, ALLOCATION_DATABASE_URL, RABBITMQ_URL`. No tests were skipped or run. |
| Prisma migrations against PostgreSQL | `npm run db:migrate` | Failed with Prisma P1001: cannot reach `localhost:5432`. No migration was applied. |
| Compose YAML syntax | Python/PyYAML parse of `docker-compose.yml` | Parsed; 16 services found. All ten gateway dependencies now use `service_healthy`; this is syntax-only, not Compose schema validation. |
| One-command startup | `npm run start:all` | Exited 2: `INFRASTRUCTURE PRECHECK FAILED: Docker Compose is unavailable. Install Docker Desktop with Compose v2 and enable its Linux container engine.` |
| Docker/WSL availability | `Get-Command docker, docker-compose, psql, postgres, rabbitmqctl, winget, choco`; `wsl --status` | Only winget and Chocolatey were found among requested tools. WSL reports not installed; account is not Administrator. |
| Infrastructure ports | `Test-NetConnection localhost -Port 5432/5672/4000` | All returned `False`. |
| Browser rendering | Earlier integrated-browser check at `http://127.0.0.1:5173/` | Candidate page rendered, but API requests returned HTTP 500. No current real API interaction was possible. |
| Mandatory HTTP scenarios | `npm run test:mandatory` | Exited 2 at readiness preflight after 15 seconds; gateway `/ready` fetch failed. Scenario assertions were not started. |
| Persistent service restart test | `test/integration/service-restart.test.cjs` | Added for Application, Payment and Allocation; not executed because required PostgreSQL/RabbitMQ services are unavailable. |

## Runtime limitations and blockers

- PostgreSQL migrations, transaction rollback, data persistence across restarts, and Prisma idempotency need execution against a live server.
- RabbitMQ publish/consume, duplicate delivery, retry/DLQ routing, outbox crash recovery, and consumer deduplication need execution against a live broker and database.
- Docker Compose schema validation and full container startup remain unverified.
- Only Application, Payment, and Allocation have Prisma-backed persistence. Admit Card, Scanning, Scoring, Objection, Result, Notification, and Department remain process-local.
- The frontend bundle and initial page render, but real API interactions and complete role-based workflows are unverified/incomplete.
- The new startup/readiness and test-preflight code is build-checked only; Compose did not run.
- The payment scenario checks failure-to-success callback recovery, but does not simulate a provider timeout timer.
- No production deployment, representative load test, seeded staff accounts, or demo video is available.

## Reproducible local startup

### Preferred: Docker Compose

Requires Docker Desktop/Engine, Compose v2.20+, and a working Linux container engine. From the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
npm run start:all
```

`start:all` runs `docker compose up --build --wait --wait-timeout 300`; Compose waits for all service health checks. Gateway `/ready` checks all ten service `/health` endpoints, and the frontend waits for a healthy gateway. This startup path has not been run here because Docker/WSL are unavailable. Local URLs: frontend `http://localhost:5173`, gateway `http://localhost:4000`, RabbitMQ management `http://localhost:15672`.

### Local processes

Requires Node.js 20+, a reachable PostgreSQL instance and RabbitMQ. Start dependencies, then run:

```powershell
npm ci
npm run db:generate
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub"
npm run db:migrate
npm run dev:application
npm run dev:payment
npm run dev:allocation
npm run dev:gateway
npm run dev:frontend
```

Run each service command in its own terminal. Set a schema-scoped `DATABASE_URL` and `RABBITMQ_URL` in the Application, Payment and Allocation terminals as shown in the README. The DB migration script derives each service schema from the base `DATABASE_URL`. Start remaining APIs with `npm --workspace @parikshahub/<service> run dev`.

Then run:

```powershell
npm run test:mandatory
npm run test:integration
```

The integration suite requires schema-scoped `APPLICATION_DATABASE_URL`, `PAYMENT_DATABASE_URL`, `ALLOCATION_DATABASE_URL`, and `RABBITMQ_URL`, with migrations applied. It now fails before tests rather than skipping when prerequisites are missing. It includes a real broker retry/dedup test and service process restart persistence test, neither run here.

## Three-minute demo walkthrough

1. **0:00–0:30 — Architecture:** Show the React portals, gateway, core services, PostgreSQL schemas, RabbitMQ event flow, and Compose diagram. Clearly state that local Docker/database/broker execution is pending.
2. **0:30–1:10 — Candidate flow:** With all dependencies running, register a candidate, submit an application, initiate payment, replay a callback, and allocate a seat. Show persisted rows and event/outbox state rather than relying only on UI status.
3. **1:10–1:50 — Recovery:** Run scenario 1 through a failed then successful callback; run scenario 4 through checkpoint, simulated crash, and resume; run scenario 7 with a missing chunk and recovery.
4. **1:50–2:30 — Assessment workflows:** Publish the revised answer key and re-score in scenario 10; show allocation idempotency in scenario 2 and the remaining portals.
5. **2:30–3:00 — Evidence:** Run `npm run build`, `npm run test:mandatory`, and `npm run test:integration`. Report exact pass/fail/skip output and identify any infrastructure-dependent tests not run.
