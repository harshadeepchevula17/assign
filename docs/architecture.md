# Architecture and Event Flow

```mermaid
flowchart LR
  Browser[React + Vite portals] --> Gateway[Express API Gateway]
  Gateway --> App[Application service]
  Gateway --> Pay[Payment service]
  Gateway --> Alloc[Allocation service]
  Gateway --> Card[Admit Card service]
  Gateway --> Scan[Scanning service]
  Gateway --> Score[Scoring service]
  Gateway --> Obj[Objection service]
  Gateway --> Result[Result service]
  Gateway --> Notify[Notification service]
  Gateway --> Dept[Department service]

  App --> AppDB[(PostgreSQL application schema)]
  Pay --> PayDB[(PostgreSQL payment schema)]
  Alloc --> AllocDB[(PostgreSQL allocation schema)]
  App --> AppOutbox[Application outbox worker]
  Pay --> PayOutbox[Payment outbox worker]
  Alloc --> AllocOutbox[Allocation outbox worker]
  AppOutbox --> Broker[(RabbitMQ durable topic exchange)]
  PayOutbox --> Broker
  AllocOutbox --> Broker
  Broker --> PayConsumer[Payment ApplicationSubmitted consumer]
  Broker --> AllocConsumer[Allocation request/payment consumer]
  Broker --> AppConsumer[Application payment status consumer]
  PayConsumer --> PayDB
  AllocConsumer --> AllocDB
  AppConsumer --> AppDB
  Scan --> MinIO[(MinIO; not yet wired)]
  Gateway -. health and cache components .-> Redis[(Redis; not yet wired)]
```

## Database ownership

- Application owns candidates, profiles, preferences, applications, its outbox and processed event ledger.
- Payment owns payment attempts, callback transaction IDs, refunds, application references, its outbox and processed event ledger.
- Allocation owns centres, shift capacity counters, seat allocations, application requests, payment confirmations, its outbox and processed event ledger.
- Each service has a dedicated Prisma client output and a PostgreSQL schema. The same Postgres instance hosts those schemas for local Compose.

## Transactional message flow

1. Application creates a candidate/application and corresponding event envelope in the same Prisma transaction.
2. Its outbox worker leases unpublished rows in PostgreSQL, publishes persistent confirmed messages, then marks each row published.
3. If the process crashes after publish and before marking, publication can repeat. Event IDs are stable and consumers insert their ID into `ProcessedEvent` in the same transaction as the business effect.
4. Payment callbacks transactionally record unique callback IDs, update payment status, and write `PaymentCompleted`/`PaymentFailed` to the outbox.
5. Allocation consumes `ApplicationSubmitted` and payment events. It retains out-of-order payment confirmation, atomically reserves seat counters, writes the allocation, and emits `CandidateAllocated`.
6. Consumer failures are routed through durable TTL retry queues and then a durable dead-letter queue. Messages are acknowledged only after the transactional handler succeeds or the retry/dead-letter publication is confirmed.

The code path and migrations are present; full behavior against a running broker/database has not been exercised in this environment.
