import { byPosition, FILE_HEIGHT, FILE_WIDTH, sizeOf } from './geometry';
import { chosenSize, layOutFile, makeRoom } from './layout';
import * as ops from './operations';
import { EMPTY_SEQUENCE, type ApiCall, type Call, type Design, type FunctionItem } from './types';

/** What a new API is called until it is named. */
const PREFIX = 'API';

const blank = { status: 'todo', role: '', returns: '', notes: '', params: [], apis: [], checklist: [], updatedAt: '' } as const;

/**
 * The APIs inside a function, seen as the functions of one file. They are drawn, placed and
 * joined by the same rules, so every edit of a design works on them too.
 */
export function asDesign(fn: FunctionItem): Design {
  return {
    files: [{ id: fn.id, name: fn.name, x: 0, y: 0, width: FILE_WIDTH, height: FILE_HEIGHT }],
    functions: fn.sequence.apis.map((api) => ({ ...blank, params: [], apis: [], checklist: [], sequence: EMPTY_SEQUENCE, ...api, fileId: fn.id })),
    calls: [],
    steps: fn.sequence.steps,
  };
}

export function editSequence(design: Design, functionId: string, edit: (inside: Design) => Design): Design {
  const fn = design.functions.find((f) => f.id === functionId);
  if (!fn) return design;
  const before = asDesign(fn);
  const after = edit(before);
  if (after === before) return design;
  const apis = after.functions.map(({ id, name, x, y }): ApiCall => ({ id, name, x, y }));
  return refit(design, ops.updateFunction(design, functionId, { sequence: { apis, steps: after.steps } }), fn);
}

/** The box of a function grows and shrinks with its APIs. What is around it makes room. */
function refit(before: Design, after: Design, old: FunctionItem): Design {
  const [was, now] = [sizeOf(old), sizeOf(after.functions.find((f) => f.id === old.id)!)];
  const [wider, taller] = [now.width - was.width, now.height - was.height];
  if (!wider && !taller) return after;
  const inFile = new Set(after.functions.filter((f) => f.fileId === old.fileId).map((f) => f.id));
  if (after.steps.some((s) => inFile.has(s.sourceId))) {
    return makeRoom(before, layOutFile(after, old.fileId, chosenSize(before, old.fileId)), old.fileId);
  }
  const functions = after.functions.map((f) => {
    if (!inFile.has(f.id) || f.id === old.id) return f;
    if (taller > 0 && f.y >= old.y + was.height) return { ...f, y: f.y + taller };
    if (wider > 0 && f.x >= old.x + was.width) return { ...f, x: f.x + wider };
    return f;
  });
  return makeRoom(before, { ...after, functions }, old.fileId);
}

/** The function that holds one of these APIs or the arrows between them. */
export function ownerOf(design: Design, ids: ReadonlySet<string>): string | undefined {
  return design.functions.find(({ sequence }) => [...sequence.apis, ...sequence.steps].some((i) => ids.has(i.id)))?.id;
}

/** Adds an API that is called after another one, or after the last one if there is only one way to the end. */
export function addApi(design: Design, id: string, stepId: string, functionId: string, after?: string): Design {
  return editSequence(design, functionId, (inside) => {
    const ends = inside.functions.filter((f) => !inside.steps.some((s) => s.sourceId === f.id));
    const source = after ?? (ends.length === 1 ? ends[0].id : undefined);
    return source
      ? ops.addNext(inside, id, stepId, source, PREFIX)
      : ops.addFunction(inside, id, functionId, PREFIX);
  });
}

/** The APIs from top to bottom with the numbers of those that follow. `linear` when each leads just to the one below. */
export function inOrder({ apis, steps }: { apis: ApiCall[]; steps: Call[] }) {
  const sorted = [...apis].sort(byPosition);
  const at = new Map(sorted.map((a, i) => [a.id, i + 1]));
  const rows = sorted.map((api) => ({
    api,
    next: steps.filter((s) => s.sourceId === api.id).map((s) => at.get(s.targetId)!).sort((a, b) => a - b),
  }));
  const linear = rows.every(({ next }, i) => (i === rows.length - 1 ? !next.length : next.length === 1 && next[0] === i + 2));
  return { rows, linear };
}
