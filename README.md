# ParikshaHub

ParikshaHub is a TypeScript microservice prototype for the examination lifecycle. Application, Payment and Allocation now have Prisma-backed persistence code, independent PostgreSQL schemas, transactional outboxes and RabbitMQ event consumers. Database and broker runtime behavior remains unverified here because Docker/PostgreSQL/RabbitMQ are not available in the environment.

## One-command Docker startup

Prerequisite: Docker Desktop/Engine with Compose v2.20 or newer.

```powershell
Copy-Item .env.example .env
npm run start:all
```

`start:all` builds and starts the Compose stack, then waits up to five minutes for its health checks. The gateway readiness check requires all ten APIs to answer `/health`; the frontend waits for the ready gateway. The command returns after services are healthy and leaves them running in the background.

URLs: frontend `http://localhost:5173`, gateway `http://localhost:4000`, RabbitMQ management UI `http://localhost:15672`, MinIO console `http://localhost:9001`. Follow logs with `docker compose logs -f`; stop the stack with `docker compose down`. Persistent data uses Compose volumes. Service containers apply their Prisma migrations before starting.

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

Start the remaining API services, each in its own terminal:

```powershell
npm run dev:admit-card
npm run dev:scanning
npm run dev:scoring
npm run dev:objection
npm run dev:result
npm run dev:notification
npm run dev:department
```

After all ten APIs report healthy, start the gateway in one terminal and the frontend in another:

```powershell
npm run dev:gateway
```

```powershell
npm run dev:frontend
```

The mandatory test preflight checks all ten APIs through the gateway's `/ready` endpoint before executing a scenario.

## Build and tests

```powershell
npm run build
npm test
npm run test:mandatory
npm run test:integration
```

`npm run test:mandatory` first polls the gateway `/ready` endpoint for all ten APIs. If prerequisites are unavailable, it exits with an infrastructure-precheck message and does not report scenario failures. After readiness succeeds, the five HTTP scenarios run as assertions.

`npm run test:integration` builds the project and requires migrated service schemas plus real PostgreSQL and RabbitMQ connections. It requires `APPLICATION_DATABASE_URL`, `PAYMENT_DATABASE_URL`, `ALLOCATION_DATABASE_URL`, and `RABBITMQ_URL`; it fails before running assertions if any prerequisite is unavailable. No infrastructure tests are skipped.

For local verification without Compose, set those four variables to schema-scoped connection URLs before running the integration command. For example:

```powershell
$env:APPLICATION_DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=application"
$env:PAYMENT_DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=payment"
$env:ALLOCATION_DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub?schema=allocation"
$env:RABBITMQ_URL = "amqp://pariksha:pariksha@localhost:5672"
npm run test:integration
```

No live database, broker, container startup, or end-to-end frontend verification was available in the implementation environment. A successful build or readiness-script precheck is not evidence that these services ran.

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
