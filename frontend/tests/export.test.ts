import { createInstance } from 'i18next';
import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';
import ja from '../src/i18n/ja.json';
import { parseExport, toJson } from '../src/lib/exportJson';
import { toMarkdown } from '../src/lib/exportMarkdown';
import { listRows, NO_FILTERS } from '../src/lib/listRows';
import * as ops from '../src/lib/operations';
import { EMPTY_DESIGN, type Design } from '../src/lib/types';

const i18n = createInstance();
void i18n.init({
  resources: { ja: { translation: ja }, en: { translation: en } },
  initAsync: false,
  interpolation: { escapeValue: false },
});

function sample(): Design {
  let d = ops.addFile(EMPTY_DESIGN, 'A', { x: 0, y: 0 });
  d = ops.rename(ops.addFile(d, 'B', { x: 500, y: 0 }), 'A', 'auth.py');
  for (const [id, file, name] of [['a', 'A', 'login'], ['b', 'B', '保存'], ['c', 'A', 'logout']]) {
    d = ops.rename(ops.addFunction(d, id, file), id, name);
  }
  d = ops.updateFunction(d, 'a', {
    status: 'done',
    role: '# サインイン\n二行目',
    params: [{ id: 'p', name: 'x', type: 'int | None', description: 'a|b\nc' }],
    checklist: [{ id: 'k', text: 'Write *tests*', done: true }],
  });
  d = ops.updateFunction(d, 'b', { status: 'on_hold' });
  return ops.addCall(d, 'c1', 'a', 'b');
}

test('JSON round-trips and carries fixed status values', () => {
  const d = sample();
  const text = toJson('設計', d);
  expect(parseExport(text)).toEqual({ name: '設計', kind: 'functions', design: d });
  expect(parseExport(`\uFEFF${text}`).name).toBe('設計');
  expect(text).toContain('"status": "on_hold"');
});

test('files exported under the former name still import', () => {
  const old = toJson('設計', sample()).replace('crescode-design', 'mona-design');
  expect(parseExport(old).name).toBe('設計');
});

test('foreign and newer files are told apart', () => {
  for (const text of ['', 'null', '[]', '{"a":1}', 'not json']) {
    expect(() => parseExport(text)).toThrow('IMPORT_INVALID');
  }
  const newer = toJson('x', EMPTY_DESIGN).replace('"schemaVersion": 1', '"schemaVersion": 2');
  expect(() => parseExport(newer)).toThrow('IMPORT_VERSION');
});

test('Markdown headings follow the language, user text does not', () => {
  const jaText = toMarkdown('設計', sample(), i18n.getFixedT('ja'));
  const enText = toMarkdown('設計', sample(), i18n.getFixedT('en'));
  expect(jaText).toContain('状態: 保留');
  expect(jaText).toContain('**呼び出し先**\n\n- `保存` (`file_2`)');
  expect(enText).toContain('Status: On hold');
  expect(enText).toContain('Completion: 1/3 (33%)');
  expect(enText).toContain('### `保存`');
  expect(enText).toContain('- [x] Write \\*tests\\*');
});

test('user text cannot break the Markdown outline or tables', () => {
  const text = toMarkdown('設計', sample(), i18n.getFixedT('en'));
  expect(text).toContain('> # サインイン\n> 二行目');
  expect(text).toContain('| `x` | `int \\| None` | a\\|b c |');
});

test('the list searches, filters and sorts', () => {
  const d = sample();
  const names = (filters = {}, key: 'file' | 'status' = 'file', descending = false) =>
    listRows(d, { ...NO_FILTERS, ...filters }, { key, descending }, 'ja').map((r) => r.fn.name);
  expect(names()).toEqual(['login', 'logout', '保存']);
  expect(names({ query: 'ＬＯＧ' })).toEqual(['login', 'logout']);
  expect(names({ query: 'auth out' })).toEqual(['logout']);
  expect(names({ statuses: new Set(['done', 'on_hold']) })).toEqual(['login', '保存']);
  expect(names({ fileId: 'B' })).toEqual(['保存']);
  expect(names({}, 'status', true)).toEqual(['保存', 'login', 'logout']);
});
