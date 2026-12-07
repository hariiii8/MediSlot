import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseApiEnv, parseWebEnv } from './env.js';

describe('parseApiEnv', () => {
  it('parses defaults cleanly for development without requiring external secrets', () => {
    const env = parseApiEnv({});
    expect(env.NODE_ENV).toBe('development');
    expect(env.API_PORT).toBe(4000);
    expect(env.API_PREFIX).toBe('/api/v1');
    expect(env.CORS_ALLOWED_ORIGINS).toEqual(['http://localhost:5173']);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('parses comma-separated CORS origins and custom port', () => {
    const env = parseApiEnv({
      NODE_ENV: 'production',
      API_PORT: '8080',
      API_PREFIX: '/api/v1',
      CORS_ALLOWED_ORIGINS: 'https://medislot.in, https://admin.medislot.in',
      LOG_LEVEL: 'warn',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/medislot_prod',
    });
    expect(env.NODE_ENV).toBe('production');
    expect(env.API_PORT).toBe(8080);
    expect(env.CORS_ALLOWED_ORIGINS).toEqual(['https://medislot.in', 'https://admin.medislot.in']);
  });

  it('validates DATABASE_URL format and requires it in production mode', () => {
    expect(() => parseApiEnv({ NODE_ENV: 'production' })).toThrow(EnvValidationError);
    expect(() => parseApiEnv({ DATABASE_URL: 'mysql://user:pass@localhost:3306/db' })).toThrow(
      EnvValidationError,
    );

    const prodEnv = parseApiEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/medislot_prod',
      DATABASE_SSL: 'true',
      DATABASE_POOL_MAX: '20',
    });
    expect(prodEnv.DATABASE_URL).toBe('postgresql://user:pass@localhost:5432/medislot_prod');
    expect(prodEnv.DATABASE_SSL).toBe(true);
    expect(prodEnv.DATABASE_POOL_MAX).toBe(20);
  });

  it('throws EnvValidationError without leaking invalid raw values on bad port', () => {
    expect(() => parseApiEnv({ API_PORT: 'not-a-port' })).toThrow(EnvValidationError);
    try {
      parseApiEnv({ API_PORT: 'super-secret-leak' });
    } catch (err) {
      expect(err).toBeInstanceOf(EnvValidationError);
      expect((err as Error).message).not.toContain('super-secret-leak');
    }
  });
});

describe('parseWebEnv', () => {
  it('applies safe local development defaults', () => {
    const env = parseWebEnv({});
    expect(env.VITE_API_BASE_URL).toBe('http://localhost:4000/api/v1');
    expect(env.VITE_APP_ENV).toBe('development');
  });

  it('rejects invalid VITE_API_BASE_URL', () => {
    expect(() => parseWebEnv({ VITE_API_BASE_URL: 'invalid-url' })).toThrow(EnvValidationError);
  });
});
