export const STATUSES = ['todo', 'in_progress', 'done', 'on_hold'] as const;
export type Status = (typeof STATUSES)[number];

export interface FileItem {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Call {
  id: string;
  sourceId: string;
  targetId: string;
}

/** One call of a Win32 API. The same API may be called several times. */
export interface ApiCall {
  id: string;
  name: string;
  /** Relative to the frame of the function. */
  x: number;
  y: number;
}

/** The APIs a function calls, and which one follows which. Several from one source are branches. */
export interface Sequence {
  apis: ApiCall[];
  steps: Call[];
}
export const EMPTY_SEQUENCE: Sequence = { apis: [], steps: [] };

export interface FunctionItem {
  id: string;
  fileId: string;
  name: string;
  status: Status;
  /** Relative to the file frame. */
  x: number;
  y: number;
  role: string;
  returns: string;
  notes: string;
  params: { id: string; name: string; type: string; description: string }[];
  apis: { id: string; name: string; version: string }[];
  checklist: { id: string; text: string; done: boolean }[];
  sequence: Sequence;
  updatedAt: string;
}

export interface Design {
  files: FileItem[];
  functions: FunctionItem[];
  calls: Call[];
  /** The target runs after the source. Both are in the same file; several from one source are branches. */
  steps: Call[];
}

/** In a win32 project a function also holds the order in which it calls Win32 APIs. */
export const KINDS = ['functions', 'win32'] as const;
export type Kind = (typeof KINDS)[number];

export interface Project {
  id: string;
  name: string;
  kind: Kind;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  counts: Record<Status, number>;
}

export const EMPTY_DESIGN: Design = { files: [], functions: [], calls: [], steps: [] };
