# Release Checklist

- [x] `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build`
- [x] `npm run db:check --workspace=@medislot/database`
- [x] Live PostgreSQL integration tests (`RUN_LIVE_DB_TESTS=true`)
- [ ] Configure production Razorpay, Firebase, FCM/APNs, and signing credentials
