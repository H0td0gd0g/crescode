import { ApiError } from '../lib/api';
import type { Design, FunctionItem } from '../lib/types';

/** Plugins are other people's code, so every answer is checked before the app uses it. */

export interface ExportResult {
  files: { path: string; content: string }[];
  message?: string;
}
export interface PanelRow {
  label?: string;
  value: string;
}

/** One line of a view. It opens to show its fields and rows. */
export interface ViewItem {
  id: string;
  title: string;
  note?: string;
  /** What the user types is stored under `key` and comes back in `values`. */
  fields: { key: string; label: string }[];
  rows: PanelRow[];
}
export interface ViewResult {
  items: ViewItem[];
  message?: string;
}

const failed = () => new ApiError('PLUGIN_FAILED');
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

function isSafePath(path: unknown): path is string {
  if (!isText(path, 500) || /[\\:*?"<>|\u0000-\u001f]/.test(path)) return false;
  return path.split('/').every((part) => part.trim() !== '' && !/^\.+$/.test(part));
}

export function checkExport(value: unknown): ExportResult {
  const { files, message } = (value ?? {}) as Record<string, unknown>;
  if (!Array.isArray(files) || files.length > 2000) throw failed();
  if (message !== undefined && !isText(message, 5000)) throw failed();
  const checked = files.map((file) => {
    const { path, content } = (file ?? {}) as Record<string, unknown>;
    if (!isSafePath(path) || !isText(content, 5_000_000)) throw failed();
    return { path, content };
  });
  if (new Set(checked.map((f) => f.path)).size !== checked.length) throw failed();
  if (checked.length === 0 && !message) throw failed();
  return { files: checked, message };
}

export function checkMarks(value: unknown, design: Design): Set<string> {
  if (!Array.isArray(value)) throw failed();
  const wanted = new Set(value);
  return new Set(design.functions.filter((f) => wanted.has(f.id)).map((f) => f.id));
}

export function checkRows(value: unknown): PanelRow[] {
  if (!Array.isArray(value) || value.length > 50) throw failed();
  return value.map((row) => {
    const { label, value: text } = (row ?? {}) as Record<string, unknown>;
    if (!isText(text, 5000) || (label !== undefined && !isText(label, 200))) throw failed();
    return { label, value: text };
  });
}

export function checkView(value: unknown): ViewResult {
  const { items, message } = (value ?? {}) as Record<string, unknown>;
  if (!Array.isArray(items) || items.length > 2000) throw failed();
  if (message !== undefined && !isText(message, 5000)) throw failed();
  const checked = items.map((item) => {
    const { id, title, note, fields = [], rows = [] } = (item ?? {}) as Record<string, unknown>;
    if (!isText(id, 200) || !isText(title, 200) || (note !== undefined && !isText(note, 2000))) throw failed();
    if (!Array.isArray(fields) || fields.length > 10) throw failed();
    return {
      id,
      title,
      note,
      fields: fields.map((field) => {
        const { key, label } = (field ?? {}) as Record<string, unknown>;
        if (!isText(key, 200) || key === '' || !isText(label, 200)) throw failed();
        return { key, label };
      }),
      rows: checkRows(rows),
    };
  });
  if (new Set(checked.map((i) => i.id)).size !== checked.length) throw failed();
  return { items: checked, message };
}

/** Dates the functions a command changed. Moving a box is not a change to the function. */
export function dateChanges(before: Design, after: Design): Design {
  const old = new Map(before.functions.map((f) => [f.id, f]));
  const now = new Date().toISOString();
  const content = ({ x: _x, y: _y, updatedAt: _date, ...rest }: FunctionItem) =>
    JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
  return {
    ...after,
    functions: after.functions.map((f) => {
      const previous = old.get(f.id);
      const same = previous && content(previous) === content(f);
      return { ...f, updatedAt: same ? previous.updatedAt : now };
    }),
  };
}
