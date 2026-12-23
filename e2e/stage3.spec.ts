import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { audit, expectSaved, file, fn, openProject, openSample, saved, STATUS_BUTTON } from './helpers';

const names = (page: Page) => page.locator('tbody tr td:nth-child(2)').allTextContents();
const go = (page: Page, view: string) => page.getByRole('navigation').getByRole('button', { name: view }).click();

async function exportFile(page: Page, menu: string, item: string) {
  await page.getByRole('button', { name: menu }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: item }).click(),
  ]);
  return { name: download.suggestedFilename(), text: await readFile(await download.path(), 'utf8') };
}
async function importText(page: Page, text: string) {
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`list looks right: ${theme} ${lang}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()));
      const ja = lang === 'ja';
      await openSample(page, ja ? '認証サービス' : 'Auth service', { theme, lang });
      const shot = async (n: string) => {
        await page.waitForTimeout(200);
        await page.screenshot({ path: `shots/stage3-${theme}-${lang}-${n}.png` });
        expect(await audit(page)).toEqual([]);
        const wide = await page.evaluate(() => [...document.querySelectorAll('header, [role=toolbar]')].filter((e) => e.scrollWidth > e.clientWidth).length);
        expect(wide).toBe(0);
      };
      await go(page, ja ? '一覧' : 'List');
      await page.locator('tbody tr').nth(2).hover();
      await shot('1-list');
      await page.locator('tbody tr').nth(1).click();
      await page.getByRole('searchbox').fill('auth');
      await page.getByRole('button', { name: ja ? /^完了 \d/ : /^Done \d/ }).click();
      await shot('2-filtered-with-panel');
      await page.getByRole('searchbox').fill('zzz');
      await shot('3-no-match');
      await page.getByRole('button', { name: ja ? '書き出し、読み込み、プラグイン' : 'Export, import and plugins' }).click();
      await shot('4-transfer-menu');
      await page.keyboard.press('Escape');
      await importText(page, '{"hello": 1}');
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot('5-import-error');
      expect(errors).toEqual([]);
    });
  }
}

test('list and canvas edit the same data', async ({ page }) => {
  const p = await openSample(page, 'Shared');
  await go(page, 'List');
  expect(await names(page)).toHaveLength(10);
  await page.locator('tbody tr', { hasText: 'compare_hash' }).getByRole('button').first().click();
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await expect(page.locator('header')).toContainText('5/10');
  await page.locator('tbody tr', { hasText: 'compare_hash' }).click();
  const name = page.locator('aside').getByRole('textbox', { name: 'Function name' });
  await name.fill('check_hash');
  await name.press('Enter');
  await expect(page.locator('tbody')).toContainText('check_hash');
  await go(page, 'Canvas');
  await expect(fn(page, 'check_hash')).toHaveClass(/selected/);
  await expect(file(page, 'core/crypto.py')).toContainText('67%');
  await fn(page, 'login').click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: 'On hold' }).click();
  await go(page, 'List');
  await expect(page.locator('tbody tr', { hasText: 'login' }).first()).toContainText('On hold');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('tbody')).toContainText('compare_hash');
  await expectSaved(page, p.id, (d) => expect(saved(d, 'compare_hash').status).toBe('done'));
});

test('search, filters and sorting narrow the list', async ({ page }) => {
  await openSample(page, 'Filter');
  await go(page, 'List');
  await page.getByRole('searchbox').fill('USER');
  expect((await names(page)).sort()).toEqual(['find_user', 'save_user', 'touch_last_login']);
  await page.getByRole('button', { name: /^In progress/ }).click();
  expect(await names(page)).toEqual(['save_user']);
  await expect(page.getByRole('toolbar')).toContainText('1 of 10');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('combobox').selectOption({ label: 'core/crypto.py' });
  expect(await names(page)).toHaveLength(3);
  await page.getByRole('columnheader', { name: 'Function' }).getByRole('button').click();
  expect(await names(page)).toEqual(['compare_hash', 'hash_password', 'sign_token']);
  await page.getByRole('columnheader', { name: 'Function' }).getByRole('button').click();
  expect(await names(page)).toEqual(['sign_token', 'hash_password', 'compare_hash']);
});

test('JSON exported in Japanese imports in English as the same design', async ({ page }) => {
  const p = await openSample(page, '認証: サービス', { lang: 'ja' });
  await fn(page, 'login').click();
  await page.locator('aside textarea').first().fill('利用者を認証する\n2行目');
  const out = await exportFile(page, '書き出し、読み込み、プラグイン', 'JSONを書き出す');
  expect(out.name).toBe('認証_ サービス.json');
  const markdown = await exportFile(page, '書き出し、読み込み、プラグイン', 'Markdownを書き出す');
  expect(markdown.name).toBe('認証_ サービス.md');
  expect(markdown.text).toContain('状態: 作業中');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  expect((await exportFile(page, 'Export, import and plugins', 'Export JSON')).text).toBe(out.text);
  expect((await exportFile(page, 'Export, import and plugins', 'Export Markdown')).text).toContain('Status: In progress');

  await importText(page, out.text);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('crescode.project'))).not.toBe(p.id);
  await expect(page.locator('header button[aria-haspopup=menu]').first()).toContainText('認証: サービス');
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
  const again = await exportFile(page, 'Export, import and plugins', 'Export JSON');
  // Ids are new, so compare everything with ids replaced by order of appearance.
  const normal = (text: string) => {
    const seen = new Map<string, number>();
    return text.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => {
      if (!seen.has(id)) seen.set(id, seen.size);
      return `#${seen.get(id)}`;
    });
  };
  expect(normal(again.text)).toBe(normal(out.text));
  // The original is untouched.
  await expectSaved(page, p.id, (d) => expect(d.functions).toHaveLength(10));
});

test('long names stay inside the header, list and canvas', async ({ page, request }) => {
  const long = 'とても長いプロジェクト名'.repeat(12);
  await openProject(page, request, long, { lang: 'en' });
  const design = {
    format: 'crescode-design', schemaVersion: 1, name: long,
    design: {
      files: [{ id: crypto.randomUUID(), name: `src/${'deep/'.repeat(30)}file.py`, x: 0, y: 0, width: 232, height: 96 }],
      functions: [] as object[], calls: [],
    },
  };
  design.design.functions.push({
    id: crypto.randomUUID(), fileId: design.design.files[0].id, name: 'a_really_long_function_name_'.repeat(6),
    status: 'on_hold', x: 12, y: 48, updatedAt: '2026-01-01T00:00:00Z',
  });
  await importText(page, JSON.stringify(design));
  await expect(page.locator('.react-flow__node-function')).toHaveCount(1);
  await page.route('**/design', (r) => r.abort());
  await page.locator('.react-flow__node-function').getByRole('button', { name: STATUS_BUTTON }).click();
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  const spill = () => page.evaluate(() => {
    const out = document.documentElement.scrollWidth > innerWidth ? ['page'] : [];
    const header = document.querySelector('header')!;
    if (header.scrollWidth > header.clientWidth) out.push('header');
    const direct = [...header.children].map((e) => e.getBoundingClientRect());
    direct.slice(1).forEach((r, i) => r.left < direct[i].right - 0.5 && out.push(`overlap ${i}`));
    return out;
  });
  expect(await spill()).toEqual([]);
  await go(page, 'List');
  await page.locator('tbody tr').click();
  expect(await spill()).toEqual([]);
  await page.screenshot({ path: 'shots/stage3-long-names.png' });
});
