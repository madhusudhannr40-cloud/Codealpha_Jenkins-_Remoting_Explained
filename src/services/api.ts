import type {
  Agent,
  AgentPayload,
  Build,
  BuildLogEntry,
  DashboardSummary,
  Job,
  JobPayload,
  SystemSettings,
} from '../types';

export class ApiError extends Error {
  status: number;
  details?: string;

  constructor(status: number, message: string, details?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errBody = parsed as { error?: string; details?: string } | null;
    throw new ApiError(
      response.status,
      errBody?.error || `Request failed with status ${response.status}.`,
      errBody?.details
    );
  }

  return parsed as T;
}

export const systemApi = {
  getDashboard: () => fetchJson<DashboardSummary>('/api/dashboard'),
  getSettings: () => fetchJson<SystemSettings>('/api/settings'),
  updateSettings: (payload: Partial<SystemSettings>) =>
    fetchJson<SystemSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export const agentApi = {
  list: () => fetchJson<Agent[]>('/api/agents'),
  get: (id: number) => fetchJson<Agent>(`/api/agents/${id}`),
  create: (payload: AgentPayload) =>
    fetchJson<Agent>('/api/agents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<AgentPayload>) =>
    fetchJson<Agent>(`/api/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) =>
    fetchJson<{ deleted: boolean; id: number }>(`/api/agents/${id}`, {
      method: 'DELETE',
    }),
  ping: (id: number) =>
    fetchJson<Agent>(`/api/agents/${id}/ping`, {
      method: 'POST',
    }),
};

export const jobApi = {
  list: () => fetchJson<Job[]>('/api/jobs'),
  get: (id: number) => fetchJson<Job>(`/api/jobs/${id}`),
  create: (payload: JobPayload) =>
    fetchJson<Job>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<JobPayload>) =>
    fetchJson<Job>(`/api/jobs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) =>
    fetchJson<{ deleted: boolean; id: number }>(`/api/jobs/${id}`, {
      method: 'DELETE',
    }),
};

export const buildApi = {
  list: (status?: string) => {
    const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return fetchJson<Build[]>(`/api/builds${query}`);
  },
  get: (id: number) => fetchJson<Build>(`/api/builds/${id}`),
  run: (jobId: number) =>
    fetchJson<Build>(`/api/builds/run/${jobId}`, {
      method: 'POST',
    }),
  getLogs: (buildId: number) =>
    fetchJson<{ build: Build; logs: BuildLogEntry[] }>(`/api/builds/${buildId}/logs`),
};
