# Database Design and Migrations

The PostgreSQL database is split into independently owned schemas:

- `application`: Candidate, Application, DistrictPreference, AccessibilityRequirement, OutboxEvent and ProcessedEvent.
- `payment`: Payment, PaymentTransaction, Refund, ApplicationReference, OutboxEvent and ProcessedEvent.
- `allocation`: Centre, ExaminationShift, CentreCapacity, SeatAllocation, AllocationRequest, PaymentConfirmation, OutboxEvent and ProcessedEvent.

The first migration for each schema is in its service `prisma/migrations/0001_initial/migration.sql`. Allocation migrations enforce `used <= capacity` and `groundFloorUsed <= groundFloorCapacity` with SQL check constraints. Application is unique per candidate, payments are unique per application and idempotency key, gateway callback IDs are unique, and allocations are unique per application and candidate.

Generate Prisma clients:

```powershell
npm run db:generate
```

Deploy migrations to a reachable database:

```powershell
$env:DATABASE_URL = "postgresql://pariksha:pariksha@localhost:5432/parikshahub"
npm run db:migrate
```

The migration script adds the service schema to each connection URL. The Compose services instead receive schema-scoped `DATABASE_URL` values and run `prisma migrate deploy` before their API starts.

Migration execution and persistence/restart tests require a live PostgreSQL server. No local server or Docker runtime was available in the implementation environment, so migrations have only been generated and schemas validated, not applied.
