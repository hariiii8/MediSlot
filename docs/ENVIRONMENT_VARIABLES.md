# MediSlot Environment Variables

## Backend (`apps/api`)

- `NODE_ENV`: `development` | `test` | `production`
- `PORT`: `4000` (local) / `10000` (Render)
- `HOST`: `127.0.0.1` (local) / `0.0.0.0` (Render)
- `API_PREFIX`: `/api/v1`
- `LOG_LEVEL`: `info` | `debug` | `silent`
- `DATABASE_URL`: PostgreSQL connection string (`postgresql://...`)
- `CORS_ORIGIN`: Comma-separated allowed origins (e.g. `https://medislot.vercel.app`)
- `FIREBASE_PROJECT_ID`: Firebase project ID
- `FIREBASE_CLIENT_EMAIL`: Firebase Admin service-account email
- `FIREBASE_PRIVATE_KEY`: Firebase Admin private key (preserve `\n` newlines)
- `RAZORPAY_KEY_ID`: Razorpay API key ID
- `RAZORPAY_KEY_SECRET`: Razorpay API key secret
- `RAZORPAY_WEBHOOK_SECRET`: Razorpay webhook signing secret

## Frontend (`apps/web`)

- `VITE_API_BASE_URL`: Public URL of `apps/api`
- `VITE_FIREBASE_API_KEY`: Firebase Web API key
- `VITE_FIREBASE_AUTH_DOMAIN`: Firebase Auth domain
- `VITE_FIREBASE_PROJECT_ID`: Firebase project ID
- `VITE_FIREBASE_APP_ID`: Firebase Web App ID
- `VITE_FIREBASE_MESSAGING_SENDER_ID`: Firebase Messaging sender ID

## Mobile (`apps/mobile`)

- `EXPO_PUBLIC_API_BASE_URL`: Public URL of `apps/api`
