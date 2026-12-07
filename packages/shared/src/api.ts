export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'ACCOUNT_DISABLED'
  | 'ACCOUNT_LINKING_CONFLICT'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'TENANT_ISOLATION_VIOLATION'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_SERVER_ERROR';

export interface ApiMeta {
  readonly requestId: string;
  readonly timestamp: string;
  readonly apiVersion: 'v1';
}

export interface ApiSuccessResponse<T> {
  readonly success: true;
  readonly data: T;
  readonly meta: ApiMeta;
}

export interface ApiErrorDetail {
  readonly field?: string;
  readonly message: string;
}

export interface ApiErrorResponse {
  readonly success: false;
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly details?: ReadonlyArray<ApiErrorDetail>;
  };
  readonly meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface DatabaseHealthSummary {
  readonly status: 'up' | 'down' | 'not_configured';
  readonly latencyMs?: number;
}

export interface HealthCheckData {
  readonly service: 'medislot-api';
  readonly status: 'ok';
  readonly environment: string;
  readonly version: string;
  readonly uptimeSeconds: number;
  readonly database?: DatabaseHealthSummary;
}
