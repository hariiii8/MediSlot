import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { ApiEnv } from '@medislot/config';
import { createLogger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { createHealthRouter } from './routes/health.js';

export function createApp(env: ApiEnv) {
  const app = express();
  const logger = createLogger(env.LOG_LEVEL);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ALLOWED_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContextMiddleware);

  app.use(env.API_PREFIX, createHealthRouter(env));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return { app, logger };
}
