import { parseApiEnv } from '@medislot/config';
import { createApp } from '../../api/src/app.js';

let cachedApp: ReturnType<typeof createApp>['app'] | null = null;

function getApp() {
  if (!cachedApp) {
    const env = parseApiEnv(process.env);
    cachedApp = createApp(env).app;
  }
  return cachedApp;
}

export default function handler(req: unknown, res: unknown) {
  const app = getApp();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
