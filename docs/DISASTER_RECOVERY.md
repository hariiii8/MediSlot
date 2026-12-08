# Disaster Recovery

- **Database:** PostgreSQL 16 with Drizzle ORM incremental migrations (`0000`–`0004`).
- **Backups:** Automated daily `pg_dump` / volume snapshots recommended before running migrations in staging/production.
- **Rollback:** API container (`apps/api/Dockerfile`) is stateless; roll back by redeploying the previous image tag.
