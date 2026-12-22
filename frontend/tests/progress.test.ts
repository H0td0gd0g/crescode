import { expect, test } from 'vitest';
import * as ops from '../src/lib/operations';
import { percentText, progress } from '../src/lib/progress';
import { EMPTY_DESIGN, type Design, type Status } from '../src/lib/types';

function withStatuses(statuses: Status[]): Design {
  let d = ops.addFile(EMPTY_DESIGN, 'F', { x: 0, y: 0 });
  statuses.forEach((status, i) => {
    d = ops.updateFunction(ops.addFunction(d, `f${i}`, 'F'), `f${i}`, { status });
  });
  return d;
}

test('completion counts done functions only, and on hold is unfinished', () => {
  const p = progress(withStatuses(['done', 'on_hold', 'in_progress', 'todo']).functions);
  expect(p).toEqual({ done: 1, total: 4, percent: 25 });
});

test('an empty file has no percentage', () => {
  expect(percentText(progress([]))).toBe('–');
});

test('100% appears only when everything is done', () => {
  const many: Status[] = Array(299).fill('done');
  expect(progress(withStatuses([...many, 'todo']).functions).percent).toBe(99);
  expect(progress(withStatuses(many).functions).percent).toBe(100);
});

test('an update that changes nothing makes no undo step', () => {
  const d = withStatuses(['done']);
  expect(ops.updateFunction(d, 'f0', { status: 'done' })).toBe(d);
});
