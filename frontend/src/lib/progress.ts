import { STATUSES, type FunctionItem, type Status } from './types';

export interface Progress {
  done: number;
  total: number;
  /** null when there is nothing to complete yet. */
  percent: number | null;
}

/** On-hold functions count as unfinished. Shows 100% only when everything is done. */
export function progress(functions: FunctionItem[]): Progress {
  const total = functions.length;
  const done = functions.filter((f) => f.status === 'done').length;
  if (total === 0) return { done, total, percent: null };
  const percent = Math.round((done / total) * 100);
  return { done, total, percent: done < total ? Math.min(99, percent) : 100 };
}

export function percentText({ percent }: Progress) {
  return percent === null ? '–' : `${percent}%`;
}

export function countByStatus(functions: FunctionItem[]): Record<Status, number> {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const f of functions) counts[f.status]++;
  return counts;
}
