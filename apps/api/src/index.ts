import 'dotenv/config';
import { parseApiEnv } from '@medislot/config';
import { closeDatabaseClient } from '@medislot/database';
import { createApp } from './app.js';

function bootstrap(): void {
  const env = parseApiEnv(process.env);
  const { app, logger, databaseClient } = createApp(env);

  const server = app.listen(env.API_PORT, () => {
    logger.info(
      {
        port: env.API_PORT,
        apiPrefix: env.API_PREFIX,
        environment: env.NODE_ENV,
        databaseConfigured: Boolean(databaseClient),
      },
      'MediSlot API foundation server listening',
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down MediSlot API server');
    server.close(async () => {
      if (databaseClient) {
        await closeDatabaseClient(databaseClient);
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
