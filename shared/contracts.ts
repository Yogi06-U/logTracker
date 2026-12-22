export const logLevels = ['DEBUG', 'INFO', 'WARN', 'ERROR'] as const;
export type LogLevel = (typeof logLevels)[number];

export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };

export interface Application {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  logCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Log {
  id: string;
  applicationId: string;
  applicationName: string;
  level: LogLevel;
  message: string;
  metadata?: Record<string, Json>;
  timestamp: string;
}

export interface LogFilters {
  applicationId?: string;
  level?: LogLevel;
  search?: string;
  startDate?: string;
  endDate?: string;
  sort?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: Pagination;
}

export interface ApiResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: { field: string; message: string }[];
}

export type TimeRange = '24h' | '7d' | '30d';

export interface DashboardStats {
  totalLogs: number;
  totalApplications: number;
  activeApplications: number;
  severity: Record<LogLevel, number>;
  errorRate: number;
  recentErrors: Log[];
}

export interface TimelinePoint {
  timestamp: string;
  count: number;
}

export interface ApplicationStats {
  applicationId: string;
  name: string;
  count: number;
}
