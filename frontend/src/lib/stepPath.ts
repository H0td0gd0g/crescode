import { BRANCH_DROP, sizeOf } from './geometry';
import type { Call, Sequence } from './types';

export interface Point {
  x: number;
  y: number;
}
type Box = Point & { id: string; sequence?: Sequence };
type Rect = Point & { right: number; bottom: number };
/** An upright part of an arrow already drawn, and the functions it joins. */
type Taken = { x: number; top: number; bottom: number; step: Call };

/** How far below or above a function the arrow turns, and its distance from a box and an arrow it passes. */
const LEAD = 18;
const CLEAR = 14;
const APART = 8;
const CORNER = 4;
const TIP = 2;

/**
 * A flowchart line: out of the bottom of one box and into the top of another, in right angles.
 * It passes beside the boxes in between: on the right going down, on the left going back up in a loop.
 */
function route(step: Call, from: Rect, to: Rect, boxes: Rect[], branches: boolean, joins: boolean, taken: Taken[]): Point[] {
  const start = { x: (from.x + from.right) / 2, y: from.bottom };
  const end = { x: (to.x + to.right) / 2, y: to.y - TIP };
  const room = end.y - start.y;
  const lead = room > 0 ? Math.min(LEAD, room / 2) : LEAD;
  const down = branches && (room <= 0 || room > BRANCH_DROP + lead) ? BRANCH_DROP : Math.min(lead, ROOM_BELOW);
  const [leave, arrive] = [start.y + down, end.y - lead];
  const [top, bottom] = [Math.min(leave, arrive), Math.max(leave, arrive)];

  const crosses = (x1: number, x2: number, y: number) =>
    boxes.some((b) => y > b.y && y < b.bottom && Math.min(x1, x2) < b.right && Math.max(x1, x2) > b.x);
  const isClear = (x: number) =>
    boxes.every((b) => b.y >= bottom || b.bottom <= top || x <= b.x - CLEAR || x >= b.right + CLEAR) &&
    !crosses(start.x, x, leave) &&
    !crosses(x, end.x, arrive);
  // Arrows may share a line only when they start or end together.
  const isShared = (x: number) =>
    taken.some(
      (t) =>
        Math.abs(t.x - x) < APART && t.top < bottom && t.bottom > top &&
        t.step.sourceId !== step.sourceId && t.step.targetId !== step.targetId,
    );
  const forward = room > 0;
  const detour = (x: number) => Math.abs(x - start.x) + Math.abs(x - end.x) + ((x > start.x) === forward ? 0 : 1);
  const lanes = boxes
    .flatMap((b) => [0, APART].flatMap((more) => [b.x - CLEAR - more, b.right + CLEAR + more]))
    .sort((a, b) => detour(a) - detour(b));
  // Branches turn right after the split, joins right before they meet.
  const wanted = [...(joins && !branches ? [start.x, end.x] : [end.x, start.x]), ...lanes];
  const x = wanted.find((w) => isClear(w) && !isShared(w)) ?? wanted.find(isClear) ?? end.x;

  taken.push({ x, top, bottom, step });
  const points = [start, { x: start.x, y: leave }, { x, y: leave }, { x, y: arrive }, { x: end.x, y: arrive }, end];
  // Drops repeated points and those in the middle of a straight line.
  return points
    .filter((p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y)
    .filter((p, i, all) => {
      const [a, b] = [all[i - 1], all[i + 1]];
      return !a || !b || !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
    });
}
/** An arrow that leaves the last function of a file still turns inside the frame. */
const ROOM_BELOW = 16;

/** The arrows of one file, by the id of the step. Short ones are drawn first and stay closest to the boxes. */
export function routeSteps(boxes: Box[], steps: Call[]): Map<string, Point[]> {
  const at = new Map(
    boxes.map((b): [string, Rect] => {
      const { width, height } = sizeOf(b);
      return [b.id, { x: b.x, y: b.y, right: b.x + width, bottom: b.y + height }];
    }),
  );
  const rects = [...at.values()];
  const inside = steps.filter((s) => at.has(s.sourceId) && at.has(s.targetId));
  const span = (s: Call) => Math.abs(at.get(s.targetId)!.y - at.get(s.sourceId)!.y);
  const taken: Taken[] = [];
  return new Map(
    [...inside]
      .sort((a, b) => span(a) - span(b))
      .map((s) => {
        const branches = inside.some((o) => o !== s && o.sourceId === s.sourceId);
        const joins = inside.some((o) => o !== s && o.targetId === s.targetId);
        return [s.id, route(s, at.get(s.sourceId)!, at.get(s.targetId)!, rects, branches, joins, taken)];
      }),
  );
}

/** Rounds the corners, except the last one of arrows that meet there: those form a clean T. */
export function stepPath(points: Point[], joins: boolean): string {
  const toward = (p: Point, q: Point) => {
    const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    const r = Math.min(CORNER, length / 2) / length;
    return `${p.x + (q.x - p.x) * r},${p.y + (q.y - p.y) * r}`;
  };
  return points
    .map((p, i) => {
      if (i === 0) return `M${p.x},${p.y}`;
      if (i === points.length - 1 || (joins && i === points.length - 2)) return `L${p.x},${p.y}`;
      return `L${toward(p, points[i - 1])} Q${p.x},${p.y} ${toward(p, points[i + 1])}`;
    })
    .join(' ');
}
