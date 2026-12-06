# Assessment Compliance Matrix

## A. Overall status

Evidence date: 2026-12-06

Scope: the repository contents, source code, configuration, tests, documentation, and commands executed in this audit. The PDF was not present as a tagged workspace file, so the master assessment prompt supplied in the audit request was used as the requirement source.

**Honest verdict: Not ready.**

| Aggregate | Count |
| --- | ---: |
| Top-level requirements inspected | 93 |
| Fully implemented | 9 |
| Partially implemented | 39 |
| Failed | 13 |
| Not implemented | 18 |
| Blocked by infrastructure | 14 |
| Not verified | 0 |

The counts aggregate the invariant, scenario, architecture, service, frontend, environment, testing, and deliverable matrices below. They are status tallies, not a claim that a partial item satisfies its requirement.

## B. Ten-invariant matrix

| Invariant | Implementation | Evidence | Test result | Remaining gap |
| --- | --- | --- | --- | --- |
| 1. Payment exactly once and refund once | **PARTIAL** | [payment service](/services/payment/src/server.ts) has application/idempotency uniqueness, unique callback IDs, payment/refund records and outbox publication. [payment schema](/services/payment/prisma/schema.prisma) constrains unique application, idempotency key and callback ID. | Unit/build only. Mandatory scenario 1 was not started because the gateway was unavailable. Integration infrastructure was blocked. | No executed timeout/status-query reconciliation, no provider timeout timer, no simulated/reconciled delayed hour-late callback, refund lacks a payment transaction/outbox and callback-independent provider evidence. |
| 2. Centre capacity | **PARTIAL** | [allocation service](/services/allocation/src/server.ts) reserves shift counters in a serializable Prisma transaction; [allocation schema](/services/allocation/prisma/schema.prisma) has unique seat application/candidate constraints and used/capacity SQL checks. | Mandatory scenario 2 was not started. No capacity saturation test ran. | No live seat-concurrency test, cancellation reallocation, or 9-lakh scale evidence. |
| 3. Allocation exactly once and deterministically | **PARTIAL** | Serial allocation transaction, application-id uniqueness and repeat lookup are implemented in [allocation service](/services/allocation/src/server.ts). | Mandatory scenario 2 assertion exists but did not execute. | No live deterministic rerun, 9-lakh scale, application-time ordering, or cancellation/reallocation evidence. |
| 4. Answer-sheet handling | **FAIL** | [scanning service](/services/scanning/src/server.ts) deduplicates chunk numbers only in a process-local `Map`. | Mandatory scenario 7 assertion exists but did not execute. | No actual image bytes, storage, persisted batch, integrity record, resume across restart, duplicate batch identity, or worker crash recovery. |
| 5. Score traceability | **FAIL** | [scoring service](/services/scoring/src/server.ts) stores raw/normalised/key-version values only in memory. | Repeated in-process score assertions exist but did not execute. | No sheet image provenance, answer-key history, normalisation-version history, persisted marks or immutable audit trail. |
| 6. Result publication | **FAIL** | [result service](/services/result/src/server.ts) suppresses lookup until a map-level publication flag is set and has a scheduled-time check. | No result test ran. | No required-sheet completion gate, final-key gate, persistent read model, announced-time atomicity, or 9-lakh lookup verification. |
| 7. Result revisions | **PARTIAL** | [result service](/services/result/src/server.ts) increments a revision and stores a reason. | No revision test ran. | No immutable revisions, recalculated rankings, candidate/department visibility, or unavailable-department retry. |
| 8. Invalidated documents/selections | **PARTIAL** | [admit-card service](/services/admit-card/src/server.ts) marks a previous card invalid before regeneration and exposes QR verification. Department and selection rows are in memory. | No live invalidation test ran. | No persistent card versions, QR record provenance, withdrawal/cancellation invalidation propagation or verifier read model. |
| 9. Notification guarantee | **FAIL** | [notification service](/services/notification/src/server.ts) deduplicates candidate/channel pairs and reconciles failed SMS to WhatsApp. | No live/vendor-load test ran. | No throttle, silent-drop reconciliation receipts, persisted delivery state, 100/s limiter or 9-lakh back-pressure evidence. |
| 10. Candidate privacy | **PARTIAL** | Login creates a JWT. [Application service](/services/application/src/server.ts) now verifies candidate bearer tokens and ownership for profile and application endpoints. | Build passed after the fix; no live authorization test ran. | Payment, allocation, admit-card, result and notification ownership guards remain absent, and admin/department role authorization is not implemented. |

## C. Eighteen-scenario matrix

| Scenario | Required behaviour | Implementation | Automated test | Actual execution | Status |
| --- | --- | --- | --- | --- | --- |
| 1. Duplicate payment callbacks | Timeout, success callbacks twice and hour-late callback; exactly one charge | Payment callback transaction + unique callback ID exists | `test/mandatory-scenarios.test.cjs` | Not started; gateway unavailable | **PARTIAL** |
| 2. 9-lakh allocation | Capacity, preferences, accessibility, application-time ordering and determinism | Serializable transaction and deterministic preference/centre loop exist | Mandatory scenario assertion; no scale test | Not started | **PARTIAL** |
| 3. Centre cancellation | Reallocate 900, reissue cards, invalidate old cards, notify once | No cancellation endpoint or reallocation workflow | None | Not run | **NOT IMPLEMENTED** |
| 4. Admit-card crash | 9-lakh durable generation; worker crash/resume and no duplicates | Process-local checkpoint/resume | Mandatory scenario 4 | Not started | **PARTIAL** |
| 5. Photo update | One-card urgent regeneration ahead of bulk | `regenerate` endpoint exists | None | Not run | **PARTIAL** |
| 6. Concurrent downloads | Status/progress, caching, load and availability | Static card lookup exists; no PDF/cache/load worker | None | Not run | **NOT IMPLEMENTED** |
| 7. Interrupted/duplicate scan | Chunk resume, duplicate batch/chunk, integrity | Chunk `Map` and missing-chunk check exist | Mandatory scenario 7 | Not started | **PARTIAL** |
| 8. 3,000 manual reviews | Review queue, continue scoring | No review queue | None | Not run | **NOT IMPLEMENTED** |
| 9. Objections/refunds | 12,000 objections; ₹100; exact refund once | In-memory objection and local refund map | None | Not run | **PARTIAL** |
| 10. Revised answer key | Re-score, dropped question, normalisation and explanations | In-memory key versions and re-score | Mandatory scenario 10 | Not started | **PARTIAL** |
| 11. Scoring worker crash | 3-lakh safe re-score recovery | No durable worker/job ledger | None | Not run | **NOT IMPLEMENTED** |
| 12. Result-day availability | Atomic publication and independent read model during lookup traffic | Process-local published flag and result map | None | Not run | **NOT IMPLEMENTED** |
| 13. Notification failures | 9-lakh, 100/s, silent-drop detection, WhatsApp fallback | In-memory delivery and reconcile endpoint | None | Not run | **NOT IMPLEMENTED** |
| 14. Corrected published result | Revision, rank recalculation, department retries | Result revision increment; department PENDING/reconcile | None | Not run | **PARTIAL** |
| 15. Late attendance | Late/out-of-order attendance and absent-sheet quarantine | No attendance API/event | None | Not run | **NOT IMPLEMENTED** |
| 16. Corrupt sheet image | Isolation and responsible-person notification | Corrupt count can be passed to scan completion | None | Not run | **NOT IMPLEMENTED** |
| 17. Event schema versioning | Old/new consumers operate side by side | Envelope has `eventVersion`; no compatibility suite | Only envelope unit test | Envelope test passed; compatibility did not | **PARTIAL** |
| 18. Merit-list reconstruction | Delete/rebuild and match published result | No independent read model/history rebuild | None | Not run | **NOT IMPLEMENTED** |

## D. Architecture matrix

| Requirement | Current implementation | Evidence | Status |
| --- | --- | --- | --- |
| Independent service data | Application, Payment and Allocation have schemas; remaining services have process-local Maps | [database design](/docs/database.md), [three Prisma schemas](/services/application/prisma/schema.prisma) | **PARTIAL** |
| No cross-database reads | Prisma clients use one local schema for each persistent service | Schema ownership in [architecture](/docs/architecture.md) | **PARTIAL** |
| Events and queues | RabbitMQ topic, outbox and retry package exist | [events package](/packages/events/src/index.ts) | **IMPLEMENTED BUT NOT RUNTIME VERIFIED** |
| Independent bulk workers | Compose entries exist, but no separate durable workers/replicas | [docker compose](/docker-compose.yml) | **NOT IMPLEMENTED** |
| Independent worker scale | Docker supports replicas only if explicitly used; no worker definitions | Compose service definitions | **NOT IMPLEMENTED** |
| Backoff retries | Configurable retry delays and reconnect loops exist | [events package](/packages/events/src/index.ts) | **IMPLEMENTED BUT NOT RUNTIME VERIFIED** |
| Dead-letter handling | Retry/dead exchanges and queues exist | [events package](/packages/events/src/index.ts) | **IMPLEMENTED BUT NOT RUNTIME VERIFIED** |
| Urgent work priority | No priority queues or scheduler | No source evidence | **NOT IMPLEMENTED** |
| Back-pressure | HTTP limits and consumer prefetch=10 exist; no bulk queue back-pressure dashboard/control | Gateway and consumer code | **PARTIAL** |
| Transactional outbox | Implemented in Application, Payment and Allocation | Prisma transactions plus outbox drain | **IMPLEMENTED BUT NOT RUNTIME VERIFIED** |
| Duplicate/late/out-of-order events | Processed-event uniqueness and allocation out-of-order payment request exist | Persistent consumer code | **PARTIAL / NOT RUNTIME VERIFIED** |
| Event schema versions | Envelope validation and eventVersion field exist; no dual consumer test | [events package](/packages/events/src/index.ts) | **PARTIAL** |
| Long workflows recover | Application/payment/allocation and admit-card resume have partial recovery; no general saga/workflow engine | Source evidence | **PARTIAL** |
| Object storage | MinIO service exists in Compose but no application uses it | [docker compose](/docker-compose.yml) | **NOT IMPLEMENTED** |
| Rebuildable read models | No merit/result read-model rebuild command | No source evidence | **NOT IMPLEMENTED** |
| Processing-down availability | No persistent candidate card/result/QR read models independent of processors | Process-local read endpoints | **NOT IMPLEMENTED** |
| Versioned answer/normalisation data | Scoring key version increments in memory; no normalisation history | [scoring service](/services/scoring/src/server.ts) | **FAIL** |
| Controlled test time | No injectable clock | No source evidence | **NOT IMPLEMENTED** |
| Correlation IDs | Gateway injects/responds with correlation ID and persistent event envelopes carry it | [gateway](/services/gateway/src/server.ts), [events package](/packages/events/src/index.ts) | **PARTIAL** |
| Redis caching | Redis is in Compose but no service connects or uses it | [docker compose](/docker-compose.yml) | **NOT IMPLEMENTED** |

## E. Service matrix

| Service | APIs | Persistence | Events | Workers | Tests | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Gateway | `/health`, `/ready`, proxy for ten APIs | None | Correlation propagation | No | Mandatory preflight only | **PARTIAL** |
| Application | register, login, candidate/profile, applications | PostgreSQL Prisma | Outbox, processed events | In-process outbox drain | Build; no live test executed | **PARTIAL** |
| Payment | create/read payment, callback, refund | PostgreSQL Prisma | Outbox, processed application event | In-process outbox drain | Build; no live test executed | **PARTIAL** |
| Allocation | create centres, allocate/read | PostgreSQL Prisma | Outbox, ApplicationSubmitted/PaymentCompleted consumers | In-process outbox drain | Build; no live test executed | **PARTIAL** |
| Admit Card | bulk, crash, resume, lookup, regenerate, verify | Process-local Map | None | None; simulated checkpoint | Mandatory assertion not run | **PARTIAL** |
| Scanning | upload chunks, complete, lookup | Process-local Map | None | None | Mandatory assertion not run | **PARTIAL** |
| Scoring | key publish, score, lookup | Process-local Map | None | None | Mandatory assertion not run | **PARTIAL** |
| Objection | submit, list, review/refund | Process-local Map | None | None | None | **NOT IMPLEMENTED** |
| Result | create/revise, publish, lookup | Process-local Map | None | None | None | **NOT IMPLEMENTED** |
| Notification | create, reconcile, list | Process-local Map | None | None | None | **NOT IMPLEMENTED** |
| Department | create/list/reconcile selections | Process-local Map | None | None | None | **NOT IMPLEMENTED** |

## F. Frontend matrix

| Portal | Page/workflow | Real API connected | Browser verified | Status |
| --- | --- | --- | --- | --- |
| Candidate | Registration/login/profile | Yes | No live backend; not browser-audited | **PARTIAL** |
| Candidate | Examination discovery | No listing API | No | **NOT IMPLEMENTED** |
| Candidate | Application | Yes | No live backend | **PARTIAL** |
| Candidate | Payment | Yes | No live backend | **PARTIAL** |
| Candidate | Centre allocation | Yes | No live backend | **PARTIAL** |
| Candidate | Admit card/QR | Yes, but no PDF; QR lookup only | No live backend | **PARTIAL** |
| Candidate | Examination status | Partial allocation/status | No live backend | **PARTIAL** |
| Candidate | Objections | Yes, but objection service local and refund disconnected | No live backend | **PARTIAL** |
| Candidate | Results | Yes | No live backend | **PARTIAL** |
| Candidate | Notification status | No dedicated candidate result status view | No | **NOT IMPLEMENTED** |
| Admin | Exam management | No exam CRUD | No | **NOT IMPLEMENTED** |
| Admin | Candidate management | Individual lookup only | No live backend | **PARTIAL** |
| Admin | Payment monitoring | Single-record lookup only | No live backend | **PARTIAL** |
| Admin | Allocation/centres | Create centre and allocate via candidate workflow | No live backend | **PARTIAL** |
| Admin | Admit cards | Bulk/start/resume API | No live backend | **PARTIAL** |
| Admin | Scanning | Chunk and completion API | No live backend | **PARTIAL** |
| Admin | Scoring | Key and manual scoring API | No live backend | **PARTIAL** |
| Admin | Objections | List/review API | No live backend | **PARTIAL** |
| Admin | Results/revisions | Create/publish API | No live backend | **PARTIAL** |
| Admin | Notifications | Create/reconcile/list API | No live backend | **PARTIAL** |
| Admin | Audit logs | No API | No | **NOT IMPLEMENTED** |
| Department | Selections/delivery/recovery | Yes | No live backend | **PARTIAL** |
| Operations | Health | Yes | No live backend | **PARTIAL** |
| Operations | Queue/worker status/recovery | Worker controls exist; no queue/DLQ data | No live backend | **PARTIAL** |

Browser console/API failure verification was not possible because no running gateway/browser page was available.

## G. Deliverables matrix

| Deliverable | Expected location | Exists | Complete | Missing |
| --- | --- | --- | --- | --- |
| README one-command setup/test/scenario/load/demo | [README](/README.md) | Yes | **PARTIAL** | Worker scaling detail, load evidence, seeded staff/demo accounts, public/deployment note honestly separated |
| Solution document | [solution](/docs/solution.md) | Yes | **PARTIAL** | Complete PDF-derived requirements, scenario matrix, known bugs, AI verification and decision records |
| Architecture document | [architecture](/docs/architecture.md) | Yes | **PARTIAL** | Actual implemented-vs-runtime boundary and worker/object-storage topology |
| OpenAPI | [openapi](/docs/openapi.yaml) | Yes | **PARTIAL** | Most public endpoints, department endpoints, auth, errors and schemas are absent |
| Event catalogue | [events](/docs/events.md) | Yes | **PARTIAL** | Complete shapes/versions, retry/DLQ details and every producer/consumer |
| Queue catalogue | Events doc only | **PARTIAL** | No dedicated queue matrix | Queue names, priorities, retry/DLQ behaviour and monitoring |
| Operations | [operations](/docs/operations.md) | Yes | **PARTIAL** | Load evidence, capacity, alerting, admit/result strategies and money/marks correction evidence |
| Source/simulators/tests | Repository | Yes | **PARTIAL** | Real payment/SMS/WhatsApp/scanning/department simulators, 18-scenario runner, property tests and load tests |
| Commit history | Git | Yes | **PARTIAL** | Meaningful audit/fix history must be assessed separately; no fabricated claim |

## H. Actual command results

| Command | Exit code | Result |
| --- | ---: | --- |
| `npm run build` | 0 | Generated Prisma clients and compiled every TypeScript workspace; frontend Vite build emitted `dist/`. |
| `npm run build` (after authorization fix) | 0 | Candidate JWT ownership middleware and frontend TypeScript changes compiled successfully. |
| `npm test` | 0 | 2 event-package tests passed. All service workspaces reported 0 tests. |
| `npm run test:mandatory` | 2 | Infrastructure precheck failed: `http://localhost:4000/ready` did not become ready within 15 seconds. No scenario assertion ran. |
| `npm run test:integration` | 2 | Infrastructure precheck failed because database/RabbitMQ environment variables and services were absent. No integration assertion ran. |
| `npm run db:migrate` | Not rerun in this audit | Previously recorded by repository audit as Prisma P1001: cannot reach `localhost:5432`. |
| `npm run start:all` | 2 | Docker/Compose unavailable, so no containers started. |
| Docker/WSL availability probes | 2/nonzero | Docker, Compose, WSL, PostgreSQL and RabbitMQ runtime were unavailable. |

Infrastructure blockers are distinct from assertion failures: no infrastructure assertion failed because the test runners stopped before assertion execution.

## I. Prioritized remediation plan

1. **Correctness:** implement persistent, authorized payment/refund/provider reconciliation and executed callback/status-disagreement tests.
2. **Capacity/allocation:** add live serializable concurrency tests, application-time ordering, cancellation reallocation and 9-lakh-scaled-down evidence.
3. **Persistence/event consistency:** convert Admit Card, Scanning, Scoring, Objection, Result, Notification and Department to PostgreSQL-owned state and add outboxes/processed-event ledgers where events are produced/consumed.
4. **Mandatory scenarios:** add real infrastructure execution for scenarios 1, 2, 4, 7 and 10; do not mark PASS until process restart and broker/database behavior is demonstrated.
5. **Worker recovery:** replace simulated checkpoint Maps with durable jobs, priority workers, heartbeats, leases, idempotency and restart recovery.
6. **Object storage:** wire MinIO for photos, sheet images and PDFs; store references rather than blobs.
7. **Privacy/RBAC:** verify JWTs and enforce candidate ownership for candidate read/write endpoints; add role tokens and guards for admin/department routes.
8. **Result/scoring:** add final-key completeness gates, immutable revisions, answer-key/normalisation versions, sheet-image provenance and rebuildable ranking read models.
9. **Notifications/department:** add throttled queues, delivery receipts, 100/s simulator, alternate channel reconciliation and durable department retry.
10. **Frontend:** remove hardcoded/unsupported workflows, connect examination catalogue, candidate admit-card download/QR, notification status and audit/queue monitoring.
11. **Testing:** implement property tests, 18 scenario runner cases, fault injection, load test, seeded staff accounts and browser automation.
12. **Documentation:** complete OpenAPI/event/queue catalogues, operations evidence, scenario pass/fail table and honest demo/publication limitations.

## J. Honest submission verdict

**Not ready.**

The repository has a coherent three-service persistence foundation and builds successfully, but the most important failure-recovery requirements are not runtime-verified. Seven lifecycle services remain process-local, object storage and Redis are not wired into business flows, privacy authorization is absent, and all mandatory/integration assertions are blocked or unexecuted. A successful build or source-level unit test is not evidence that the assessment invariants survive restarts and reordering.
