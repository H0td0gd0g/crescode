import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { audit, expectSaved, fn, openSample, saved } from './helpers';

for (const [theme, lang] of [['light', 'ja'], ['dark', 'en']] as const) {
  test(`libraries and their versions: ${theme} ${lang}`, async ({ page }) => {
    const ja = lang === 'ja';
    const title = ja ? 'ライブラリ' : 'Libraries';
    const p = await openSample(page, 'Libraries', { theme, lang });
    const shot = async (name: string) => {
      await page.waitForTimeout(200);
      await page.screenshot({ path: `shots/libraries-${theme}-${lang}-${name}.png` });
      expect(await audit(page)).toEqual([]);
    };
    const open = () => page.getByRole('toolbar').getByRole('button', { name: title }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await open();
    await shot('1-none');
    await page.keyboard.press('Escape');

    const section = page.locator('[data-panel]').getByRole('region', { name: title });
    const version = section.getByRole('textbox', { name: ja ? 'バージョン' : 'Version' });
    await fn(page, 'hash_password').click();
    await section.getByRole('button', { name: ja ? '追加' : 'Add', exact: true }).click();
    await page.keyboard.type('bcrypt.hashpw');
    await version.click();
    await page.keyboard.type('4.2.0');
    await shot('2-panel');

    // The second function gets the version by itself, and one undo takes the whole name back.
    await fn(page, 'compare_hash').click();
    await section.getByRole('button', { name: ja ? '追加' : 'Add', exact: true }).click();
    await page.keyboard.type('bcrypt.checkpw');
    await page.keyboard.press('Tab');
    await expect(version).toHaveValue('4.2.0');

    await open();
    const row = dialog.getByRole('button', { name: /^bcrypt/ });
    await expect(row).toHaveText(/4\.2\.0/);
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    const before = await row.boundingBox();
    await row.click();
    await expect(dialog.getByRole('textbox')).toBeVisible();
    expect(await row.boundingBox()).toEqual(before); // nothing jumps
    await expect(dialog).toContainText('compare_hash (core/crypto.py)');
    await dialog.getByRole('textbox').fill('');
    await dialog.getByRole('textbox').pressSequentially('4.3 b');
    await expect(dialog.getByRole('textbox')).toHaveValue('4.3 b');
    await dialog.getByRole('textbox').fill('4.3.0');
    await shot('3-list');
    const wait = page.waitForEvent('download');
    await dialog.getByRole('button', { name: ja ? 'JSONを書き出す' : 'Export JSON' }).click();
    expect(JSON.parse(readFileSync((await (await wait).path())!, 'utf8'))).toEqual({
      project: 'Libraries',
      libraries: [{ name: 'bcrypt', version: '4.3.0', usedBy: ['core/crypto.py: hash_password', 'core/crypto.py: compare_hash'] }],
    });
    await page.keyboard.press('Escape');
    await expect(version).toHaveValue('4.3.0');
    await expectSaved(page, p.id, (d) => {
      for (const name of ['hash_password', 'compare_hash']) expect(saved(d, name).apis[0].version).toBe('4.3.0');
    });
    await page.locator('.react-flow__pane').click({ position: { x: 20, y: 500 } });
    await page.keyboard.press('Control+z');
    await expectSaved(page, p.id, (d) => expect(saved(d, 'hash_password').apis[0].version).toBe('4.2.0'));
  });
}

test('a click around the list closes it and does nothing else', async ({ page }) => {
  await openSample(page, 'Outside');
  await fn(page, 'login').click();
  const section = page.locator('[data-panel]').getByRole('region', { name: 'Libraries' });
  await section.getByRole('button', { name: 'Add', exact: true }).click();
  await page.keyboard.type('bcrypt');
  const open = () => page.getByRole('toolbar').getByRole('button', { name: 'Libraries' }).click();
  const dialog = page.getByRole('dialog', { name: 'Libraries' });
  await open();
  await dialog.getByRole('button', { name: /^bcrypt/ }).click();
  const field = dialog.getByRole('textbox');
  await field.fill('4.2.0');
  await dialog.getByRole('heading').click();
  await expect(dialog).toBeVisible();

  // Selecting the text and letting go outside keeps it open.
  const box = (await field.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(100, box.y + 10, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();

  await page.mouse.click(100, 700);
  await expect(dialog).toHaveCount(0);
  await expect(section.getByRole('textbox', { name: 'Version' })).toHaveValue('4.2.0'); // login is still selected

  await page.getByRole('button', { name: 'Export, import and plugins' }).click();
  await page.getByRole('menuitem', { name: 'Plugins' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.click(100, 700);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the icon on a box shows the libraries and opens the panel at them', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 }); // low enough for the panel to scroll
  const p = await openSample(page, 'Icon');
  const { project, design } = await (await page.request.get(`/api/projects/${p.id}`)).json();
  for (const name of ['login', 'sign_token']) saved(design, name).apis = [{ id: crypto.randomUUID(), name: `${name}.lib`, version: '1.0' }];
  await page.request.put(`/api/projects/${p.id}/design`, { data: { revision: project.revision, design } });
  await page.reload();
  await page.waitForTimeout(400); // the design is fitted to the screen
  const popup = page.getByRole('dialog');
  const row = page.locator('[data-panel]').getByRole('region', { name: 'Libraries' }).getByRole('textbox').first();
  // sign_token is on the right, where the panel would cover it, so the canvas moves.
  for (const name of ['sign_token', 'login']) {
    const icon = fn(page, name).getByRole('button', { name: /^Libraries used by/ });
    const start = (await icon.boundingBox())!;
    await page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
    await expect(popup).toContainText(`${name}.lib`);
    await expect(row).toHaveValue(`${name}.lib`);
    await expect(row).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'shots/libraries-icon-' + name + '.png' });
    const [a, b] = [(await icon.boundingBox())!, (await popup.boundingBox())!];
    if (name === 'sign_token') expect(a.x).toBeLessThan(start.x - 50);
    expect(Math.abs(a.x - b.x)).toBeLessThan(3);
    expect(Math.abs(a.y + a.height + 4 - b.y)).toBeLessThan(3);
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(row).toBeVisible(); // the panel stays
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Fit to screen' }).click();
    await page.waitForTimeout(400);
  }
});
