import { z } from 'zod';

export const APP_ENVIRONMENTS = ['development', 'test', 'production'] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const postgresUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
    'DATABASE_URL must be a valid postgresql:// or postgres:// connection string',
  );

const booleanStringSchema = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const apiEnvSchema = z
  .object({
    NODE_ENV: z.enum(APP_ENVIRONMENTS).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_PREFIX: z
      .string()
      .trim()
      .min(1)
      .startsWith('/', 'API_PREFIX must start with "/"')
      .default('/api/v1'),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .trim()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .refine((origins) => origins.length > 0, {
        message: 'CORS_ALLOWED_ORIGINS must include at least one valid origin',
      }),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    DATABASE_URL: postgresUrlSchema.optional(),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DATABASE_SSL: booleanStringSchema,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required in production mode',
      });
    }
  });

const webEnvSchema = z.object({
  VITE_API_BASE_URL: z.string().trim().url('VITE_API_BASE_URL must be a valid URL'),
  VITE_APP_ENV: z.enum(APP_ENVIRONMENTS).default('development'),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
export type WebEnv = z.infer<typeof webEnvSchema>;

/**
 * Thrown when startup environment validation fails.
 * Never embeds raw secret values in error messages.
 */
export class EnvValidationError extends Error {
  public readonly issues: ReadonlyArray<{ field: string; message: string }>;

  constructor(scope: 'API' | 'WEB', issues: ReadonlyArray<{ field: string; message: string }>) {
    const formatted = issues.map((issue) => `  - ${issue.field}: ${issue.message}`).join('\n');
    super(
      `Invalid ${scope} environment configuration:\n${formatted}\nCheck .env.example for required variable definitions.`,
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

function formatZodIssues(error: z.ZodError): Array<{ field: string; message: string }> {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'root',
    message: issue.message,
  }));
}

/**
 * Validates backend API environment variables at startup.
 * Fails fast with safe, actionable diagnostics if required variables are invalid.
 */
export function parseApiEnv(rawEnv: Record<string, string | undefined>): ApiEnv {
  const result = apiEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    throw new EnvValidationError('API', formatZodIssues(result.error));
  }
  return result.data;
}

/**
 * Validates public web environment variables (`VITE_*`).
 * Ensures backend secrets are never required or expected by browser bundles.
 */
export function parseWebEnv(rawEnv: Record<string, string | undefined>): WebEnv {
  const normalized = {
    VITE_API_BASE_URL: rawEnv.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1',
    VITE_APP_ENV: rawEnv.VITE_APP_ENV ?? 'development',
  };
  const result = webEnvSchema.safeParse(normalized);
  if (!result.success) {
    throw new EnvValidationError('WEB', formatZodIssues(result.error));
  }
  return result.data;
}
