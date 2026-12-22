import type { Design, Project, ProjectSummary } from './types';

const CODES = [
  'PROJECT_NOT_FOUND',
  'REVISION_CONFLICT',
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'REQUEST_FAILED',
  'INTERNAL_ERROR',
  'NETWORK_ERROR',
  'IMPORT_INVALID',
  'IMPORT_VERSION',
] as const;
export type ErrorCode = (typeof CODES)[number];

export class ApiError extends Error {
  constructor(public code: ErrorCode) {
    super(code);
  }
}

export function errorCode(error: unknown): ErrorCode {
  return error instanceof ApiError ? error.code : 'REQUEST_FAILED';
}

async function request<T>(path: string, method = 'GET', body?: unknown, keepalive = false) {
  let response: Response;
  try {
    response = await fetch(`/api/projects${path}`, {
      method,
      keepalive,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }
  if (!response.ok) {
    const code = await response.json().then(
      (json) => json?.error?.code,
      () => undefined,
    );
    throw new ApiError(CODES.includes(code) ? code : 'REQUEST_FAILED');
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const api = {
  list: () => request<ProjectSummary[]>(''),
  get: (id: string) => request<{ project: Project; design: Design }>(`/${id}`),
  create: (name: string) => request<Project>('', 'POST', { name }),
  rename: (id: string, name: string) => request<Project>(`/${id}`, 'PATCH', { name }),
  remove: (id: string) => request<void>(`/${id}`, 'DELETE'),
  import: (name: string, design: unknown) =>
    request<{ project: Project; design: Design }>('/import', 'POST', { name, design }),
  save: (id: string, revision: number, design: Design, keepalive: boolean) =>
    request<Project>(`/${id}/design`, 'PUT', { revision, design }, keepalive),
};
