import { expect, test, type Page } from '@playwright/test';
import { audit, drag, expectSaved, fn, openSample } from './helpers';

const api = (page: Page, name: string) =>
  page.locator('.react-flow__node-api').filter({ has: page.getByText(name, { exact: true }) });
const order = (d: any) => {
  const { apis, steps } = d.functions[0].sequence;
  return steps.map((s: any) => [s.sourceId, s.targetId].map((id) => apis.find((a: any) => a.id === id).name).join('>'));
};
async function name(page: Page, text: string) {
  await expect(page.locator('.react-flow__node input')).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}
async function port(page: Page, from: string) {
  const b = (await api(page, from).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height };
}

const TEXT = {
  en: { create: 'New project', name: 'Project name', ok: 'Create', open: 'Open the API order of WinMain', add: 'Add API', back: 'Back to overview', arrange: 'Auto-arrange', order: 'API order', close: 'Close' },
  ja: { create: '新規プロジェクト', name: 'プロジェクト名', ok: '作成', open: 'WinMainのAPIの順番を開く', add: 'APIを追加', back: '全体に戻る', arrange: '自動整列', order: 'APIの順番', close: '閉じる' },
};

/** Creates a Win32 project on screen, with one function, and opens its APIs. */
async function openFunction(page: Page, lang: 'ja' | 'en', theme: 'dark' | 'light') {
  const t = TEXT[lang];
  await page.goto('/favicon.svg');
  await page.evaluate(([l, th]) => {
    localStorage.setItem('crescode.lang', l);
    localStorage.setItem('crescode.theme', th);
  }, [lang, theme]);
  await page.goto('/');
  await expect(page.locator('.react-flow')).toBeVisible();
  await page.getByRole('banner').getByRole('button').first().click();
  await page.getByRole('button', { name: t.create }).click();
  await page.getByRole('textbox', { name: t.name }).fill(`Win32-${lang}-${theme}`);
  await page.getByRole('radio', { name: /^Win32 API/ }).check();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `shots/sequence-${lang}-${theme}-0-create.png` });
  expect(await audit(page)).toEqual([]);
  await page.getByRole('button', { name: t.ok, exact: true }).click();
  await expect(page.locator('.react-flow')).toBeVisible();
  const id = (await page.evaluate(() => localStorage.getItem('crescode.project')))!;
  const toolbar = page.getByRole('toolbar');
  await toolbar.getByRole('button').first().click();
  await page.keyboard.type('main.c');
  await toolbar.getByRole('button').nth(1).click();
  await name(page, 'WinMain');
  await fn(page, 'WinMain').getByRole('button', { name: t.open }).click();
  await expect(page.locator('.react-flow__node-frame')).toContainText('WinMain');
  return { id, t, toolbar };
}

for (const [lang, theme] of [['ja', 'dark'], ['en', 'light']] as const) {
  test(`the order of API calls is drawn inside a function: ${lang} ${theme}`, async ({ page }) => {
    const { id, t, toolbar } = await openFunction(page, lang, theme);
    const add = toolbar.getByRole('button', { name: t.add, exact: true });
    for (const n of ['CreateFileW', 'ReadFile', 'CloseHandle']) {
      await add.click();
      await name(page, n);
    }
    await expectSaved(page, id, (d) => expect(order(d)).toEqual(['CreateFileW>ReadFile', 'ReadFile>CloseHandle']));

    // A click on the port adds nothing. Dropping on an empty spot adds a branch.
    const from = await port(page, 'CreateFileW');
    await page.mouse.click(from.x, from.y);
    await expect(page.locator('.react-flow__node-api')).toHaveCount(3);
    await drag(page, from, { x: from.x + 220, y: from.y + 20 });
    await name(page, 'GetLastError');
    await expect(page.locator('.branch-mark')).toHaveCount(1);
    // Dropping on a box joins the two.
    const end = (await api(page, 'CloseHandle').boundingBox())!;
    await drag(page, await port(page, 'GetLastError'), { x: end.x + 40, y: end.y + end.height / 2 });
    const all = ['CreateFileW>ReadFile', 'ReadFile>CloseHandle', 'CreateFileW>GetLastError', 'GetLastError>CloseHandle'];
    await expectSaved(page, id, (d) => {
      expect(order(d)).toEqual(all);
      expect(d.functions).toHaveLength(1);
      expect(d.steps).toEqual([]);
    });
    await page.mouse.move(300, 850);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/sequence-${lang}-${theme}-1-drawn.png` });
    expect(await audit(page)).toEqual([]);

    await toolbar.getByRole('button', { name: t.back }).click();
    await expect(page.locator('[data-panel]').getByRole('region', { name: t.order }).getByRole('listitem')).toHaveCount(4);
    // The order is seen without opening anything.
    const picture = fn(page, 'WinMain').locator('[data-sequence]');
    for (const n of ['CreateFileW', 'ReadFile', 'GetLastError', 'CloseHandle']) await expect(picture.getByText(n, { exact: true })).toBeVisible();
    await expect(picture.locator('path')).toHaveCount(4);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/sequence-${lang}-${theme}-2-overview.png` });
    expect(await audit(page)).toEqual([]);

    await page.reload();
    await picture.getByText('ReadFile').dblclick();
    await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  });
}

test('APIs are renamed, moved, deleted and brought back', async ({ page }) => {
  const { id, t, toolbar } = await openFunction(page, 'en', 'dark');
  const add = toolbar.getByRole('button', { name: t.add, exact: true });
  for (const n of ['RegisterClassW', 'CreateWindowExW']) {
    await add.click();
    await name(page, n);
  }
  await api(page, 'CreateWindowExW').dblclick();
  await name(page, 'CreateWindowExA');
  const names = (d: any) => d.functions[0].sequence.apis.map((a: any) => a.name);
  await expectSaved(page, id, (d) => expect(names(d)).toEqual(['RegisterClassW', 'CreateWindowExA']));

  // Farther than the frame was: it grows.
  const box = (await api(page, 'CreateWindowExA').boundingBox())!;
  const at = { x: box.x + 60, y: box.y + box.height / 2 };
  await drag(page, at, { x: at.x + 120, y: at.y + 80 });
  await expectSaved(page, id, (d) => expect(d.functions[0].sequence.apis[1].x).toBeGreaterThan(120));
  await expect(page.locator('.react-flow__node-frame')).toHaveCount(1);

  await page.keyboard.press('Delete');
  await expectSaved(page, id, (d) => {
    expect(names(d)).toEqual(['RegisterClassW']);
    expect(d.functions[0].sequence.steps).toEqual([]);
    expect(d.functions[0].name).toBe('WinMain');
  });
  await page.keyboard.press('Control+z');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  // Undoing everything takes the open function away, and leads back to the files.
  while (await toolbar.getByRole('button', { name: 'Undo' }).isEnabled()) await toolbar.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.react-flow__node-frame')).toHaveCount(0);
  await expect(page.getByText('No files yet')).toBeVisible();
});

test('a plain project offers no API order', async ({ page }) => {
  const { id } = await openFunction(page, 'en', 'light');
  await expectSaved(page, id, (d) => expect(d.functions.map((f: any) => f.name)).toEqual(['WinMain']));
  const { project, design } = await (await page.request.get(`/api/projects/${id}`)).json();
  expect(project.kind).toBe('win32');
  const plain = await (await page.request.post('/api/projects/import', { data: { name: 'Plain', design } })).json();
  await page.evaluate((p) => localStorage.setItem('crescode.project', p), plain.project.id);
  await page.reload();
  await fn(page, 'WinMain').click();
  await expect(page.locator('[data-panel]')).toBeVisible();
  await expect(page.getByRole('button', { name: /API order/ })).toHaveCount(0);
});

test('an existing project can be switched to Win32 API', async ({ page }) => {
  await openSample(page, 'Switch');
  await expect(page.getByRole('button', { name: /API order/ })).toHaveCount(0);
  await page.locator('header button[aria-haspopup=menu]').first().click();
  await page.getByRole('menuitem', { name: 'Change name and type' }).click();
  await page.getByRole('radio', { name: /^Win32 API/ }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await fn(page, 'login').getByRole('button', { name: 'Open the API order of login' }).click();
  const add = page.getByRole('toolbar').getByRole('button', { name: 'Add API', exact: true });
  for (const n of ['CreateFileW', 'CloseHandle']) {
    await add.click();
    await name(page, n);
  }
  await page.getByRole('button', { name: 'Back to overview' }).click();
  await expect(fn(page, 'login').locator('[data-sequence]')).toContainText('CloseHandle');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'shots/sequence-switched.png' });
  // The functions below made room.
  const [a, b] = [(await fn(page, 'login').boundingBox())!, (await fn(page, 'verify_token').boundingBox())!];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
});
