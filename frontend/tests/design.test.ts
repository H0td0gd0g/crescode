import { expect, test } from 'vitest';
import { FILE_WIDTH, FN_HEIGHT, fileRect } from '../src/lib/geometry';
import { arrange } from '../src/lib/layout';
import * as ops from '../src/lib/operations';
import { EMPTY_DESIGN, type Design } from '../src/lib/types';
import * as history from '../src/store/history';

function sample(): Design {
  let d = ops.addFile(EMPTY_DESIGN, 'A', { x: 0, y: 0 });
  d = ops.addFile(d, 'B', { x: 0, y: 0 });
  for (const [id, file] of [['a1', 'A'], ['a2', 'A'], ['b1', 'B']]) d = ops.addFunction(d, id, file);
  d = ops.addCall(d, 'c1', 'a1', 'b1');
  return ops.addCall(d, 'c2', 'a1', 'a2');
}
const fn = (d: Design, id: string) => d.functions.find((f) => f.id === id)!;

function overlaps(d: Design) {
  const r = d.files.map((f) => fileRect(f, d));
  return r.some((a, i) =>
    r.slice(i + 1).some(
      (b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
    ),
  );
}

test('new files and functions never cover existing ones', () => {
  const d = sample();
  expect(overlaps(d)).toBe(false);
  expect(fn(d, 'a2').y).toBeGreaterThanOrEqual(fn(d, 'a1').y + FN_HEIGHT);
});

test('a call is stored once per direction, and recursion is allowed', () => {
  const d = sample();
  expect(ops.addCall(d, 'x', 'a1', 'b1')).toBe(d);
  expect(ops.addCall(d, 'x', 'b1', 'a1').calls).toHaveLength(3);
  expect(ops.addCall(d, 'x', 'a1', 'a1').calls).toHaveLength(3);
});

test('deleting a file deletes its functions and every arrow touching them', () => {
  const d = ops.remove(sample(), new Set(['B']));
  expect(d.functions.map((f) => f.id)).toEqual(['a1', 'a2']);
  expect(d.calls.map((c) => c.id)).toEqual(['c2']);
});

test('a function dragged over another file moves into it; outside, it stays', () => {
  const d = sample();
  const b = d.files[1];
  const into = ops.move(d, new Map([['a1', { x: b.x + 12, y: b.y + 60 }]]));
  expect(fn(into, 'a1').fileId).toBe('B');
  expect(ops.move(d, new Map([['a1', { x: 5000, y: 5000 }]]))).toBe(d);
});

test('blank and unchanged names are ignored', () => {
  const d = sample();
  expect(ops.rename(d, 'A', '  ')).toBe(d);
  expect(ops.rename(d, 'A', d.files[0].name)).toBe(d);
  expect(ops.rename(d, 'a1', ' login ').functions[0].name).toBe('login');
});

test('arranging puts callers left of callees without overlaps', () => {
  let d = ops.addFile(sample(), 'C', { x: 3, y: 3 });
  d = arrange(d);
  const [a, b] = d.files;
  expect(b.x).toBeGreaterThanOrEqual(a.x + FILE_WIDTH);
  expect(overlaps(d)).toBe(false);
});

test('undo and redo walk the same states, and history is capped', () => {
  let line: history.Timeline = { past: [], design: EMPTY_DESIGN, future: [] };
  const d = sample();
  line = history.push(line, d);
  const back = history.undo(line)!;
  expect(back.design).toBe(EMPTY_DESIGN);
  expect(history.redo(back)!.design).toBe(d);
  for (let i = 0; i < 150; i++) line = history.push(line, { ...d });
  expect(line.past).toHaveLength(history.LIMIT);
});
