import { expect, test } from 'vitest';
import { adoptVersion, findLibraries, librariesJson, libraryOf, setVersion } from '../src/lib/libraries';
import type { Design } from '../src/lib/types';

const design = (...functions: [string, string][][]): Design => ({
  files: [{ id: 'file', name: 'app.py', x: 0, y: 0, width: 1, height: 1 }],
  functions: functions.map((apis, i) => ({
    id: `f${i}`, fileId: 'file', name: `fn${i}`, status: 'todo', x: 0, y: 0, role: '', returns: '', notes: '', params: [], checklist: [], sequence: { apis: [], steps: [] },
    apis: apis.map(([name, version], j) => ({ id: `${i}${j}`, name, version })), updatedAt: '2026-01-01T00:00:00.000Z',
  })),
  calls: [],
  steps: [],
});
const versions = (d: Design) => d.functions.map((f) => f.apis.map((a) => a.version));

test('finds the library in what was typed', () => {
  const names = ['bcrypt.checkpw', 'std::sort', '@angular/core.Component', 'node:fs.readFile', 'print(x)', ' .x ', ' '];
  expect(names.map(libraryOf)).toEqual(['bcrypt', 'std', '@angular/core', 'node:fs', 'print', '.x', '']);
});

test('a library has one version, wherever it is changed', () => {
  const before = design([['bcrypt.checkpw', ''], ['jwt', '2']], [['bcrypt.hashpw', '']], [['', '']]);
  const after = setVersion(before, 'bcrypt', '4.2.0');
  expect(versions(after)).toEqual([['4.2.0', '2'], ['4.2.0'], ['']]);
  expect(after.functions[2]).toBe(before.functions[2]);
  expect(setVersion(after, 'bcrypt', '4.2.0')).toBe(after);
});

test('a new mention takes the known version', () => {
  const d = design([['bcrypt.checkpw', '4.2.0']], [['bcrypt.hashpw', ''], ['jwt', '2'], ['', '']]);
  expect(versions(adoptVersion(d, '10'))).toEqual([['4.2.0'], ['4.2.0', '2', '']]);
  for (const id of ['00', '11', '12', 'gone']) expect(adoptVersion(d, id)).toBe(d);
});

test('lists and exports every library once', () => {
  const d = design([['jwt', ''], ['bcrypt.a', '4 '], ['bcrypt.b', '4 ']], [['bcrypt.c', '4 '], ['constructor', '']]);
  expect(findLibraries(d).map((l) => [l.name, l.version, l.usedBy.length])).toEqual([['bcrypt', '4 ', 2], ['constructor', '', 1], ['jwt', '', 1]]);
  expect(JSON.parse(librariesJson('P', d))).toMatchObject({
    project: 'P', libraries: [{ name: 'bcrypt', version: '4', usedBy: ['app.py: fn0', 'app.py: fn1'] }, { version: null }, { version: null }],
  });
});
