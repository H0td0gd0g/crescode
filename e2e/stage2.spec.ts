import { expect, test } from '@playwright/test';
import { audit, center, drag, expectSaved, file, fn, openSample, saved, STATUS_BUTTON } from './helpers';

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`panel looks right: ${theme} ${lang}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()));
      await openSample(page, lang === 'ja' ? '認証サービス' : 'Auth service', { theme, lang });
      const shot = async (n: string) => {
        await page.mouse.move(700, 880);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `shots/stage2-${theme}-${lang}-${n}.png` });
        expect(await audit(page)).toEqual([]);
      };
      const ja = lang === 'ja';
      await fn(page, 'verify_token').click({ position: { x: 90, y: 18 } });
      const panel = page.locator('aside');
      await shot('1-panel-empty');
      await panel.locator('textarea').first().fill(ja ? 'アクセストークンを検証し、利用者を返す' : 'Checks an access token and returns its user');
      const add = panel.getByRole('button', { name: ja ? '追加' : 'Add', exact: true });
      await add.nth(0).click();
      await page.keyboard.type('token');
      await page.keyboard.press('Tab');
      await page.keyboard.type('str');
      await page.keyboard.press('Tab');
      await page.keyboard.type(ja ? 'Bearerを除いた文字列' : 'Without the Bearer prefix');
      await panel.getByRole('textbox', { name: ja ? '戻り値' : 'Returns' }).fill('User | None');
      await add.nth(1).click();
      await page.keyboard.type('jwt.decode');
      await add.nth(2).click();
      await page.keyboard.type(ja ? '期限切れの処理' : 'Handle expiry');
      await page.keyboard.press('Enter');
      await page.keyboard.type(ja ? 'テストを書く' : 'Write tests');
      await panel.getByRole('checkbox').first().check();
      await shot('2-panel-filled');
      await file(page, 'db/users.py').click({ position: { x: 80, y: 16 } });
      await shot('3-file-panel');
      await fn(page, 'sign_token').getByRole('button', { name: STATUS_BUTTON }).click();
      await shot('4-status-menu');
      await page.keyboard.press('Escape');
      // Our own tooltips would end up behind the next box.
      await expect(page.locator('.react-flow__node [data-tip]')).toHaveCount(0);
      await expect(fn(page, 'verify_token').locator('button').last()).toHaveAttribute('title', ja ? 'ライブラリ' : 'Libraries');
      await fn(page, 'verify_token').locator('button').last().click();
      await expect(page.getByRole('dialog')).toContainText('jwt.decode');
      await shot('5-libraries');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(fn(page, 'sign_token').locator('button')).toHaveCount(1); // no icon without libraries
      expect(errors).toEqual([]);
    });
  }
}

test('details are saved, and typing undoes field by field', async ({ page }) => {
  const p = await openSample(page, 'Details');
  await fn(page, 'login').click();
  const panel = page.locator('aside');
  await panel.getByRole('textbox', { name: 'Purpose' }).pressSequentially('Signs in');
  await panel.getByRole('textbox', { name: 'Notes' }).pressSequentially('Rate limit');
  await panel.getByRole('button', { name: 'Add', exact: true }).nth(2).click();
  await page.keyboard.type('one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await panel.getByRole('checkbox', { name: 'one' }).check();
  await panel.getByRole('radio', { name: 'On hold' }).click();
  await expectSaved(page, p.id, (d) => {
    const f = saved(d, 'login');
    expect(f).toMatchObject({ role: 'Signs in', notes: 'Rate limit', status: 'on_hold' });
    expect(f.checklist.map((c: any) => [c.text, c.done])).toEqual([['one', true], ['two', false]]);
    expect(f.updatedAt > '2026-01-02').toBe(true);
    expect(saved(d, 'logout').updatedAt).toBe('2026-01-01T00:00:00.000Z');
  });
  await page.reload();
  await fn(page, 'login').click();
  await expect(panel.getByRole('textbox', { name: 'Purpose' })).toHaveValue('Signs in');

  const undo = page.getByRole('button', { name: 'Undo' });
  await panel.getByRole('textbox', { name: 'Purpose' }).pressSequentially(' users');
  await panel.getByRole('textbox', { name: 'Notes' }).pressSequentially('!');
  await undo.click();
  await expect(panel.getByRole('textbox', { name: 'Notes' })).toHaveValue('Rate limit');
  await expect(panel.getByRole('textbox', { name: 'Purpose' })).toHaveValue(/users/);
  await undo.click();
  await expect(panel.getByRole('textbox', { name: 'Purpose' })).toHaveValue('Signs in');
  await expect(undo).toBeDisabled();

  // Renaming here updates the canvas; a blank name is refused.
  const name = panel.getByRole('textbox', { name: 'Function name' });
  await name.fill('sign_in');
  await name.press('Enter');
  await expect(fn(page, 'sign_in')).toBeVisible();
  await name.fill('  ');
  await name.press('Enter');
  await expect(name).toHaveValue('sign_in');
  // Delete inside the panel never deletes the function.
  await panel.getByRole('radio', { name: 'Done' }).click();
  await page.keyboard.press('Delete');
  await expect(fn(page, 'sign_in')).toBeVisible();
});

test('status changes from the box and the context menu update every total', async ({ page }) => {
  const p = await openSample(page, 'Progress');
  const header = page.locator('header');
  await expect(header).toContainText('4/10');
  await expect(header).toContainText('40%');
  await expect(file(page, 'db/users.py')).toContainText('33%');
  await fn(page, 'save_user').getByRole('button', { name: STATUS_BUTTON }).click();
  await expect(page.locator('aside')).toHaveCount(0); // the icon does not select the box
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await expect(header).toContainText('5/10');
  await expect(file(page, 'db/users.py')).toContainText('67%');
  await fn(page, 'touch_last_login').click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await expect(file(page, 'db/users.py')).toContainText('100%');
  await expect(header).toContainText('60%');
  await expectSaved(page, p.id, (d) => expect(saved(d, 'touch_last_login').status).toBe('done'));
  await page.keyboard.press('Control+z');
  await expect(header).toContainText('50%');
});

test('the panel never slides under a double click or a drag', async ({ page }) => {
  await openSample(page, 'Covered');
  // Put core/crypto.py under the area the panel will take.
  const head = (await file(page, 'core/crypto.py').boundingBox())!;
  await drag(page, { x: head.x + 60, y: head.y + 16 }, { x: 1230, y: head.y + 16 });
  await expect(page.locator('aside')).toBeVisible();
  await page.mouse.click(300, 850);
  await expect(page.locator('aside')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fit to screen' }).hover();
  const box = (await file(page, 'core/crypto.py').boundingBox())!;
  if (box.x + box.width < 1200) {
    await drag(page, { x: box.x + 60, y: box.y + 16 }, { x: 1230, y: box.y + 16 });
    await page.mouse.click(300, 850);
  }
  const c = await center(page, fn(page, 'compare_hash'));
  await page.mouse.dblclick(c.x, c.y);
  await expect(page.locator('.react-flow__node-function input')).toBeFocused();
  await expect(page.locator('aside')).toBeVisible();
  await expect.poll(async () => {
    // While renaming, the name is an input rather than text.
    const b = (await page.locator('.react-flow__node-function.selected').boundingBox())!;
    return b.x + b.width;
  }).toBeLessThan(1100);
});

test('shift-drag selects several items, which are deleted as one undo step', async ({ page }) => {
  const p = await openSample(page, 'Several');
  const box = (await file(page, 'api/auth.py').boundingBox())!;
  await page.keyboard.down('Shift');
  await drag(page, { x: box.x - 40, y: box.y - 40 }, { x: box.x + box.width + 20, y: box.y + box.height + 20 });
  await page.keyboard.up('Shift');
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(5);
  await expect(page.locator('aside')).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete selection' }).click();
  await expectSaved(page, p.id, (d) => expect([d.files.length, d.functions.length]).toEqual([2, 6]));
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
});
