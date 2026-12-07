import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as relations from './relations.js';
import * as schema from './schema/index.js';

export const fullSchema = {
  ...schema,
  ...relations,
};

export type MediSlotDatabase = NodePgDatabase<typeof fullSchema>;

export interface DatabaseClientOptions {
  readonly maxConnections?: number;
  readonly ssl?: boolean;
  readonly connectionTimeoutMs?: number;
  readonly idleTimeoutMs?: number;
  readonly onPoolError?: (errorCode: string | undefined, message: string) => void;
}

export interface DatabaseClient {
  readonly pool: Pool;
  readonly db: MediSlotDatabase;
}

export type DatabaseHealthStatus = 'up' | 'down' | 'not_configured';

export interface DatabaseHealthCheckResult {
  readonly status: DatabaseHealthStatus;
  readonly latencyMs?: number;
  readonly message?: string;
}

/**
 * Masks credentials inside any unexpected error message so DATABASE_URL is never exposed.
 */
function sanitizeDatabaseErrorMessage(message: string): string {
  return message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, 'postgresql://[REDACTED]');
}

export function createDatabaseClient(
  databaseUrl: string,
  options: DatabaseClientOptions = {},
): DatabaseClient {
  const poolConfig: PoolConfig = {
    connectionString: databaseUrl,
    max: options.maxConnections ?? 10,
    idleTimeoutMillis: options.idleTimeoutMs ?? 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? 5_000,
    ...(options.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
  };

  const pool = new Pool(poolConfig);

  pool.on('error', (err) => {
    const pgCode = (err as { code?: string }).code;
    const safeMessage = sanitizeDatabaseErrorMessage(err.message);
    if (options.onPoolError) {
      options.onPoolError(pgCode, safeMessage);
    }
  });

  const db = drizzle(pool, { schema: fullSchema });
  return { pool, db };
}

export async function checkDatabaseHealth(
  pool: Pick<Pool, 'query'> | null | undefined,
): Promise<DatabaseHealthCheckResult> {
  if (!pool) {
    return {
      status: 'not_configured',
      message: 'DATABASE_URL is not configured',
    };
  }

  const startedAt = performance.now();
  try {
    await pool.query('SELECT 1');
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    return {
      status: 'up',
      latencyMs,
    };
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'Unknown database error';
    return {
      status: 'down',
      message: sanitizeDatabaseErrorMessage(rawMessage),
    };
  }
}

export async function closeDatabaseClient(client: DatabaseClient): Promise<void> {
  await client.pool.end();
}
