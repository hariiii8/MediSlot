import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { ApiEnv } from '@medislot/config';
import { createDatabaseClient, type DatabaseClient } from '@medislot/database';
import { createLogger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { createHealthRouter } from './routes/health.js';

export interface CreateAppOptions {
  readonly databaseClient?: DatabaseClient | null;
}

export function createApp(env: ApiEnv, options: CreateAppOptions = {}) {
  const app = express();
  const logger = createLogger(env.LOG_LEVEL);

  const databaseClient =
    options.databaseClient !== undefined
      ? options.databaseClient
      : env.DATABASE_URL
        ? createDatabaseClient(env.DATABASE_URL, {
            maxConnections: env.DATABASE_POOL_MAX,
            ssl: env.DATABASE_SSL,
            onPoolError: (errorCode, message) => {
              logger.error({ errorCode, message }, 'PostgreSQL pool error');
            },
          })
        : null;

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

  app.use(env.API_PREFIX, createHealthRouter(env, databaseClient));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return { app, logger, databaseClient };
}
