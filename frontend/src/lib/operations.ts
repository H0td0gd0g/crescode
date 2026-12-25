import { FILE_HEIGHT, FILE_WIDTH, FN_TOP, PAD, fileAt, freeFilePosition, freeSlot, sizeOf } from './geometry';
import { chosenSize, layOutFile, makeRoom } from './layout';
import { EMPTY_SEQUENCE, type Call, type Design, type FileItem, type FunctionItem } from './types';

/** Pure edits. Each returns the same object when nothing changed. */

interface Point {
  x: number;
  y: number;
}

function nextName(prefix: string, taken: string[]) {
  let n = 1;
  while (taken.includes(`${prefix}_${n}`)) n++;
  return `${prefix}_${n}`;
}

export function addFile(design: Design, id: string, wanted: Point): Design {
  const file: FileItem = {
    id,
    name: nextName('file', design.files.map((f) => f.name)),
    ...freeFilePosition(design, wanted),
    width: FILE_WIDTH,
    height: FILE_HEIGHT,
  };
  return { ...design, files: [...design.files, file] };
}

export function addFunction(design: Design, id: string, fileId: string, prefix = 'function'): Design {
  const siblings = design.functions.filter((f) => f.fileId === fileId);
  const fn: FunctionItem = {
    id,
    fileId,
    name: nextName(prefix, design.functions.map((f) => f.name)),
    status: 'todo',
    ...freeSlot(siblings, { x: PAD, y: FN_TOP }),
    role: '',
    returns: '',
    notes: '',
    params: [],
    apis: [],
    checklist: [],
    sequence: EMPTY_SEQUENCE,
    updatedAt: new Date().toISOString(),
  };
  return { ...design, functions: [...design.functions, fn] };
}

export function rename(design: Design, id: string, value: string): Design {
  const name = value.trim();
  const current = [...design.files, ...design.functions].find((i) => i.id === id);
  if (!name || !current || current.name === name) return design;
  return {
    ...design,
    files: design.files.map((f) => (f.id === id ? { ...f, name } : f)),
    functions: design.functions.map((f) =>
      f.id === id ? { ...f, name, updatedAt: new Date().toISOString() } : f,
    ),
  };
}

export function updateFunction(design: Design, id: string, patch: Partial<FunctionItem>): Design {
  const current = design.functions.find((f) => f.id === id);
  const keys = Object.keys(patch) as (keyof FunctionItem)[];
  if (!current || keys.every((k) => current[k] === patch[k])) return design;
  const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
  return { ...design, functions: design.functions.map((f) => (f.id === id ? next : f)) };
}

/** Steps stay inside one file, so they end when a function is deleted or moves to another file. */
export function validSteps(steps: Call[], functions: FunctionItem[]): Call[] {
  const home = new Map(functions.map((f) => [f.id, f.fileId]));
  const kept = steps.filter((s) => home.has(s.sourceId) && home.get(s.sourceId) === home.get(s.targetId));
  return kept.length === steps.length ? steps : kept;
}

export function remove(design: Design, ids: Set<string>): Design {
  const files = design.files.filter((f) => !ids.has(f.id));
  const functions = design.functions.filter((f) => !ids.has(f.id) && !ids.has(f.fileId));
  const kept = new Set(functions.map((f) => f.id));
  const calls = design.calls.filter(
    (c) => !ids.has(c.id) && kept.has(c.sourceId) && kept.has(c.targetId),
  );
  const steps = validSteps(design.steps, functions).filter((s) => !ids.has(s.id));
  const same =
    files.length === design.files.length &&
    functions.length === design.functions.length &&
    calls.length === design.calls.length &&
    steps.length === design.steps.length;
  return same ? design : { files, functions, calls, steps };
}

export function addCall(design: Design, id: string, sourceId: string, targetId: string): Design {
  if (design.calls.some((c) => c.sourceId === sourceId && c.targetId === targetId)) return design;
  return { ...design, calls: [...design.calls, { id, sourceId, targetId }] };
}

/** Says what runs next, and puts the file's functions in that order from top to bottom. */
export function addStep(design: Design, id: string, sourceId: string, targetId: string, before = design): Design {
  const step = { id, sourceId, targetId };
  const known = design.steps.some((s) => s.sourceId === sourceId && s.targetId === targetId);
  if (known || sourceId === targetId || !validSteps([step], design.functions).length) return design;
  const fileId = design.functions.find((f) => f.id === sourceId)!.fileId;
  const least = chosenSize(before, fileId);
  return makeRoom(before, layOutFile({ ...design, steps: [...design.steps, step] }, fileId, least), fileId);
}

/** Adds a function that runs after another one. From the second on, each is a branch. */
export function addNext(design: Design, id: string, stepId: string, sourceId: string, prefix?: string): Design {
  const source = design.functions.find((f) => f.id === sourceId);
  return source ? addStep(addFunction(design, id, source.fileId, prefix), stepId, sourceId, id, design) : design;
}

export function resizeFile(design: Design, id: string, width: number, height: number): Design {
  return {
    ...design,
    files: design.files.map((f) => (f.id === id ? { ...f, width, height } : f)),
  };
}

/** The file a dragged function would land in, given its position relative to its current file. */
export function dropFile(design: Design, fn: FunctionItem, position: Point) {
  const parent = design.files.find((f) => f.id === fn.fileId);
  return (
    parent &&
    fileAt(design, {
      x: parent.x + position.x + sizeOf(fn).width / 2,
      y: parent.y + position.y + sizeOf(fn).height / 2,
    })
  );
}

/** Applies a finished drag. A function dropped outside every file stays where it was. */
export function move(design: Design, positions: Map<string, Point>): Design {
  let functions = design.functions;
  for (const fn of design.functions) {
    const position = positions.get(fn.id);
    if (!position || positions.has(fn.fileId)) continue;
    const target = dropFile(design, fn, position);
    const parent = design.files.find((f) => f.id === fn.fileId);
    if (!target || !parent) continue;
    const slot = freeSlot(
      functions.filter((f) => f.fileId === target.id && f.id !== fn.id),
      { x: parent.x + position.x - target.x, y: parent.y + position.y - target.y },
      sizeOf(fn),
    );
    if (target.id === fn.fileId && slot.x === fn.x && slot.y === fn.y) continue;
    const moved = { ...fn, ...slot, fileId: target.id };
    if (target.id !== fn.fileId) moved.updatedAt = new Date().toISOString();
    functions = functions.map((f) => (f.id === fn.id ? moved : f));
  }
  let filesChanged = false;
  const files = design.files.map((f) => {
    const p = positions.get(f.id);
    if (!p || (p.x === f.x && p.y === f.y)) return f;
    filesChanged = true;
    return { ...f, x: p.x, y: p.y };
  });
  if (!filesChanged && functions === design.functions) return design;
  return { ...design, files: filesChanged ? files : design.files, functions, steps: validSteps(design.steps, functions) };
}
