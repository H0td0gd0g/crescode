export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Options {
  self: boolean;
  /** Separates A→B from B→A. */
  shift: number;
  /** Frames the arrow should go around rather than across. */
  obstacles: Rect[];
  /** Keeps arrows that go around the same frame apart. */
  lane: number;
}

/** Arrows stop short of the box so the port does not cover the arrowhead. */
const TIP = 5;
const CLEARANCE = 14;

export function callPath(from: Rect, to: Rect, { self, shift, obstacles, lane }: Options): string {
  const fromY = from.y + from.height / 2 + shift;
  const toY = to.y + to.height / 2 + shift;
  const fromRight = from.x + from.width;
  const toRight = to.x + to.width;

  if (self) {
    const top = from.y + 6;
    const bottom = from.y + from.height - 6;
    return `M${fromRight},${top} C${fromRight + 40},${top - 14} ${fromRight + 40},${bottom + 14} ${fromRight + 2},${bottom}`;
  }

  const across = (x1: number, x2: number) => {
    const direction = x2 > x1 ? 1 : -1;
    const bend = (a: number, b: number) =>
      Math.max(24, Math.min(120, Math.abs(b - a) / 2)) * direction;
    const segment = (x: number, y: number, toX: number, toY2: number) => {
      const d = bend(x, toX);
      return `C${x + d},${y} ${toX - d},${toY2} ${toX},${toY2}`;
    };
    const yAt = (x: number) => {
      const t = (x - x1) / (x2 - x1);
      return fromY + (toY - fromY) * t * t * (3 - 2 * t);
    };
    const hit = obstacles.filter((o) => {
      const right = o.x + o.width;
      if (Math.min(x1, x2) > o.x || Math.max(x1, x2) < right) return false;
      const ys = [yAt(o.x), yAt(right)];
      return Math.max(...ys) > o.y - 4 && Math.min(...ys) < o.y + o.height + 4;
    });
    if (hit.length === 0) return `M${x1},${fromY} ${segment(x1, fromY, x2, toY)}`;

    const above = Math.min(...hit.map((o) => o.y)) - CLEARANCE - lane * 6;
    const below = Math.max(...hit.map((o) => o.y + o.height)) + CLEARANCE + lane * 6;
    const detour = (y: number) => Math.abs(fromY - y) + Math.abs(toY - y);
    const y = detour(above) <= detour(below) ? above : below;
    const left = Math.min(...hit.map((o) => o.x));
    const right = Math.max(...hit.map((o) => o.x + o.width));
    const [enter, leave] = direction === 1 ? [left, right] : [right, left];
    return `M${x1},${fromY} ${segment(x1, fromY, enter, y)} L${leave},${y} ${segment(leave, y, x2, toY)}`;
  };
  if (to.x >= fromRight + 16) return across(fromRight, to.x - TIP);
  if (toRight + 16 <= from.x) return across(from.x, toRight + TIP);

  // Stacked boxes: leave and return on the right-hand side.
  const bulge = Math.max(fromRight, toRight) + Math.min(72, 24 + Math.abs(toY - fromY) * 0.2) + shift;
  return `M${fromRight},${fromY} C${bulge},${fromY} ${bulge},${toY} ${toRight + TIP},${toY}`;
}
