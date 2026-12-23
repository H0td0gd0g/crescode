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
  updatedAt: string;
}

export interface Call {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface Design {
  files: FileItem[];
  functions: FunctionItem[];
  calls: Call[];
  /** The target runs after the source. Both are in the same file; several from one source are branches. */
  steps: Call[];
}

export interface Project {
  id: string;
  name: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  counts: Record<Status, number>;
}

export const EMPTY_DESIGN: Design = { files: [], functions: [], calls: [], steps: [] };
