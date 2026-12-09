# MediSlot Database Operations

## Connection & Pooling

- Managed by `@medislot/database` (`createDatabaseClient`) using `pg.Pool`.
- Production Render PostgreSQL requires SSL (`?sslmode=require` in `DATABASE_URL`).

## Safe Migration Procedure

- Migrations are stored in `packages/database/drizzle/`.
- Never auto-run destructive migrations at app startup.
- Verify schema consistency: `npm run db:check --workspace=@medislot/database`
- Apply migrations: `npm run db:migrate --workspace=@medislot/database`

## Rollback Limitations

- Drizzle migrations are forward-only SQL scripts. Rollbacks require a new forward migration or restoring from a pre-migration snapshot.
