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
    await row.click();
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
