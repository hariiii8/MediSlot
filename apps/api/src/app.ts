import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { ApiEnv } from '@medislot/config';
import { createDatabaseClient, type DatabaseClient } from '@medislot/database';
import type { AuthRepository } from './auth/auth-repository.js';
import { createDrizzleAuthRepository } from './auth/drizzle-auth-repository.js';
import { createFirebaseTokenVerifier, type FirebaseTokenVerifier } from './auth/token-verifier.js';
import { createLogger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { createAdminAnalyticsRouter } from './routes/admin-analytics.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createHealthRouter } from './routes/health.js';
import { createAppointmentsRouter } from './routes/appointments.js';
import { createDiscoveryRouter } from './routes/discovery.js';
import { createHospitalManagementRouter } from './routes/hospital-management.js';
import { createInvitationsRouter } from './routes/invitations.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createOnboardingRouter } from './routes/onboarding.js';
import { createPatientsRouter } from './routes/patients.js';
import { createPaymentsRouter } from './routes/payments.js';
import { createQueueRouter } from './routes/queue.js';

export interface CreateAppOptions {
  readonly databaseClient?: DatabaseClient | null;
  readonly tokenVerifier?: FirebaseTokenVerifier;
  readonly authRepository?: AuthRepository | null;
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

  const tokenVerifier = options.tokenVerifier ?? createFirebaseTokenVerifier(env, logger);

  const authRepository =
    options.authRepository !== undefined
      ? options.authRepository
      : databaseClient
        ? createDrizzleAuthRepository(databaseClient.db)
        : null;

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ALLOWED_ORIGINS,
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(requestContextMiddleware);

  const routerDeps = {
    db: databaseClient?.db ?? null,
    tokenVerifier,
    authRepository,
  };

  app.use(env.API_PREFIX, createHealthRouter(env, databaseClient));
  app.use(`${env.API_PREFIX}/auth`, createAuthRouter({ env, tokenVerifier, authRepository }));
  app.use(`${env.API_PREFIX}/onboarding`, createOnboardingRouter(routerDeps));
  app.use(`${env.API_PREFIX}/invitations`, createInvitationsRouter(routerDeps));
  app.use(`${env.API_PREFIX}/admin`, createAdminRouter(routerDeps));
  app.use(`${env.API_PREFIX}/hospitals`, createHospitalManagementRouter(routerDeps));
  app.use(`${env.API_PREFIX}/patients`, createPatientsRouter(routerDeps));
  app.use(`${env.API_PREFIX}/discovery`, createDiscoveryRouter(routerDeps));
  app.use(`${env.API_PREFIX}/appointments`, createAppointmentsRouter(routerDeps));
  app.use(`${env.API_PREFIX}/payments`, createPaymentsRouter(routerDeps));
  app.use(`${env.API_PREFIX}/queue`, createQueueRouter(routerDeps));
  app.use(`${env.API_PREFIX}/notifications`, createNotificationsRouter(routerDeps));
  app.use(env.API_PREFIX, createAdminAnalyticsRouter(routerDeps));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return { app, logger, databaseClient, tokenVerifier, authRepository };
}
