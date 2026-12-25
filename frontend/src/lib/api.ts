import type { Plugin, PluginFile } from '../plugins/types';
import type { Design, Kind, Project, ProjectSummary } from './types';

export type AuthState = 'setup' | 'signedOut' | 'signedIn' | 'off';

const CODES = [
  'NOT_SIGNED_IN',
  'WRONG_PASSWORD',
  'TOO_MANY_ATTEMPTS',
  'PASSWORD_ALREADY_SET',
  'PASSWORD_NOT_SET',
  'PROJECT_NOT_FOUND',
  'REVISION_CONFLICT',
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'REQUEST_FAILED',
  'INTERNAL_ERROR',
  'NETWORK_ERROR',
  'IMPORT_INVALID',
  'IMPORT_VERSION',
  'PLUGIN_INVALID',
  'PLUGIN_API_VERSION',
  'PLUGIN_NOT_FOUND',
  'PLUGIN_FAILED',
  'PLUGIN_TIMEOUT',
  'DESIGN_CHANGED',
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

/** Called when the server no longer knows this browser. */
let onSignedOut = () => {};
export const whenSignedOut = (callback: () => void) => {
  onSignedOut = callback;
};

async function request<T>(path: string, method = 'GET', body?: unknown, keepalive = false) {
  const isFile = body instanceof Blob;
  const type = isFile ? 'application/zip' : 'application/json';
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      keepalive,
      headers: body === undefined ? undefined : { 'Content-Type': type },
      body: body === undefined || isFile ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }
  if (!response.ok) {
    const code = await response.json().then(
      (json) => json?.error?.code,
      () => undefined,
    );
    if (code === 'NOT_SIGNED_IN') onSignedOut();
    throw new ApiError(CODES.includes(code) ? code : 'REQUEST_FAILED');
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const auth = (action: string, body = {}) => request<{ state: AuthState }>(`/auth/${action}`, 'POST', body);

export const api = {
  auth: {
    state: () => request<{ state: AuthState }>('/auth'),
    enable: (password: string) => auth('enable', { password }),
    skip: () => auth('skip'),
    login: (password: string) => auth('login', { password }),
    logout: () => auth('logout'),
    change: (current: string, password: string) => auth('change', { current, password }),
    disable: (current: string) => auth('disable', { current }),
  },
  list: () => request<ProjectSummary[]>('/projects'),
  get: (id: string) => request<{ project: Project; design: Design }>(`/projects/${id}`),
  create: (name: string, kind: Kind) => request<Project>('/projects', 'POST', { name, kind }),
  change: (id: string, name: string, kind: Kind) => request<Project>(`/projects/${id}`, 'PATCH', { name, kind }),
  remove: (id: string) => request<void>(`/projects/${id}`, 'DELETE'),
  import: (name: string, kind: unknown, design: unknown) =>
    request<{ project: Project; design: Design }>('/projects/import', 'POST', { name, kind, design }),
  save: (id: string, revision: number, design: Design, keepalive: boolean) =>
    request<Project>(`/projects/${id}/design`, 'PUT', { revision, design }, keepalive),
  /** The project without its design, to notice a new revision. */
  info: (id: string) => request<Project>(`/projects/${id}/info`),
  /** Returns the design if it is valid. Stores nothing. */
  checkDesign: (design: unknown) => request<Design>('/projects/check-design', 'POST', design),
  plugins: {
    list: () => request<Plugin[]>('/plugins'),
    inspect: (file: Blob) => request<PluginFile>('/plugins/inspect', 'POST', file),
    install: (file: Blob) => request<Plugin>('/plugins', 'POST', file),
    setEnabled: (id: string, enabled: boolean) => request<Plugin>(`/plugins/${id}`, 'PATCH', { enabled }),
    remove: (id: string) => request<void>(`/plugins/${id}`, 'DELETE'),
    values: (id: string, projectId: string) => request<Record<string, string>>(`/plugins/${id}/values/${projectId}`),
    setValue: (id: string, projectId: string, key: string, value: string) =>
      request<void>(`/plugins/${id}/values/${projectId}`, 'PUT', { key, value }, true),
  },
};
