# ParikshaHub

ParikshaHub is an event-driven examination platform built as independently running TypeScript services.

## Quick start

```bash
cp .env.example .env
docker compose up --build
```

Docker is required for the complete platform. The gateway is available at `http://localhost:4000`.

## Current implementation status

The foundation and minimum core lifecycle services are being implemented. The codebase distinguishes implemented, tested, partial and unimplemented work in `docs/solution.md`.

## Demo credentials

Demo candidate: `candidate-<run-id>@example.com` / `Password123` (created through `/api/application/register`).
Demo administrator/evaluator/department accounts require seed configuration and are documented as pending until seed migrations are completed.

## Test commands

```bash
npm run build
npm test
npm run test:scenarios
npm run test:mandatory
```

The scenario runner requires the core services and gateway to be running.

| Scenario | Status |
| --- | --- |
| 1 Payment duplicate callback | Implemented and exercised locally |
| 2 Deterministic allocation | Implemented and exercised locally |
| 4 Admit-card worker recovery | Implemented as a resumable checkpoint worker |
| 7 Resumable duplicate scan upload | Implemented and exercised locally |
| 10 Versioned key re-scoring/drop | Implemented and exercised locally |
| 3, 5, 9, 11-18 | Not implemented or partial |

See `docs/assessment-audit.md` for exact test implementation, actual output, infrastructure verification and remaining blockers.
