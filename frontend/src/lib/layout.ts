import dagre from '@dagrejs/dagre';
import { placeFlow } from './flow';
import { FILE_HEIGHT, FILE_WIDTH, FN_TOP, GAP, PAD, fileRect, sizeOf } from './geometry';
import type { Design, FunctionItem } from './types';

const ROW_WIDTH = 1200;

/** Callers first, then the functions they call; otherwise keeps the current top-to-bottom order. */
function callOrder(functions: FunctionItem[], design: Design): FunctionItem[] {
  const byPosition = [...functions].sort((a, b) => a.y - b.y || a.x - b.x);
  const inside = new Map(byPosition.map((f) => [f.id, f]));
  const calls = design.calls.filter(
    (c) => c.sourceId !== c.targetId && inside.has(c.sourceId) && inside.has(c.targetId),
  );
  const called = new Set(calls.map((c) => c.targetId));
  const placed = new Set<FunctionItem>();
  const visit = (fn: FunctionItem) => {
    if (placed.has(fn)) return;
    placed.add(fn);
    const targets = new Set(calls.filter((c) => c.sourceId === fn.id).map((c) => c.targetId));
    byPosition.filter((f) => targets.has(f.id)).forEach(visit);
  };
  byPosition.filter((f) => !called.has(f.id)).forEach(visit);
  byPosition.forEach(visit); // members of a call cycle have no entry point
  return [...placed];
}

/** Room beside a flow for arrows that skip a function or go back. */
const FLOW_SIDE = 28;
const FLOW_GAP = 32;
const LOOP_ROOM = 20;
const BRANCH_ROOM = 52;

/** Places a file's functions: the flow from top to bottom, the rest underneath. The frame fits them, but not below `least`. */
export function layOutFile(design: Design, fileId: string, least = { width: FILE_WIDTH, height: FILE_HEIGHT }): Design {
  const members = callOrder(design.functions.filter((f) => f.fileId === fileId), design);
  const inside = new Set(members.map((f) => f.id));
  const steps = design.steps.filter((s) => inside.has(s.sourceId) && inside.has(s.targetId));
  const inFlow = new Set(steps.flatMap((s) => [s.sourceId, s.targetId]));
  const at = new Map<string, { x: number; y: number }>();
  const sizes = new Map(members.map((f) => [f.id, sizeOf(f)]));
  const bottom = (id: string) => at.get(id)!.y + sizes.get(id)!.height;
  const side = steps.length ? FLOW_SIDE : PAD;
  let y = FN_TOP;
  let below = PAD;
  if (steps.length) {
    const flow = placeFlow(members.filter((f) => inFlow.has(f.id)).map((f) => f.id), steps, (id) => sizes.get(id)!);
    // A loop back to the first function needs room for its arrow below the name of the file.
    if (flow.loops.some((l) => flow.at.get(l.targetId)!.y === 0)) y += LOOP_ROOM;
    for (const [id, p] of flow.at) at.set(id, { x: side + p.x, y: y + p.y });
    const lowest = Math.max(...[...at.keys()].map(bottom));
    // Arrows that go back up from the last function turn below it, under the branch mark if there are several.
    const back = flow.loops.filter((l) => bottom(l.sourceId) === lowest).map((l) => l.sourceId);
    if (back.length) below = back.some((id) => steps.filter((s) => s.sourceId === id).length > 1) ? BRANCH_ROOM : LOOP_ROOM;
    y = lowest + Math.max(FLOW_GAP, below);
  }
  for (const f of members) {
    if (inFlow.has(f.id)) continue;
    at.set(f.id, { x: side, y });
    y += sizes.get(f.id)!.height + GAP;
  }
  const width = Math.max(least.width, ...[...at].map(([id, p]) => p.x + sizes.get(id)!.width + side));
  const height = Math.max(least.height, ...[...at.keys()].map((id) => bottom(id) + below));
  return {
    ...design,
    files: design.files.map((f) => (f.id === fileId ? { ...f, width, height } : f)),
    functions: design.functions.map((f) => (at.has(f.id) ? { ...f, ...at.get(f.id)! } : f)),
  };
}

/** The size of a frame that the user made larger than its functions need. */
export function chosenSize(design: Design, fileId: string) {
  const [now, fitting] = [design, layOutFile(design, fileId)].map((d) => d.files.find((f) => f.id === fileId)!);
  return {
    width: now.width > fitting.width ? now.width : FILE_WIDTH,
    height: now.height > fitting.height ? now.height : FILE_HEIGHT,
  };
}

/** Moves the files on the right and below aside when a file has grown over one of them. */
export function makeRoom(before: Design, after: Design, fileId: string): Design {
  const old = fileRect(before.files.find((f) => f.id === fileId)!, before);
  const now = fileRect(after.files.find((f) => f.id === fileId)!, after);
  const others = after.files.filter((f) => f.id !== fileId).map((f) => ({ id: f.id, ...fileRect(f, after) }));
  const [wider, taller] = [now.width - old.width, now.height - old.height];
  const isRight = (r: { x: number }) => r.x >= old.x + old.width;
  const isBelow = (r: { x: number; y: number }) => !isRight(r) && r.y >= old.y + old.height;
  const covered = others.filter(
    (r) => r.x < now.x + now.width + PAD && now.x < r.x + r.width + PAD && r.y < now.y + now.height + PAD && now.y < r.y + r.height + PAD,
  );
  const right = wider > 0 && covered.some(isRight);
  const down = taller > 0 && covered.some(isBelow);
  if (!right && !down) return after;
  const moved = new Map(
    others.map((r) => [r.id, { x: r.x + (right && isRight(r) ? wider : 0), y: r.y + (down && isBelow(r) ? taller : 0) }]),
  );
  return { ...after, files: after.files.map((f) => ({ ...f, ...moved.get(f.id) })) };
}

export function arrange(before: Design): Design {
  const design = before.files.reduce((d, f) => layOutFile(d, f.id), before);
  const sizes = new Map(design.files.map((f) => [f.id, f]));

  const fileOf = new Map(design.functions.map((f) => [f.id, f.fileId]));
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({ rankdir: 'LR', nodesep: 40, ranksep: 104 });
  graph.setDefaultEdgeLabel(() => ({}));
  const linked = new Set<string>();
  for (const call of design.calls) {
    const from = fileOf.get(call.sourceId)!;
    const to = fileOf.get(call.targetId)!;
    if (from === to) continue;
    for (const id of [from, to]) {
      if (!linked.has(id)) graph.setNode(id, { width: sizes.get(id)!.width, height: sizes.get(id)!.height });
      linked.add(id);
    }
    graph.setEdge(from, to);
  }

  const positions = new Map<string, { x: number; y: number }>();
  let bottom = 0;
  if (linked.size) {
    dagre.layout(graph);
    for (const id of linked) {
      const node = graph.node(id) as { x: number; y: number };
      const { width, height } = sizes.get(id)!;
      const y = Math.round(node.y - height / 2);
      positions.set(id, { x: Math.round(node.x - width / 2), y });
      bottom = Math.max(bottom, y + height + 64);
    }
  }
  // Files without cross-file calls go in rows underneath.
  let x = 0;
  let rowHeight = 0;
  for (const file of design.files) {
    if (linked.has(file.id)) continue;
    if (x > 0 && x + file.width > ROW_WIDTH) {
      x = 0;
      bottom += rowHeight + 40;
      rowHeight = 0;
    }
    positions.set(file.id, { x, y: bottom });
    x += file.width + 40;
    rowHeight = Math.max(rowHeight, file.height);
  }

  return { ...design, files: design.files.map((f) => ({ ...f, ...positions.get(f.id)! })) };
}
