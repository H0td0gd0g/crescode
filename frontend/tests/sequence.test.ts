import { createInstance } from 'i18next';
import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';
import { parseExport, toJson } from '../src/lib/exportJson';
import { toMarkdown } from '../src/lib/exportMarkdown';
import * as ops from '../src/lib/operations';
import { addApi, asDesign, editSequence, ownerOf } from '../src/lib/sequence';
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
