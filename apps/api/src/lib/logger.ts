import pino from 'pino';
import type { LogLevel } from '@medislot/config';

export function createLogger(level: LogLevel, serviceName = 'medislot-api') {
  return pino({
    level,
    base: { service: serviceName },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.token',
        '*.secret',
        '*.privateKey',
      ],
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export type AppLogger = ReturnType<typeof createLogger>;
