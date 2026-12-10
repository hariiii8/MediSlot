import type { Express } from 'express';

let cachedApp: Express | null = null;

async function getApp(): Promise<Express> {
  if (!cachedApp) {
    const [{ parseApiEnv }, { createApp }] = await Promise.all([
      import('@medislot/config'),
      import('../apps/api/src/app.js'),
    ]);
    const env = parseApiEnv(process.env);
    cachedApp = createApp(env).app;
  }
  return cachedApp;
}

export default async function handler(req: unknown, res: unknown) {
  const app = await getApp();
  return app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
}
