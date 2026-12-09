# MediSlot Release Checklist

- [ ] `npm run format:check` passes
- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] `npm run build` passes
- [ ] `npm run db:check --workspace=@medislot/database` passes
- [ ] `RUN_LIVE_DB_TESTS=true npm run test` passes
- [ ] `git status` clean, no `.env` or secret files staged
- [ ] Backend deployed and `/api/v1/ready` returns `200`
- [ ] Frontend deployed on Vercel and nested SPA routes resolve
