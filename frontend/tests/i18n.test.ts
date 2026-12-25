import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';
import ja from '../src/i18n/ja.json';

function flatten(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, v]) =>
    typeof v === 'string' ? [[prefix + key, v] as [string, string]] : flatten(v, `${prefix}${key}.`),
  );
}
const jaMap = new Map(flatten(ja));
const enMap = new Map(flatten(en));
const placeholders = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();

test('ja and en have the same keys', () => {
  expect([...jaMap.keys()].sort()).toEqual([...enMap.keys()].sort());
});

test('nothing is empty or left untranslated', () => {
  for (const [key, text] of enMap) {
    const other = jaMap.get(key)!;
    expect(text.trim() && other.trim(), key).toBeTruthy();
    expect(placeholders(other), key).toEqual(placeholders(text));
    // The app's name, Win32 API and the language names are the same in both languages by design.
    if (!['app.name', 'project.kind.win32', 'language.ja', 'language.en'].includes(key)) {
      expect(other, key).not.toBe(text);
      expect(text, key).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
    }
  }
});
