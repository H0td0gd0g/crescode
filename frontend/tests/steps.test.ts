import { expect, test } from 'vitest';
import { FILE_HEADER, FN_HEIGHT, FN_WIDTH, fileRect } from '../src/lib/geometry';
import { arrange } from '../src/lib/layout';
import * as ops from '../src/lib/operations';
import { routeSteps } from '../src/lib/stepPath';
import { EMPTY_DESIGN, type Design } from '../src/lib/types';

/** File A holds a to f, and B, right beside it, holds z. "a>b" says that b runs after a. */
function flow(steps: string): Design {
  let d = ops.addFile(EMPTY_DESIGN, 'A', { x: 0, y: 0 });
  d = ops.addFile(d, 'B', { x: 0, y: 0 });
  for (const id of 'abcdef') d = ops.addFunction(d, id, 'A');
  d = ops.addFunction(d, 'z', 'B');
  for (const s of steps.split(' ')) d = ops.addStep(d, s, s[0], s[2]);
  return d;
}
const fn = (d: Design, id: string) => d.functions.find((f) => f.id === id)!;

/** Every pair of functions that overlap, and every arrow that crosses a function. */
function faults(d: Design) {
  const inside = d.functions.filter((f) => f.fileId === 'A');
  const found: string[] = [];
  for (const a of inside) {
    for (const b of inside) {
      if (a.id < b.id && Math.abs(a.x - b.x) < FN_WIDTH && Math.abs(a.y - b.y) < FN_HEIGHT) found.push(a.id + b.id);
    }
  }
  const frame = d.files[0];
  const routes = routeSteps(inside, d.steps);
  for (const s of d.steps) {
    const points = routes.get(s.id)!;
    points.slice(1).forEach((p, i) => {
      const q = points[i];
      expect(p.x === q.x || p.y === q.y).toBe(true);
      const [l, r, t, b] = [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)];
      if (l < 0 || r > frame.width || t < FILE_HEADER || b > frame.height) found.push(`${s.id} leaves the file`);
      for (const f of inside) {
        if (l < f.x + FN_WIDTH && r > f.x && t < f.y + FN_HEIGHT && b > f.y) found.push(`${s.id} crosses ${f.id}`);
      }
    });
  }
  return found;
}

test('functions run from top to bottom, with branches side by side', () => {
  const d = flow('c>a a>b a>d b>e d>e');
  const y = (id: string) => fn(d, id).y;
  expect(y('c')).toBeLessThan(y('a'));
  expect(y('a')).toBeLessThan(y('b'));
  expect(y('b')).toBe(y('d'));
  expect(y('d')).toBeLessThan(y('e'));
  expect(y('e')).toBeLessThan(y('f')); // not part of the flow
  expect(faults(d)).toEqual([]);
});

test.each(['a>b b>c a>c', 'a>b b>c c>a', 'a>b a>c a>d b>e c>e d>e a>e', 'a>b b>c c>d d>b d>e', 'a>b c>d e>f', 'a>b b>a'])(
  'arrows go around functions: %s',
  (steps) => expect(faults(flow(steps))).toEqual([]),
);

test('new functions are added after another one, then as branches beside each other', () => {
  let d = flow('a>b');
  d = ops.addNext(d, 'n1', 's1', 'a');
  d = ops.addNext(d, 'n2', 's2', 'a');
  expect(d.steps.map((s) => s.sourceId + '>' + s.targetId)).toEqual(['a>b', 'a>n1', 'a>n2']);
  const row = ['b', 'n1', 'n2'].map((id) => fn(d, id));
  expect(new Set(row.map((f) => f.y)).size).toBe(1);
  expect(row.map((f) => f.x)).toEqual(row.map((f) => f.x).sort((x, y) => x - y)); // the newest is on the right
  expect(faults(d)).toEqual([]);
  expect(ops.addNext(d, 'n3', 's3', 'gone')).toBe(d);
});

test('branches start level, join centered below them, and meet on one line', () => {
  const d = flow('a>b b>c c>d a>e d>f e>f');
  expect(fn(d, 'b').y).toBe(fn(d, 'e').y); // the shorter branch stays at the top
  expect(fn(d, 'f').x).toBe(fn(d, 'a').x);
  const routes = routeSteps(d.functions.filter((f) => f.fileId === 'A'), d.steps);
  const [left, right] = ['d>f', 'e>f'].map((id) => routes.get(id)!);
  expect(left.at(-2)).toEqual(right.at(-2));
  const line = flow('a>b b>c c>a c>d');
  expect(new Set(['a', 'b', 'c', 'd'].map((id) => fn(line, id).x)).size).toBe(1); // a loop does not bend the flow
});

test('arrows of any flow keep clear of the functions and the frame', () => {
  let seed = 7;
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 200; round++) {
    const steps = Array.from({ length: 3 + pick(6) }, () => `${'abcdef'[pick(6)]}>${'abcdef'[pick(6)]}`).filter((s) => s[0] !== s[2]);
    if (steps.length) expect([steps.join(' '), faults(flow(steps.join(' ')))]).toEqual([steps.join(' '), []]);
  }
});

test('adding to the flow never shrinks a frame the user enlarged; arranging fits it', () => {
  const d = ops.resizeFile(flow('a>b'), 'A', 700, 900);
  const after = ops.addNext(d, 'n', 's', 'a');
  expect([after.files[0].width, after.files[0].height]).toEqual([700, 900]);
  expect(arrange(after).files[0].width).toBeLessThan(700);
  // Slightly larger counts too, also when only one side was changed.
  const { width, height } = arrange(d).files[0];
  const taller = ops.addNext(ops.resizeFile(arrange(d), 'A', width, height + 200), 'n', 's', 'f');
  expect(taller.files[0].height).toBe(height + 200);
  // A frame nobody enlarged follows its flow.
  const joined = ops.addStep(ops.addStep(arrange(flow('a>b a>c b>d')), 'x', 'c', 'd'), 'y', 'd', 'e');
  expect(joined.files[0]).toMatchObject({ width: arrange(joined).files[0].width, height: arrange(joined).files[0].height });
});

test('a step stays inside one file and is stored once', () => {
  const d = flow('a>b');
  for (const [from, to] of [['a', 'b'], ['a', 'a'], ['a', 'z'], ['a', 'gone']]) expect(ops.addStep(d, 'x', from, to)).toBe(d);
  const b = d.files[1];
  const moved = ops.move(d, new Map([['a', { x: b.x + 12, y: b.y + 60 }]]));
  expect(fn(moved, 'a').fileId).toBe('B');
  expect(moved.steps).toEqual([]);
  expect(ops.remove(d, new Set(['b'])).steps).toEqual([]);
  expect(ops.remove(d, new Set(['a>b'])).functions).toHaveLength(7);
});

test('a file that grows pushes its neighbor aside, and arranging keeps the flow', () => {
  const d = flow('a>b a>c');
  const clear = (x: Design) => {
    const [a, b] = x.files.map((f) => fileRect(f, x));
    return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
  };
  expect(clear(d)).toBe(true);
  const tidy = arrange(d);
  expect(clear(tidy)).toBe(true);
  expect(tidy.steps).toBe(d.steps);
  expect(fn(tidy, 'b').y).toBeGreaterThan(fn(tidy, 'a').y);
});
