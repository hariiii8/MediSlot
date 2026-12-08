# CI/CD Pipeline

- Defined in `.github/workflows/ci.yml`.
- Runs on push/PR to `main`: `format:check`, `lint`, `build`, `typecheck`, `test`, and `db:check`.
