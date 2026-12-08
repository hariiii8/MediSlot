# MediSlot Production Deployment & Hardening

- **API Container:** Multi-stage non-root `node:22-alpine` image in `apps/api/Dockerfile` with `/api/v1/health` `HEALTHCHECK`.
- **CI/CD:** GitHub Actions workflow in `.github/workflows/ci.yml` enforcing `format:check`, `lint`, `build`, `typecheck`, `test`, and `db:check`.
- **Database:** PostgreSQL 16 with Drizzle ORM migrations (`0000`–`0004`).
- **External Credentials Required for Production:** Razorpay live keys, Firebase production service account, FCM/APNs keys, and domain/TLS termination.
