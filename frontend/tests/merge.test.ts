import { expect, test } from 'vitest';
import { applyStatuses, statusChanges } from '../src/lib/merge';
import { addCall, addFile, addFunction, rename, updateFunction } from '../src/lib/operations';
import { EMPTY_DESIGN, type Design } from '../src/lib/types';

let base = addFile(EMPTY_DESIGN, 'f', { x: 0, y: 0 });
base = addCall(addFunction(addFunction(base, 'a', 'f'), 'b', 'f'), 'c', 'a', 'b');
const reversed = (d: Design): Design =>
  JSON.parse(JSON.stringify(d), (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v);

test('finds changed statuses and nothing else', () => {
  expect(statusChanges(base, reversed(base))).toEqual([]);
  const theirs = updateFunction(base, 'a', { status: 'done' });
  expect(statusChanges(base, reversed(theirs))).toMatchObject([{ id: 'a', from: 'todo', to: 'done' }]);
  expect(statusChanges(base, rename(theirs, 'b', 'x'))).toBeNull();
});

test('keeps edits made here, and a status changed here', () => {
  const theirs = updateFunction(updateFunction(base, 'a', { status: 'done' }), 'b', { status: 'done' });
  const mine = updateFunction(rename(base, 'a', 'mine'), 'b', { status: 'on_hold' });
  const merged = applyStatuses(mine, statusChanges(base, theirs)!);
  expect(merged.functions.map((f) => [f.name, f.status])).toEqual([['mine', 'done'], ['function_2', 'on_hold']]);
});
