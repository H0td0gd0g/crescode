import { byPosition } from './exportMarkdown';
import { STATUSES, type Design, type FileItem, type FunctionItem, type Status } from './types';

export type SortKey = 'status' | 'function' | 'file' | 'updated';
export interface Filters {
  query: string;
  statuses: Set<Status>;
  fileId: string;
}
export interface Row {
  fn: FunctionItem;
  file: FileItem;
}

export const NO_FILTERS: Filters = { query: '', statuses: new Set(), fileId: '' };

export function isFiltering({ query, statuses, fileId }: Filters) {
  return query.trim() !== '' || statuses.size > 0 || fileId !== '';
}

/** Full-width and half-width letters match each other. */
const fold = (text: string) => text.normalize('NFKC').toLowerCase();

export function listRows(
  design: Design,
  filters: Filters,
  sort: { key: SortKey; descending: boolean },
  language: string,
): Row[] {
  const files = new Map(design.files.map((f) => [f.id, f]));
  const words = fold(filters.query).split(/\s+/).filter(Boolean);
  const collator = new Intl.Collator(language, { numeric: true });
  const compare: Record<SortKey, (a: Row, b: Row) => number> = {
    status: (a, b) => STATUSES.indexOf(a.fn.status) - STATUSES.indexOf(b.fn.status),
    function: (a, b) => collator.compare(a.fn.name, b.fn.name),
    file: (a, b) => collator.compare(a.file.name, b.file.name),
    updated: (a, b) => Date.parse(a.fn.updatedAt) - Date.parse(b.fn.updatedAt),
  };
  return design.functions
    .map((fn) => ({ fn, file: files.get(fn.fileId)! }))
    .filter(({ fn, file }) => {
      if (filters.statuses.size && !filters.statuses.has(fn.status)) return false;
      if (filters.fileId && filters.fileId !== file.id) return false;
      const text = fold(`${fn.name} ${file.name}`);
      return words.every((word) => text.includes(word));
    })
    .sort(
      (a, b) =>
        compare[sort.key](a, b) * (sort.descending ? -1 : 1) ||
        compare.file(a, b) ||
        byPosition(a.fn, b.fn),
    );
}
