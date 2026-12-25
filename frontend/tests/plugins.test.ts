import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Design, FunctionItem, Status } from '../src/lib/types';
import { zip } from '../src/lib/zip';
import { checkExport, checkMarks, checkRows, checkView, dateChanges } from '../src/plugins/results';

const ROOT = new URL('../../plugins/', import.meta.url).pathname;
const read = (path: string) => readFileSync(ROOT + path, 'utf8');

/** Runs a plugin the way the sandbox does. */
function load(id: string) {
  const words = JSON.parse(read(`${id}/en.json`));
  let plugin: any;
  const crescode = { register: (p: unknown) => (plugin = p), t: (key: string) => words[key] };
  new Function('crescode', read(`${id}/main.js`))(crescode);
  return plugin;
}

const fn = (name: string, patch: Partial<FunctionItem> = {}): FunctionItem => ({
  id: name, fileId: 'f', name, status: 'todo', x: 0, y: 0, role: '', returns: '', notes: '',
  params: [], apis: [], checklist: [], sequence: { apis: [], steps: [] }, updatedAt: '2026-01-01T00:00:00.000Z', ...patch,
});
const design = (functions: FunctionItem[], calls: [string, string][] = [], files = ['api/auth.py']): Design => ({
  files: files.map((name, i) => ({ id: i ? `f${i}` : 'f', name, x: 0, y: 0, width: 1, height: 1 })),
  functions,
  calls: calls.map(([sourceId, targetId]) => ({ id: sourceId + targetId, sourceId, targetId })),
  steps: [],
});
const param = (name: string, type = '', description = '') => ({ id: name, name, type, description });
const python = (d: Design) => checkExport(load('skeleton-python').exports.python({ design: d }));

test('every plugin has matching texts and a label for all it adds', () => {
  const ids = readdirSync(ROOT).filter((id) => existsSync(`${ROOT}${id}/plugin.json`));
  expect(ids.length).toBeGreaterThan(1);
  for (const id of ids) {
    const manifest = JSON.parse(read(`${id}/plugin.json`));
    const [ja, en] = ['ja', 'en'].map((l) => Object.keys(JSON.parse(read(`${id}/${l}.json`))));
    expect(manifest.id).toBe(id);
    expect(ja).toEqual(en);
    const labels = ['exports', 'commands', 'marks', 'views'].flatMap((k) => (manifest[k] ?? []).map((c: any) => c.label));
    expect(en).toEqual(expect.arrayContaining(['name', 'description', ...labels]));
  }
});

test('a skeleton holds what the design says', () => {
  const login = fn('login', {
    role: 'Signs a user in.', returns: 'dict[str, User | None]', notes: 'Slow',
    params: [param('email', 'str', 'Address'), param('password', 'text or bytes')],
    apis: [{ id: 'a', name: 'POST /login', version: '' }],
    checklist: [{ id: '1', text: 'Lock out', done: false }, { id: '2', text: 'Hash', done: true }],
  });
  const { files } = python(design([login, fn('User.save', { y: 9 })], [['login', 'User.save']]));
  expect(files).toEqual([{
    path: 'api/auth.py',
    content: `from __future__ import annotations


def login(email: str, password) -> dict[str, User | None]:
    """Signs a user in.

    Args:
        email: Address
        password (text or bytes):
    """
    # Calls: User.save (api/auth.py)
    # API: POST /login
    # TODO: Lock out
    # Note: Slow
    raise NotImplementedError


class User:
    def save(self):
        raise NotImplementedError
`,
  }]);
});

test('files that are not Python are named, not dropped in silence', () => {
  const { files, message } = python(design([], [], ['auth', 'app.ts', '../up/x.py', 'auth.py']));
  expect(files.map((f) => f.path)).toEqual(['auth.py', 'up/x.py']);
  expect(message).toContain('app.ts');
  expect(python(design([], [], [])).message).toBeTruthy();
});

test('next functions are those whose calls are all done', () => {
  const { marks, panel } = load('next-functions');
  const f = (name: string, status: Status) => fn(name, { status });
  const d = design(
    [f('a', 'todo'), f('b', 'done'), f('c', 'todo'), f('d', 'in_progress'), f('e', 'todo'), f('g', 'todo'), f('h', 'todo'), f('i', 'on_hold')],
    [['a', 'b'], ['c', 'd'], ['e', 'g'], ['g', 'e'], ['h', 'h'], ['g', 'i']],
  );
  // e and g call each other, but g also waits for i. h calls only itself.
  expect(marks.next({ design: d })).toEqual(['a', 'e', 'h']);
  expect(checkRows(panel({ design: d }, 'c'))).toEqual([{ label: 'Finish these first', value: 'd' }]);
  expect(checkRows(panel({ design: d }, 'a'))).toHaveLength(1);
  expect(checkRows(panel({ design: d }, 'b'))).toEqual([]);
});

test('bad answers from a plugin are refused', () => {
  const file = (path: string) => ({ files: [{ path, content: '' }] });
  for (const path of ['../x', '/x', 'a//b', 'a/..', 'C:\\x', 'a/./b', '', 'x\0']) {
    expect(() => checkExport(file(path)), path).toThrow('PLUGIN_FAILED');
  }
  for (const bad of [null, {}, { files: [] }, { files: [null] }, { files: [], message: 3 }, { files: [...file('a').files, ...file('a').files] }]) {
    expect(() => checkExport(bad)).toThrow('PLUGIN_FAILED');
  }
  expect(() => checkRows([{ label: 'x' }])).toThrow('PLUGIN_FAILED');
  expect(() => checkMarks('x', design([]))).toThrow('PLUGIN_FAILED');
  expect([...checkMarks(['a', 'zz', 4], design([fn('a')]))]).toEqual(['a']);
});

test('only functions a command changed get a new date', () => {
  const before = design([fn('a'), fn('b')]);
  const after = design([fn('a', { x: 40 }), fn('b', { status: 'done' })]);
  const [a, b] = dateChanges(before, after).functions;
  expect(a.updatedAt).toBe(before.functions[0].updatedAt);
  expect(b.updatedAt).not.toBe(before.functions[1].updatedAt);
});

test('equal input gives an equal zip', () => {
  const files = [{ path: 'あ/a.py', content: 'x' }];
  expect(zip(files)).toEqual(zip(files));
  expect([...zip(files).slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
});

test('a view is refused when it is not a list of lines', () => {
  const item = { id: 'a', title: 'A', fields: [{ key: 'a', label: 'Version' }], rows: [{ value: 'x' }] };
  expect(checkView({ items: [item, { id: 'b', title: 'B' }] }).items[1]).toMatchObject({ fields: [], rows: [] });
  for (const bad of [null, [], { items: [item, item] }, { items: [{ id: 'a' }] }, { items: [{ ...item, fields: [{ key: '', label: '' }] }] },
    { items: [{ ...item, note: 1 }] }, { items: [], message: 1 }]) {
    expect(() => checkView(bad)).toThrow();
  }
});
