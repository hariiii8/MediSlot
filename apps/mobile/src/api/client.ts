export interface MobileApiConfig {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createMobileApiClient(config: MobileApiConfig) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await config.getToken();
    const res = await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
    const body = (await res.json()) as {
      success?: boolean;
      data?: T;
      error?: { message?: string };
    };
    if (!res.ok || !body.success) {
      throw new Error(body.error?.message ?? `Request failed (${res.status})`);
    }
    return body.data as T;
  }

  return {
    discoverDoctors: (search = '') =>
      request<{
        doctors: Array<{
          doctorId: string;
          fullName: string;
          hospitalName: string;
          branchName: string;
          departmentName: string;
        }>;
      }>(`/api/v1/discovery/doctors?search=${encodeURIComponent(search)}`),
    listAppointments: () =>
      request<{
        appointments: Array<{
          id: string;
          bookingReference: string;
          tokenNumber: number;
          status: string;
          tokenBookingFeePaise: number;
          qrPassToken: string | null;
        }>;
      }>('/api/v1/appointments'),
    createAppointment: (payload: Record<string, unknown>) =>
      request('/api/v1/appointments', { method: 'POST', body: JSON.stringify(payload) }),
    createPaymentOrder: (appointmentId: string, idempotencyKey: string) =>
      request('/api/v1/payments/orders', {
        method: 'POST',
        body: JSON.stringify({ appointmentId, idempotencyKey }),
      }),
    getQueueBoard: (hospitalId: string, branchId: string, doctorId: string, date: string) =>
      request(
        `/api/v1/queue/hospitals/${hospitalId}/board?branchId=${branchId}&doctorId=${doctorId}&date=${date}`,
      ),
    registerDeviceToken: (fcmToken: string, platform: 'ANDROID' | 'IOS' | 'WEB') =>
      request('/api/v1/notifications/device-tokens', {
        method: 'POST',
        body: JSON.stringify({ fcmToken, platform }),
      }),
  };
}
