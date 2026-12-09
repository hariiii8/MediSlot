# MediSlot Backup and Recovery Plan

## Backup Strategy

- **Render PostgreSQL:** Automated daily snapshots enabled on paid Render PostgreSQL plans; manual `pg_dump` before major migrations.
- **Retention:** Minimum 7 daily backups for staging, 30 daily backups for production.

## Restore Procedure

1. Put `medislot-api` in maintenance mode / scale to 0.
2. Restore target PostgreSQL database from Render snapshot or `pg_restore`.
3. Verify table counts and migration history (`__drizzle_migrations`).
4. Restart `medislot-api` and verify `/api/v1/ready`.
