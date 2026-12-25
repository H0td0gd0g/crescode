import type { Call } from './types';

/** Between a function and the next, more when the flow branches in between, and above a function where it joins. */
const ROW = 32;
const BRANCH_ROW = 60;
const JOIN_ROW = 40;
const BRANCH_JOIN_ROW = 68;
const COLUMN = 32;
const START = '';

interface Block {
  width: number;
  height: number;
  place: (left: number, top: number) => void;
}

/**
 * Places functions like a structured flowchart: what follows goes straight below, branches start
 * side by side at the same height, and where they join again is centered below all of them.
 * `sizeOf` gives the box of each. `ids` and `steps` are in the order in which starts and branches read from left to right.
 */
export function placeFlow(ids: string[], steps: Call[], sizeOf: (id: string) => { width: number; height: number }): { at: Map<string, { x: number; y: number }>; loops: Call[] } {
  const next = new Map(ids.map((id) => [id, steps.filter((s) => s.sourceId === id)]));

  // Arrows that go back to a function on the way here are loops. Without them there is a top and a bottom.
  const loops = new Set<Call>();
  const state = new Map<string, 'open' | 'done'>();
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const s of [...next.get(id)!].reverse()) {
      if (state.get(s.targetId) === 'open') loops.add(s);
      else if (!state.has(s.targetId)) visit(s.targetId);
    }
    state.set(id, 'done');
    order.unshift(id);
  };
  const entered = new Set(steps.map((s) => s.targetId));
  for (const id of [...ids.filter((i) => !entered.has(i)), ...ids]) if (!state.has(id)) visit(id);

  // The last function that every way to a function passes through: a join belongs to where its branches split.
  const before = new Map(ids.map((id) => [id, steps.filter((s) => s.targetId === id && !loops.has(s)).map((s) => s.sourceId)]));
  const owner = new Map<string, string>();
  const depth = new Map([[START, 0]]);
  for (const id of order) {
    const common = (a: string, b: string): string =>
      a === b ? a : depth.get(a)! >= depth.get(b)! ? common(owner.get(a)!, b) : common(a, owner.get(b)!);
    const from = before.get(id)!;
    const found = from.length ? from.reduce(common) : START;
    owner.set(id, found);
    depth.set(id, depth.get(found)! + 1);
  }

  const at = new Map<string, { x: number; y: number }>();
  const block = (id: string): Block => {
    const own = order.filter((o) => owner.get(o) === id);
    const reading = id === START ? ids : next.get(id)!.map((s) => s.targetId);
    const heads = reading.filter((o) => own.includes(o) && before.get(o)!.length < 2).map(block);
    const joined = own.filter((o) => before.get(o)!.length > 1);
    const joins = joined.map(block);

    const box = id === START ? { width: 0, height: 0 } : sizeOf(id);
    const top = box.height;
    const headsWidth = heads.reduce((sum, b) => sum + b.width, 0) + COLUMN * Math.max(0, heads.length - 1);
    const width = Math.max(box.width, headsWidth, ...joins.map((b) => b.width));
    const headsTop = id === START || !heads.length ? top : top + (next.get(id)!.length > 1 ? BRANCH_ROW : ROW);
    let height = headsTop + Math.max(0, ...heads.map((b) => b.height));
    const joinTops = joins.map((b, i) => {
      const splits = before.get(joined[i])!.some((o) => next.get(o)!.length > 1);
      const start = height + (splits ? BRANCH_JOIN_ROW : JOIN_ROW);
      height = start + b.height;
      return start;
    });
    return {
      width,
      height,
      place: (left, y) => {
        if (id !== START) at.set(id, { x: left + (width - box.width) / 2, y });
        let x = left + (width - headsWidth) / 2;
        for (const b of heads) {
          b.place(x, y + headsTop);
          x += b.width + COLUMN;
        }
        joins.forEach((b, i) => b.place(left + (width - b.width) / 2, y + joinTops[i]));
      },
    };
  };
  block(START).place(0, 0);
  return { at, loops: [...loops] };
}
