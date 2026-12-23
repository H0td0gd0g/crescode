import { expect, test, type Page } from '@playwright/test';
import { audit, center, drag, expectSaved, file, fn, openProject, openSample } from './helpers';

/** Drags from the bottom port of one box onto the body of another. */
async function next(page: Page, from: string, to: string) {
  const at = await center(page, fn(page, from));
  await page.mouse.move(at.x, at.y);
  const b = (await fn(page, from).boundingBox())!;
  await drag(page, { x: at.x, y: b.y + b.height }, await center(page, fn(page, to), 30));
}
/** Drags from the bottom port to an empty spot, which adds a function, and names it. */
async function grow(page: Page, from: string, name: string) {
  const at = await center(page, fn(page, from));
  await drag(page, { x: at.x, y: at.y + 18 }, { x: at.x + 150, y: at.y + 45 });
  await expect(page.locator('.react-flow__node-function input')).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(fn(page, name)).toBeVisible();
}
const names = (d: any) =>
  d.steps.map((s: any) => [s.sourceId, s.targetId].map((id) => d.functions.find((f: any) => f.id === id).name).join('>'));

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`the order inside a file is drawn by mouse: ${theme} ${lang}`, async ({ page }) => {
      const p = await openSample(page, 'Steps', { theme, lang });
      const shot = async (name: string) => {
        await page.waitForTimeout(400);
        await page.screenshot({ path: `shots/steps-${theme}-${lang}-${name}.png` });
        expect(await audit(page)).toEqual([]);
      };
      await next(page, 'login', 'verify_token');
      await next(page, 'login', 'logout');
      await next(page, 'verify_token', 'refresh_session');
      await next(page, 'logout', 'refresh_session');
      await expectSaved(page, p.id, (d) => {
        expect(names(d)).toEqual(['login>verify_token', 'login>logout', 'verify_token>refresh_session', 'logout>refresh_session']);
        expect(d.calls).toHaveLength(10);
      });
      await page.mouse.move(300, 850);
      await shot('1-drawn');
      await fn(page, 'logout').click();
      await shot('2-selected');
    });
  }
}

for (const lang of ['ja', 'en'] as const) {
  test(`a flow with branches is made by dragging alone: ${lang}`, async ({ page }) => {
    const p = await openProject(page, page.request, 'Drags', { theme: 'light', lang });
    await page.getByRole('toolbar').getByRole('button').first().click();
    await page.keyboard.type('entry.c');
    await page.getByRole('toolbar').getByRole('button').nth(1).click();
    await page.keyboard.type('go');
    await page.keyboard.press('Enter');
    // A click, or a slip of the mouse, adds nothing.
    const go = await center(page, fn(page, 'go'), 0, 18);
    await page.mouse.click(go.x, go.y);
    await drag(page, go, { x: go.x + 8, y: go.y + 8 });
    await expect(page.locator('.react-flow__node-function')).toHaveCount(1);
    await grow(page, 'go', 'check_input');
    await grow(page, 'check_input', 'read_file');
    await expect(page.locator('.branch-mark')).toHaveCount(0);
    await grow(page, 'check_input', 'show_error');
    await grow(page, 'read_file', 'close');
    await expect(page.locator('.branch-mark')).toHaveCount(1);
    await expectSaved(page, p.id, (d) =>
      expect(names(d)).toEqual(['go>check_input', 'check_input>read_file', 'check_input>show_error', 'read_file>close']));
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: lang === 'ja' ? '閉じる' : 'Close', exact: true }).click();
    await page.mouse.move(300, 850);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `shots/steps-drag-${lang}.png` });
    expect(await audit(page)).toEqual([]);
    // One undo takes back the function together with its arrow and its name.
    await page.keyboard.press('Control+z');
    await expect(fn(page, 'close')).toHaveCount(0);
    await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  });
}

test('a frame keeps the size the user gave it when functions are added', async ({ page }) => {
  await openSample(page, 'Resize', { theme: 'light', lang: 'ja' });
  const frame = file(page, 'api/auth.py');
  const corner = (await frame.boundingBox())!;
  const from = { x: corner.x + corner.width - 4, y: corner.y + corner.height - 4 };
  await drag(page, from, { x: from.x + 60, y: from.y + 240 });
  const large = (await frame.boundingBox())!;
  expect(large.height).toBeGreaterThan(corner.height + 200);
  let count = 0;
  for (const after of ['login', 'login', 'logout']) {
    await grow(page, after, `after_${count++}`);
    const now = (await frame.boundingBox())!;
    expect(now.width).toBeGreaterThanOrEqual(large.width);
    expect(now.height).toBeGreaterThanOrEqual(large.height);
  }
});

test('branches of different length join on one line', async ({ page }) => {
  await openSample(page, 'Join', { theme: 'light', lang: 'ja' });
  await next(page, 'find_user', 'save_user');
  await next(page, 'find_user', 'touch_last_login');
  await grow(page, 'save_user', 'check');
  await grow(page, 'check', 'finish');
  await next(page, 'touch_last_login', 'finish');
  await page.getByRole('button', { name: '閉じる', exact: true }).click();
  await page.getByRole('button', { name: '自動整列' }).click();
  await page.mouse.move(300, 850);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'shots/steps-join.png' });
  const y = async (name: string) => (await fn(page, name).boundingBox())!.y;
  expect(await y('save_user')).toBeCloseTo(await y('touch_last_login'), 0);
});

test('a step can be added in the panel, undone, and deleted', async ({ page }) => {
  const p = await openSample(page, 'Steps');
  const panel = page.locator('[data-panel]');
  const list = panel.getByRole('region', { name: 'Runs next' });
  await fn(page, 'find_user').click();
  const add = list.getByRole('combobox', { name: 'Add what runs next' });
  await expect(add.locator('option:not([disabled])')).toHaveText(['save_user', 'touch_last_login']); // only this file
  await add.selectOption({ label: 'touch_last_login' });
  await expect(list.getByRole('listitem')).toHaveText([/touch_last_login/]);
  await expectSaved(page, p.id, (d) => expect(names(d)).toEqual(['find_user>touch_last_login']));
  await page.keyboard.press('Control+z');
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.react-flow__edge')).toHaveCount(11);
  await page.locator('.react-flow__edge-next').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Delete');
  await expectSaved(page, p.id, (d) => {
    expect(d.steps).toEqual([]);
    expect(d.functions).toHaveLength(10);
  });
});

test('nothing happens when a step is dropped on a function of another file', async ({ page }) => {
  await openSample(page, 'Steps');
  await next(page, 'login', 'find_user');
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
});
