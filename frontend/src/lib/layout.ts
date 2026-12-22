import dagre from '@dagrejs/dagre';
import { FILE_HEIGHT, FILE_WIDTH, FN_HEIGHT, FN_TOP, GAP, PAD } from './geometry';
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

export function arrange(design: Design): Design {
  const functions = new Map<string, FunctionItem>();
  const heights = new Map<string, number>();
  for (const file of design.files) {
    const ordered = callOrder(
      design.functions.filter((f) => f.fileId === file.id),
      design,
    );
    ordered.forEach((f, i) =>
      functions.set(f.id, { ...f, x: PAD, y: FN_TOP + i * (FN_HEIGHT + GAP) }),
    );
    const bottom = FN_TOP + ordered.length * (FN_HEIGHT + GAP) - GAP + PAD;
    heights.set(file.id, Math.max(FILE_HEIGHT, bottom));
  }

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
      if (!linked.has(id)) graph.setNode(id, { width: FILE_WIDTH, height: heights.get(id)! });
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
      const height = heights.get(id)!;
      const y = Math.round(node.y - height / 2);
      positions.set(id, { x: Math.round(node.x - FILE_WIDTH / 2), y });
      bottom = Math.max(bottom, y + height + 64);
    }
  }
  // Files without cross-file calls go in rows underneath.
  let x = 0;
  let rowHeight = 0;
  for (const file of design.files) {
    if (linked.has(file.id)) continue;
    if (x + FILE_WIDTH > ROW_WIDTH) {
      x = 0;
      bottom += rowHeight + 40;
      rowHeight = 0;
    }
    positions.set(file.id, { x, y: bottom });
    x += FILE_WIDTH + 40;
    rowHeight = Math.max(rowHeight, heights.get(file.id)!);
  }

  return {
    files: design.files.map((f) => ({
      ...f,
      ...positions.get(f.id)!,
      width: FILE_WIDTH,
      height: heights.get(f.id)!,
    })),
    functions: design.functions.map((f) => functions.get(f.id)!),
    calls: design.calls,
  };
}
