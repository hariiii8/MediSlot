import 'dotenv/config';
import { parseApiEnv } from '@medislot/config';
import { createApp } from './app.js';

function bootstrap(): void {
  const env = parseApiEnv(process.env);
  const { app, logger } = createApp(env);

  const server = app.listen(env.API_PORT, () => {
    logger.info(
      {
        port: env.API_PORT,
        apiPrefix: env.API_PREFIX,
        environment: env.NODE_ENV,
      },
      'MediSlot API foundation server listening',
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down MediSlot API server');
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
