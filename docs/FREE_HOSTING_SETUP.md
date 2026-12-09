# MediSlot Zero-Budget Hosting Setup (₹0 College Demo)

> **Note:** This setup is for a **college-project demonstration deployment** using strictly **₹0 free-tier services**, not production infrastructure.

## Stack & Free-Tier Limits

- **Frontend:** Vercel Hobby (Free) — `apps/web`, Vite SPA (`dist/`).
- **Backend:** Render Web Service (Free) — `medislot-api` (`render.yaml`).
  - _Limitations:_ 15-minute idle spin-down, 30–60s cold starts, ephemeral filesystem (no persistent disk).
- **Database:** Neon PostgreSQL (Free) — `medislot_staging`.
  - _Limitations:_ Scale-to-zero after inactivity, free storage/compute quotas.
- **Authentication:** Firebase Spark (Free) — **Google Sign-In** is free on Spark.
  - _Limitation:_ **Firebase Phone OTP** may require the Blaze billing plan for paid SMS; keep Phone OTP disabled unless billing is authorized.
- **Notifications:** Firebase Cloud Messaging (Free).
- **Payments:** Razorpay **Test Mode** only (no live keys, no real charges; token booking fees only).

## Step-by-Step Setup

### 1. Neon PostgreSQL (Free)

1. Create a free account at [neon.tech](https://neon.tech) and create a new project.
2. Create a database named `medislot_staging`.
3. Copy the **pooled** connection string (`postgresql://...?sslmode=require`).
4. Run migrations from your local machine against Neon:
   ```powershell
   $env:DATABASE_URL="<your-neon-pooled-url>"
   npm run db:migrate --workspace=@medislot/database
   ```

### 2. Render Web Service (Free)

1. Sign in to [dashboard.render.com](https://dashboard.render.com) and connect `hariiii8/MediSlot`.
2. Deploy using `render.yaml` (`medislot-api`, `plan: free`).
3. Set `DATABASE_URL` (Neon pooled URL), `CORS_ORIGIN` (your Vercel URL), Firebase Admin vars, and Razorpay Test Mode keys.
4. Verify `GET https://<render-url>/api/v1/ready` returns `200`.

### 3. Vercel Hobby (Free)

1. Run `vercel login` in your terminal.
2. Link `apps/web` (Root Directory: `apps/web`, Output Directory: `dist`).
3. Set `VITE_API_BASE_URL` to `https://<render-url>` and your `VITE_FIREBASE_*` variables.
4. Deploy with `vercel --prod`.

## Render Free Account Status

- **Status:** `BLOCKED` — Render previously requested payment verification on this account. Under the strict ₹0 / no-card policy, do **not** enter card details. Use an alternative no-card free backend host or local Docker/tunneling for demos until a no-card backend host is authorized.

## Neon Pooled vs. Direct Connection

- **Runtime (`DATABASE_URL`):** Use Neon's **pooled** connection string (`-pooler` host, `?sslmode=require`).
- **Migrations (`npm run db:migrate --workspace=@medislot/database`):** Use Neon's **direct** (unpooled) connection string to avoid PgBouncer prepared-statement/advisory-lock issues. Never target local `127.0.0.1:5434` or DentalVis (`5432`).

## Safe Deployment Order & Post-Deployment Checks

1. Provision Neon Free (`medislot_staging`) and run migrations against the **direct** URL.
2. Deploy backend (`medislot-api`) to an eligible no-card host and verify `GET /api/v1/health` and `GET /api/v1/ready` return `200`.
3. Run `vercel login`, link `apps/web` (Root Directory: `apps/web`, Output Directory: `dist`), set `VITE_API_BASE_URL` and `VITE_FIREBASE_*`, and deploy with `vercel --prod`.
4. **Rollback:** Revert Vercel/backend deployment to the previous release; restore Neon from snapshot if needed.
