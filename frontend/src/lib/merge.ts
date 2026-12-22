import type { Design, FunctionItem, Status } from './types';

export interface StatusChange {
  id: string;
  from: Status;
  to: Status;
  updatedAt: string;
}

/** Text that is equal for equal designs, whatever order their keys are in. */
function canonical(design: Design): string {
  const plain = {
    ...design,
    functions: design.functions.map((f) => ({ ...f, status: null, updatedAt: null })),
  };
  return JSON.stringify(plain, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

/** The statuses that differ, or null if anything else differs too. */
export function statusChanges(base: Design, theirs: Design): StatusChange[] | null {
  if (canonical(base) !== canonical(theirs)) return null;
  const before = new Map(base.functions.map((f) => [f.id, f]));
  return theirs.functions
    .map((f) => ({ id: f.id, from: before.get(f.id)!.status, to: f.status, updatedAt: f.updatedAt }))
    .filter(({ from, to }) => from !== to);
}

/** A status that was changed here meanwhile stays as it is. */
export function applyStatuses(design: Design, changes: StatusChange[]): Design {
  const byId = new Map(changes.map((c) => [c.id, c]));
  const update = (f: FunctionItem) => {
    const change = byId.get(f.id);
    return change && f.status === change.from ? { ...f, status: change.to, updatedAt: change.updatedAt } : f;
  };
  return { ...design, functions: design.functions.map(update) };
}
