import { createInstance } from 'i18next';
import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';
import { parseExport, toJson } from '../src/lib/exportJson';
import { toMarkdown } from '../src/lib/exportMarkdown';
import { fileRect, sizeOf } from '../src/lib/geometry';
import { arrange } from '../src/lib/layout';
import * as ops from '../src/lib/operations';
import { addApi, asDesign, editSequence, ownerOf } from '../src/lib/sequence';
import { routeSteps } from '../src/lib/stepPath';
import { EMPTY_DESIGN, type Design } from '../src/lib/types';

const i18n = createInstance();
void i18n.init({ resources: { en: { translation: en } }, lng: 'en', initAsync: false, interpolation: { escapeValue: false } });

const start = () => ops.addFunction(ops.addFile(EMPTY_DESIGN, 'F', { x: 0, y: 0 }), 'f', 'F');
const add = (d: Design, id: string, after?: string) =>
  editSequence(addApi(d, id, `>${id}`, 'f', after), 'f', (all) => ops.rename(all, id, id));
const apis = (d: Design) => d.functions[0].sequence;
const arrows = (d: Design) => apis(d).steps.map((s) => `${s.sourceId}>${s.targetId}`);
const markdown = (d: Design) => toMarkdown('P', d, i18n.getFixedT('en'));

test('APIs added one after another are called in that order, from top to bottom', () => {
  const d = ['CreateFileW', 'ReadFile', 'CloseHandle'].reduce((all, id) => add(all, id), start());
  expect(arrows(d)).toEqual(['CreateFileW>ReadFile', 'ReadFile>CloseHandle']);
  const ys = apis(d).apis.map((a) => a.y);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
  expect(Object.keys(apis(d).apis[0]).sort()).toEqual(['id', 'name', 'x', 'y']);
  expect(markdown(d)).toContain('**API order**\n\n1. `CreateFileW`\n2. `ReadFile`\n3. `CloseHandle`');
});

test('a branch says where each way leads', () => {
  let d = add(add(add(start(), 'CreateFileW'), 'ReadFile', 'CreateFileW'), 'GetLastError', 'CreateFileW');
  d = add(d, 'CloseHandle', 'ReadFile');
  expect(markdown(d)).toContain('1. `CreateFileW` → 2, 3\n2. `ReadFile` → 4\n3. `GetLastError` → end\n4. `CloseHandle` → end');
  // Two ways to the end: it is not clear which one a new API would continue.
  expect(arrows(add(d, 'ExitProcess'))).toHaveLength(3);
});

test('deleting an API takes its arrows along and leaves the function alone', () => {
  const d = add(add(start(), 'a'), 'b');
  expect(ownerOf(d, new Set(['b']))).toBe('f');
  expect(ownerOf(d, new Set(['f']))).toBeUndefined();
  const after = editSequence(d, 'f', (all) => ops.remove(all, new Set(['b'])));
  expect(apis(after).apis.map((a) => a.id)).toEqual(['a']);
  expect(apis(after).steps).toEqual([]);
  expect(after.functions).toHaveLength(1);
});

test('an edit that changes nothing is no undo step', () => {
  const d = add(start(), 'a');
  expect(editSequence(d, 'f', (all) => all)).toBe(d);
  expect(editSequence(d, 'gone', () => EMPTY_DESIGN)).toBe(d);
  expect(asDesign(d.functions[0]).calls).toEqual([]);
});

test('the kind is exported, and files without one are plain', () => {
  const d = add(start(), 'a');
  expect(parseExport(toJson('P', d, 'win32'))).toEqual({ name: 'P', kind: 'win32', design: d });
  const old = JSON.parse(toJson('P', d));
  delete old.kind;
  expect(parseExport(JSON.stringify(old)).kind).toBe('functions');
});

const overlap = (d: Design) =>
  d.functions.flatMap((a) => d.functions.filter((b) => a.id < b.id && a.x < b.x + sizeOf(b).width && b.x < a.x + sizeOf(a).width && a.y < b.y + sizeOf(b).height && b.y < a.y + sizeOf(a).height));

test('the box of a function holds its APIs, and what is around it makes room', () => {
  let d = ops.addFile(ops.addFunction(start(), 'g', 'F'), 'G', { x: 0, y: 200 });
  const plain = sizeOf(d.functions[0]);
  for (const id of ['GetMessageW', 'TranslateMessage', 'DispatchMessageW']) d = add(d, id);
  d = editSequence(d, 'f', (all) => ops.addStep(all, 'loop', 'DispatchMessageW', 'GetMessageW'));
  const size = sizeOf(d.functions[0]);
  expect(size.height).toBeGreaterThan(plain.height);
  for (const p of [...routeSteps(apis(d).apis, apis(d).steps).values()].flat()) {
    expect(p.x > 0 && p.x < size.width && p.y > 36 && p.y < size.height).toBe(true);
  }
  expect(overlap(d)).toEqual([]);
  const [f, g] = d.files.map((file) => fileRect(file, d));
  expect(f.y + f.height).toBeLessThanOrEqual(g.y);
  expect(overlap(arrange(d))).toEqual([]);
});

test('functions in a flow stay apart when one of them grows', () => {
  let d = ops.addNext(start(), 'g', 's1', 'f');
  d = ops.addNext(d, 'h', 's2', 'f');
  for (const id of ['a', 'b', 'c']) d = add(d, id);
  expect(overlap(d)).toEqual([]);
  const size = sizeOf(d.functions[0]);
  expect(d.functions[1].y).toBeGreaterThan(d.functions[0].y + size.height);
  expect(routeSteps(d.functions, d.steps).get('s1')![0].y).toBe(d.functions[0].y + size.height);
});
