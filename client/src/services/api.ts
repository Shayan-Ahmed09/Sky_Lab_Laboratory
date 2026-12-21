import { apiDownload, apiRequest, apiUpload, qs } from '@/lib/api';
import type {
  AdminAnalytics,
  AdminPatient,
  AppConfig,
  AppSettings,
  AuditLog,
  AvailabilityDay,
  Booking,
  LabTest,
  Notification,
  Paginated,
  PatientAnalytics,
  Payment,
  PaymentConfig,
  PaymentDetail,
  PaymentMetrics,
  Profile,
  ReportDetail,
  ReportSummary,
  Slot,
  TestCategory,
  User,
} from '@/types';

type TestInput = {
  testCode: string;
  name: string;
  categoryId: string;
  description: string;
  purpose?: string;
  sampleType: string;
  preparationInstructions?: string;
  fastingRequired: boolean;
  fastingHours?: number | null;
  turnaroundHours: number;
  price?: number | null;
  disclaimer?: string;
  isActive?: boolean;
};

type BookingInput = {
  testIds: string[];
  slotId: string;
  patientName: string;
  contactPhone: string;
  addressLine: string;
  city: string;
  dateOfBirth: string;
  emergencyContact?: string;
  notes?: string;
  preparationAcknowledged: true;
};

type BookingListParams = {
  search?: string;
  status?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
};

type ReportListParams = {
  search?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  page?: number;
  pageSize?: number;
};

export const api = {
  config: () => apiRequest<AppConfig>('/config'),

  auth: {
    me: () => apiRequest<{ user: User; profile: Profile }>('/auth/me'),
    devLogin: (email: string, fullName?: string) =>
      apiRequest<{ token: string; expiresIn: number; user: User; profile: Profile }>(
        '/auth/dev-login',
        { method: 'POST', body: { email, fullName } },
      ),
    register: (input: { email: string; password: string; fullName: string }) =>
      apiRequest<{ user: User; profile: Profile }>('/auth/register', {
        method: 'POST',
        body: input,
      }),
  },

  profile: {
    get: () => apiRequest<{ user: User; profile: Profile }>('/profile'),
    update: (input: {
      fullName?: string;
      phone?: string;
      dateOfBirth?: string | null;
      addressLine?: string;
      city?: string;
      emergencyContact?: string;
    }) => apiRequest<{ user: User; profile: Profile }>('/profile', { method: 'PATCH', body: input }),
    changePassword: (input: { currentPassword: string; newPassword: string }) =>
      apiRequest<{ changed: boolean }>('/profile/password', { method: 'POST', body: input }),
  },

  tests: {
    list: (params: { search?: string; category?: string; sampleType?: string } = {}) =>
      apiRequest<{ tests: LabTest[] }>(`/tests${qs(params)}`),
    categories: () =>
      apiRequest<{ categories: TestCategory[]; sample_types: string[] }>('/tests/categories'),
    get: (id: string) => apiRequest<{ test: LabTest }>(`/tests/${id}`),
    availability: (days = 21) =>
      apiRequest<{ days: AvailabilityDay[]; timezone: string }>(`/availability${qs({ days })}`),
  },

  bookings: {
    create: (input: BookingInput) =>
      apiRequest<{ booking: Booking }>('/bookings', { method: 'POST', body: input }),
    mine: (params: BookingListParams = {}) =>
      apiRequest<Paginated<Booking>>(`/bookings/my${qs(params)}`),
    get: (id: string) => apiRequest<{ booking: Booking }>(`/bookings/${id}`),
    cancel: (id: string, reason?: string) =>
      apiRequest<{ booking: Booking }>(`/bookings/${id}/cancel`, {
        method: 'POST',
        body: { reason },
      }),
  },

  payments: {
    config: () => apiRequest<PaymentConfig>('/payments/config'),
    mine: (params: { search?: string; status?: string; page?: number; pageSize?: number } = {}) =>
      apiRequest<Paginated<Payment>>(`/payments/my${qs(params)}`),
    get: (id: string) => apiRequest<{ payment: PaymentDetail }>(`/payments/${id}`),
    initiate: (bookingId: string) =>
      apiRequest<{ payment: PaymentDetail }>('/payments/initiate', {
        method: 'POST',
        body: { bookingId },
      }),
    submit: (
      id: string,
      input: { transactionReference: string; note?: string; receipt?: File | null },
      onProgress?: (percent: number) => void,
    ) => {
      const form = new FormData();
      form.append('transactionReference', input.transactionReference);
      if (input.note) form.append('note', input.note);
      if (input.receipt) form.append('receipt', input.receipt);
      if (input.receipt) {
        return apiUpload<{ payment: PaymentDetail }>(`/payments/${id}/submit`, form, onProgress);
      }
      return apiRequest<{ payment: PaymentDetail }>(`/payments/${id}/submit`, {
        method: 'POST',
        body: form,
      });
    },
    retry: (id: string) =>
      apiRequest<{ payment: PaymentDetail }>(`/payments/${id}/retry`, { method: 'POST' }),
    receipt: (id: string) =>
      apiRequest<{ url: string; expiresIn: number; file_name: string; file_type: string }>(
        `/payments/${id}/receipt`,
      ),
  },

  reports: {
    mine: (params: ReportListParams = {}) =>
      apiRequest<Paginated<ReportSummary>>(`/reports/my${qs(params)}`),
    get: (id: string) => apiRequest<{ report: ReportDetail }>(`/reports/${id}`),
    download: (id: string) =>
      apiRequest<{ url: string; expiresIn: number; file_name: string }>(`/reports/${id}/download`),
  },

  notifications: {
    list: (unreadOnly = false) =>
      apiRequest<{ notifications: Notification[]; unread: number }>(
        `/notifications${qs({ unreadOnly })}`,
      ),
    read: (id: string) =>
      apiRequest<{ notification: { id: string; is_read: boolean }; unread: number }>(
        `/notifications/${id}/read`,
        { method: 'PATCH' },
      ),
    readAll: () =>
      apiRequest<{ unread: number }>('/notifications/read-all', { method: 'POST' }),
  },

  analytics: {
    patient: () => apiRequest<PatientAnalytics>('/analytics/patient'),
  },

  admin: {
    analytics: () => apiRequest<AdminAnalytics>('/admin/analytics'),

    bookings: {
      list: (params: BookingListParams = {}) =>
        apiRequest<Paginated<Booking>>(`/admin/bookings${qs(params)}`),
      get: (id: string) => apiRequest<{ booking: Booking }>(`/admin/bookings/${id}`),
      approve: (id: string, input: { collector?: string; note?: string } = {}) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/approve`, {
          method: 'POST',
          body: input,
        }),
      reject: (id: string, reason: string) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/reject`, {
          method: 'POST',
          body: { reason },
        }),
      updateStatus: (
        id: string,
        input: { status: string; note?: string; cancellationReason?: string },
      ) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/status`, {
          method: 'PATCH',
          body: input,
        }),
      reschedule: (id: string, slotId: string, note?: string) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/schedule`, {
          method: 'PATCH',
          body: { slotId, note },
        }),
      assignCollector: (id: string, collector: string) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/collector`, {
          method: 'PATCH',
          body: { collector },
        }),
      notes: (id: string, adminNotes: string) =>
        apiRequest<{ booking: Booking }>(`/admin/bookings/${id}/notes`, {
          method: 'PATCH',
          body: { adminNotes },
        }),
      uploadReport: (id: string, file: File, onProgress?: (percent: number) => void) => {
        const form = new FormData();
        form.append('file', file);
        return apiUpload<{ report: ReportDetail }>(`/admin/bookings/${id}/reports`, form, onProgress);
      },
    },

    tests: {
      list: (params: { search?: string; category?: string; sampleType?: string } = {}) =>
        apiRequest<{ tests: LabTest[]; categories: TestCategory[] }>(`/admin/tests${qs(params)}`),
      categories: () =>
        apiRequest<{ categories: TestCategory[] }>('/admin/tests/categories'),
      create: (input: TestInput) =>
        apiRequest<{ test: LabTest }>('/admin/tests', { method: 'POST', body: input }),
      update: (id: string, input: Partial<TestInput>) =>
        apiRequest<{ test: LabTest }>(`/admin/tests/${id}`, { method: 'PATCH', body: input }),
      setStatus: (id: string, isActive: boolean) =>
        apiRequest<{ test: LabTest }>(`/admin/tests/${id}/status`, {
          method: 'PATCH',
          body: { isActive },
        }),
      remove: (id: string) =>
        apiRequest<{ deleted: boolean }>(`/admin/tests/${id}`, { method: 'DELETE' }),
      createCategory: (input: { name: string; description?: string; sortOrder?: number }) =>
        apiRequest<{ category: TestCategory }>('/admin/tests/categories', {
          method: 'POST',
          body: input,
        }),
      updateCategory: (
        id: string,
        input: { name?: string; description?: string; sortOrder?: number; isActive?: boolean },
      ) =>
        apiRequest<{ category: TestCategory }>(`/admin/tests/categories/${id}`, {
          method: 'PATCH',
          body: input,
        }),
    },

    slots: {
      list: (from?: string, to?: string) =>
        apiRequest<{ slots: Slot[] }>(`/admin/slots${qs({ from, to })}`),
      create: (input: {
        slotDate: string;
        startTime: string;
        endTime: string;
        label: string;
        capacity: number;
        isEnabled?: boolean;
      }) => apiRequest<{ slot: Slot }>('/admin/slots', { method: 'POST', body: input }),
      update: (id: string, input: { label?: string; capacity?: number; isEnabled?: boolean }) =>
        apiRequest<{ slot: Slot }>(`/admin/slots/${id}`, { method: 'PATCH', body: input }),
      remove: (id: string) =>
        apiRequest<{ deleted: boolean }>(`/admin/slots/${id}`, { method: 'DELETE' }),
      generate: (from: string, to: string) =>
        apiRequest<{ created: number; updated: number }>('/admin/slots/generate', {
          method: 'POST',
          body: { from, to },
        }),
      toggleDate: (date: string, enabled: boolean) =>
        apiRequest<{ updated: number }>(`/admin/slots/date/${date}`, {
          method: 'PATCH',
          body: { enabled },
        }),
    },

    reports: {
      list: (params: { status?: string; search?: string; page?: number; pageSize?: number } = {}) =>
        apiRequest<Paginated<ReportSummary>>(`/admin/reports${qs(params)}`),
      get: (id: string) => apiRequest<{ report: ReportDetail }>(`/admin/reports/${id}`),
      updateResults: (
        id: string,
        items: Array<{
          parameterName: string;
          testName?: string;
          valueNumeric?: number | null;
          valueText?: string;
          unit?: string;
          referenceMin?: number | null;
          referenceMax?: number | null;
          referenceText?: string;
          comment?: string;
        }>,
      ) =>
        apiRequest<{ report: ReportDetail }>(`/admin/reports/${id}/results`, {
          method: 'PATCH',
          body: { items },
        }),
      publish: (id: string) =>
        apiRequest<{ report: ReportDetail }>(`/admin/reports/${id}/publish`, {
          method: 'POST',
        }),
    },

    patients: {
      list: (
        params: {
          search?: string;
          city?: string;
          status?: 'active' | 'inactive';
          page?: number;
          pageSize?: number;
        } = {},
      ) =>
        apiRequest<Paginated<AdminPatient> & { cities: string[] }>(
          `/admin/patients${qs(params)}`,
        ),
      update: (
        id: string,
        input: {
          fullName?: string;
          phone?: string;
          dateOfBirth?: string | null;
          addressLine?: string;
          city?: string;
          emergencyContact?: string;
          isActive?: boolean;
        },
      ) =>
        apiRequest<{
          patient: AdminPatient & {
            bookings: Array<{
              id: string;
              reference: string;
              status: string;
              collection_date: string;
              window_label: string;
              created_at: string;
            }>;
            reports: Array<{
              id: string;
              version: number;
              file_name: string;
              published_at: string;
              reference: string;
            }>;
          };
        }>(`/admin/patients/${id}`, { method: 'PATCH', body: input }),
      get: (id: string) =>
        apiRequest<{
          patient: AdminPatient & {
            bookings: Array<{
              id: string;
              reference: string;
              status: string;
              collection_date: string;
              window_label: string;
              created_at: string;
            }>;
            reports: Array<{
              id: string;
              version: number;
              file_name: string;
              published_at: string;
              reference: string;
            }>;
          };
        }>(`/admin/patients/${id}`),
    },

    audit: (params: {
      search?: string;
      action?: string;
      entityType?: string;
      page?: number;
      pageSize?: number;
    } = {}) => apiRequest<Paginated<AuditLog>>(`/admin/audit${qs(params)}`),

    exports: {
      bookings: (params: BookingListParams = {}) =>
        apiDownload(`/admin/export/bookings${qs(params)}`, 'skylab-bookings.csv'),
      patients: (params: { search?: string; city?: string; status?: string } = {}) =>
        apiDownload(`/admin/export/patients${qs(params)}`, 'skylab-patients.csv'),
      reports: (params: { status?: string; search?: string } = {}) =>
        apiDownload(`/admin/export/reports${qs(params)}`, 'skylab-reports.csv'),
      audit: (params: { search?: string; action?: string; entityType?: string } = {}) =>
        apiDownload(`/admin/export/audit${qs(params)}`, 'skylab-activity.csv'),
    },

    payments: {
      list: (params: {
        search?: string;
        status?: string;
        mode?: 'manual' | 'gateway';
        page?: number;
        pageSize?: number;
      } = {}) =>
        apiRequest<Paginated<Payment> & { metrics: PaymentMetrics }>(
          `/admin/payments${qs(params)}`,
        ),
      metrics: () => apiRequest<PaymentMetrics>('/admin/payments/metrics'),
      get: (id: string) => apiRequest<{ payment: PaymentDetail }>(`/admin/payments/${id}`),
      verify: (id: string, note?: string) =>
        apiRequest<{ payment: PaymentDetail }>(`/admin/payments/${id}/verify`, {
          method: 'POST',
          body: note ? { note } : {},
        }),
      reject: (id: string, reason: string) =>
        apiRequest<{ payment: PaymentDetail }>(`/admin/payments/${id}/reject`, {
          method: 'POST',
          body: { reason },
        }),
      requestRefund: (id: string, reason: string) =>
        apiRequest<{ payment: PaymentDetail }>(`/admin/payments/${id}/refund`, {
          method: 'POST',
          body: { reason },
        }),
      completeRefund: (id: string, confirmationReference: string, note?: string) =>
        apiRequest<{ payment: PaymentDetail }>(`/admin/payments/${id}/refund-complete`, {
          method: 'POST',
          body: { confirmationReference, note },
        }),
      gatewayStatus: (id: string) =>
        apiRequest<{ status: string; payment?: PaymentDetail; received?: boolean }>(
          `/admin/payments/${id}/gateway-status`,
          { method: 'POST' },
        ),
      receipt: (id: string) =>
        apiRequest<{ url: string; expiresIn: number; file_name: string; file_type: string }>(
          `/admin/payments/${id}/receipt`,
        ),
    },

    settings: () =>
      apiRequest<{ settings: AppSettings; gateway_configured?: boolean }>('/admin/settings'),
    updateSettings: (input: Partial<AppSettings>) =>
      apiRequest<{ settings: AppSettings; gateway_configured?: boolean }>('/admin/settings', {
        method: 'PATCH',
        body: input,
      }),
  },
};

export type { TestInput, BookingInput, BookingListParams };
