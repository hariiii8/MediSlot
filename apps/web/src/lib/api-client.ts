import type {
  ApiResponse,
  AuthMeResponse,
  AuthServiceStatusResponse,
  SelectHospitalContextInput,
} from '@medislot/shared';
import { webEnv } from './firebase';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AuthApiClient {
  fetchStatus(): Promise<AuthServiceStatusResponse>;
  fetchMe(idToken: string): Promise<AuthMeResponse>;
  selectContext(idToken: string, input: SelectHospitalContextInput): Promise<AuthMeResponse>;
  clearContext(idToken: string): Promise<AuthMeResponse>;
}

async function requestJson<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${webEnv.VITE_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const body = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !body.success) {
    const errorCode = body.success ? 'UNKNOWN_ERROR' : body.error.code;
    const errorMessage = body.success
      ? `Request failed with status ${response.status}`
      : body.error.message;
    throw new ApiClientError(response.status, errorCode, errorMessage);
  }

  return body.data;
}

export function createAuthApiClient(): AuthApiClient {
  return {
    fetchStatus() {
      return requestJson<AuthServiceStatusResponse>('/auth/status', { method: 'GET' });
    },
    fetchMe(idToken: string) {
      return requestJson<AuthMeResponse>('/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
      });
    },
    selectContext(idToken: string, input: SelectHospitalContextInput) {
      return requestJson<AuthMeResponse>('/auth/context', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(input),
      });
    },
    clearContext(idToken: string) {
      return requestJson<AuthMeResponse>('/auth/context/clear', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
    },
  };
}
