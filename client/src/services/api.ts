import axios from 'axios';
import type {
  ApiErrorResponse,
  ApiResponse,
  Application,
  Log,
  LogFilters,
  PaginatedResponse,
  DashboardStats,
  TimelinePoint,
  ApplicationStats,
  TimeRange,
} from '../../../shared/contracts';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 15_000,
});

export const sessionExpired = 'logtrack:session-expired';
api.interceptors.response.use(undefined, (error: unknown) => {
  if (
    axios.isAxiosError(error) &&
    error.response?.status === 401 &&
    !error.config?.url?.startsWith('/auth/')
  ) {
    window.dispatchEvent(new Event(sessionExpired));
  }
  return Promise.reject(error);
});

export function isUnauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

export function errorMessage(error: unknown) {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const body = error.response?.data;
    if (body?.errors?.length)
      return body.errors.map((issue) => issue.message).join(' · ');
    if (body?.message) return body.message;
    if (!error.response)
      return 'Could not reach LogTrack. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}

interface AppFields {
  name: string;
  description: string;
}

export const authApi = {
  login: (password: string) => api.post('/auth/login', { password }),
  logout: () => api.post('/auth/logout'),
  session: (signal: AbortSignal) => api.get('/auth/session', { signal }),
};

export const appsApi = {
  list: async (signal?: AbortSignal) =>
    (await api.get<ApiResponse<Application[]>>('/applications', { signal }))
      .data.data,
  create: async (fields: AppFields) =>
    (
      await api.post<ApiResponse<{ application: Application; apiKey: string }>>(
        '/applications',
        fields,
      )
    ).data.data,
  update: (id: string, fields: AppFields) =>
    api.patch(`/applications/${id}`, fields),
  setStatus: (id: string, isActive: boolean) =>
    api.patch(`/applications/${id}/status`, { isActive }),
  rotate: async (id: string) =>
    (
      await api.post<ApiResponse<{ apiKey: string }>>(
        `/applications/${id}/regenerate-key`,
      )
    ).data.data,
  remove: (id: string) => api.delete(`/applications/${id}`),
};

export const logsApi = {
  list: async (filters: LogFilters, signal: AbortSignal) =>
    (
      await api.get<PaginatedResponse<Log>>('/logs', {
        params: filters,
        signal,
      })
    ).data,
};

export const statsApi = {
  async dashboard(range: TimeRange, signal: AbortSignal) {
    const config = { params: { range }, signal };
    const [overview, timeline, applications] = await Promise.all([
      api.get<ApiResponse<DashboardStats>>('/stats/overview', config),
      api.get<ApiResponse<TimelinePoint[]>>('/stats/timeline', config),
      api.get<ApiResponse<ApplicationStats[]>>('/stats/applications', config),
    ]);
    return {
      overview: overview.data.data,
      timeline: timeline.data.data,
      applications: applications.data.data,
    };
  },
};

export const ingestionUrl = new URL(
  `${(api.defaults.baseURL ?? '/api').replace(/\/$/, '')}/logs`,
  window.location.href,
).href;
