# ParikshaHub

ParikshaHub is a TypeScript microservice prototype for the examination lifecycle. Application, Payment and Allocation now have Prisma-backed persistence code, independent PostgreSQL schemas, transactional outboxes and RabbitMQ event consumers. Database and broker runtime behavior remains unverified here because Docker/PostgreSQL/RabbitMQ are not available in the environment.

## One-command Docker startup

Prerequisite: Docker Engine/Desktop with Compose v2.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Intended URLs: candidate/admin/evaluator/department frontend `http://localhost:5173`, gateway `http://localhost:4000`, RabbitMQ management UI `http://localhost:15672`, MinIO console `http://localhost:9001`. Service containers run migrations before the three database-backed services start. Compose startup has not been executed in this environment.

Stop with `Ctrl+C`. Persistent data uses Compose volumes. Restart a service independently with `docker compose restart payment`. Scale consumer-bearing services with `docker compose up --scale allocation=2 allocation`; validate actual scaling once Docker is available.

## Environment

Copy `.env.example` to `.env`. Defaults are local development values, not deployment secrets. Replace all credentials before deployment. For connection-string credentials, percent-encode reserved URL characters.

## Local development without Compose

You need Node.js 20+, PostgreSQL, and RabbitMQ running locally. From PowerShell:

```powershell
npm ci
npm run db:generate
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub"
npm run db:migrate
```

In separate terminals, start the services. Set each Prisma service's schema-scoped database URL and the broker URL in that terminal:

```powershell
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=application"
$env:RABBITMQ_URL = "amqp://pariksha:pariksha@localhost:5672"
npm run dev:application
```

```powershell
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=payment"
$env:RABBITMQ_URL = "amqp://pariksha:pariksha@localhost:5672"
npm run dev:payment
```

```powershell
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=allocation"
$env:RABBITMQ_URL = "amqp://pariksha:pariksha@localhost:5672"
npm run dev:allocation
```

Start the gateway and frontend in additional terminals:

```powershell
npm run dev:gateway
npm run dev:frontend
```

Other APIs can be launched with `npm --workspace @parikshahub/<service> run dev`.

## Build and tests

```powershell
npm run build
npm test
npm run test:mandatory
npm run test:integration
```

`npm run test:mandatory` requires all required APIs running against PostgreSQL. `npm run test:integration` requires `PAYMENT_DATABASE_URL`, `APPLICATION_DATABASE_URL` and `RABBITMQ_URL`, with migrations already applied. Infrastructure-dependent tests are reported as skipped if their connection variables are absent; skipped is not a pass.

## Demo credentials and submission links

Candidates can register through the candidate portal. No admin, evaluator or department demo accounts are seeded yet. No public deployment URL or walkthrough video exists yet; these are not fabricated.

## Documentation

- [Architecture and event flow](docs/architecture.md)
- [Database and migrations](docs/database.md)
- [Derived requirements and decisions](docs/solution.md)
- [OpenAPI](docs/openapi.yaml)
- [Event catalogue](docs/events.md)
- [Operations](docs/operations.md)
- [Assessment readiness audit](docs/assessment-audit.md)
