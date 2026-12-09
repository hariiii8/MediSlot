# MediSlot Monitoring and Troubleshooting

## Health & Readiness Endpoints

- `GET /api/v1/health`: Returns service status, uptime, and database health.
- `GET /api/v1/health/db`: Returns `200` if PostgreSQL is reachable, `503` otherwise.
- `GET /api/v1/ready`: Render readiness probe (`200` when DB is up, `503` when down).

## Structured Logging

- Pino JSON logging with `requestId` correlation in `apps/api`.
- Sensitive tokens, passwords, and Razorpay secrets are never logged.
