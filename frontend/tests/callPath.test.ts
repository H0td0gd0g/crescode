import { expect, test } from 'vitest';
import { callPath } from '../src/lib/callPath';

const box = (x: number, y: number) => ({ x, y, width: 208, height: 36 });
const base = { self: false, shift: 0, lane: 0, obstacles: [] };
const ys = (d: string) => [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));

test('an arrow goes around a frame in its way, in both directions', () => {
  const wall = { x: 330, y: 0, width: 232, height: 200 };
  for (const [from, to] of [[box(0, 60), box(800, 80)], [box(800, 80), box(0, 60)]]) {
    expect(callPath(from, to, base)).not.toContain('L');
    const around = callPath(from, to, { ...base, obstacles: [wall] });
    expect(around).toContain('L');
    expect(Math.min(...ys(around))).toBeLessThan(0);
  }
});

test('a frame that is not in the way is ignored', () => {
  const far = { x: 330, y: 900, width: 232, height: 200 };
  expect(callPath(box(0, 0), box(800, 0), { ...base, obstacles: [far] })).not.toContain('L');
});
