# BE2 Implementation Plan

## Scope and constraints

Use the existing Express 5, TypeORM, and PostgreSQL architecture. Do not edit
`.env`, rewrite the initial migration, enable synchronization, or alter the live
database schema without confirming it first.

## Work items

1. **Session lifecycle** — keep stop requests in the existing active/paused state
   until BE1 confirms completion; reject invalid transitions.
2. **Internal callback API** — validate and authenticate segment/completion
   callbacks; persist segments and translations transactionally and handle
   retries by session sequence number.
3. **SSE delivery** — expose session events, replay persisted segments after a
   cursor, fan out committed events, heartbeat, and clean up disconnected clients.
4. **Configuration and contracts** — configure CORS from `CORS_ORIGIN`, document
   the BE1 callback contract and required live-schema inspection.
5. **Verification** — add focused tests runnable without BE1 or PostgreSQL and
   run tests plus TypeScript checks.

## Database safety gate

No schema migration will be created in this batch. The only checked-in migration
creates both camelCase scalar columns and snake_case relation columns for several
tables. The actual database is unreachable in the current environment, so entity
mapping repairs and unique constraints are deferred until the live columns,
constraints, and existing duplicate data have been inspected.
