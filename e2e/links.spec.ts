import { expect, test } from '@playwright/test';
import { audit, expectSaved, file, fn, openProject, openSample, saved } from './helpers';

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`connections look right: ${theme} ${lang}`, async ({ page }) => {
      await openSample(page, 'Links', { theme, lang });
      const shot = async (name: string) => {
        await page.waitForTimeout(400);
        await page.screenshot({ path: `shots/links-${theme}-${lang}-${name}.png` });
        expect(await audit(page)).toEqual([]);
      };
      await fn(page, 'find_user').hover();
      await shot('1-hover');
      await fn(page, 'verify_token').click();
      await shot('2-selected');
    });
  }
}

test('a function brings out everything it leads to and everything that leads to it', async ({ page }) => {
  await openSample(page, 'Chain');
  const linked = async () => (await page.locator('[data-linked] span.font-mono').allInnerTexts()).map((s) => s.trim()).sort();
  await fn(page, 'login').click();
  await expect.poll(linked).toEqual(['compare_hash', 'find_user', 'hash_password', 'login', 'save_user', 'sign_token', 'touch_last_login']);
  await expect(page.locator('.direct-call')).toHaveCount(4);
  await expect(page.locator('.further-call')).toHaveCount(2); // touch_last_login > save_user > hash_password
  await expect(page.locator('.dimmed-call')).toHaveCount(4);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/links-chain.png' });

  // From the far end, only the way back: not the other functions that login calls.
  await fn(page, 'hash_password').click();
  await expect.poll(linked).toEqual(['hash_password', 'login', 'save_user', 'touch_last_login']);
  await page.keyboard.press('Escape');
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 700 } });
  await page.locator('.react-flow__pane').hover({ position: { x: 20, y: 720 } });
  await expect(page.locator('[data-linked], .dimmed-call')).toHaveCount(0);
});

test('the panel lists, follows, adds and removes connections', async ({ page }) => {
  const p = await openSample(page, 'Links');
  const panel = page.locator('[data-panel]');
  const calls = panel.getByRole('region', { name: 'Calls', exact: true });
  const callers = panel.getByRole('region', { name: 'Called by', exact: true });
  const names = (d: any) => {
    const name = (id: string) => d.functions.find((f: any) => f.id === id).name;
    return d.calls.map((c: any) => `${name(c.sourceId)}>${name(c.targetId)}`);
  };

  await fn(page, 'verify_token').click();
  await expect(calls.getByRole('listitem')).toHaveText([/find_user/]);
  await expect(callers.getByRole('listitem')).toHaveText([/refresh_session/, /logout/]);
  await expect(page.locator('[data-linked]')).toHaveCount(4); // itself and its three neighbours
  await expect(page.locator('.dimmed-call')).toHaveCount(7);

  await calls.getByRole('button', { name: /^find_user/ }).click();
  await expect(panel.getByLabel('Function name')).toHaveValue('find_user');
  await expect(callers.getByRole('listitem')).toHaveText([/login/, /verify_token/]);

  await calls.getByRole('combobox').selectOption({ label: 'save_user' });
  await callers.getByRole('combobox').selectOption({ label: 'logout' });
  await expect(page.locator('.react-flow__edge')).toHaveCount(12);
  await callers.getByRole('button', { name: 'Remove the connection to login' }).click();
  await expectSaved(page, p.id, (d) => {
    expect(names(d)).toEqual(expect.arrayContaining(['find_user>save_user', 'logout>find_user']));
    expect(names(d)).not.toContain('login>find_user');
    expect(d.calls).toHaveLength(11);
  });
  await page.keyboard.press('Control+z');
  await expect(callers.getByRole('listitem')).toHaveCount(3);

  // A function outside the view is brought into it.
  await page.getByRole('button', { name: 'Zoom in' }).click({ clickCount: 5, delay: 200 });
  await page.waitForTimeout(400);
  await calls.getByRole('button', { name: /^save_user/ }).click();
  await calls.getByRole('button', { name: /^hash_password/ }).click();
  await expect(fn(page, 'hash_password')).toBeInViewport({ ratio: 1 });
});

test('undo and redo work right after choosing from a list, with either redo key', async ({ page }) => {
  await openSample(page, 'Keys');
  const arrows = page.locator('.react-flow__edge');
  await fn(page, 'find_user').click();
  await page.locator('[data-panel]').getByRole('combobox', { name: 'Add a function it calls' }).selectOption({ label: 'save_user' });
  await page.locator('[data-panel]').getByRole('combobox', { name: 'Add a function it calls' }).focus();
  await expect(arrows).toHaveCount(11);
  for (const redo of ['Control+Shift+z', 'Control+y']) {
    await page.keyboard.press('Control+z');
    await expect(arrows).toHaveCount(10);
    await page.keyboard.press(redo);
    await expect(arrows).toHaveCount(11);
  }
  await page.keyboard.press('Delete'); // means nothing in a list
  await expect(fn(page, 'find_user')).toBeVisible();
});

test('a hint explains how to connect until the first arrow', async ({ page }) => {
  const p = await openProject(page, page.request, 'Hint');
  const hint = page.getByText('To connect functions');
  const toolbar = page.getByRole('toolbar');
  await toolbar.getByRole('button', { name: 'Add file' }).click();
  await page.keyboard.type('a.py');
  for (const name of ['one', 'two']) {
    await expect(hint).toHaveCount(0);
    await toolbar.getByRole('button', { name: 'Add function' }).click();
    await page.keyboard.type(name);
  }
  await page.keyboard.press('Enter');
  await expect(file(page, 'a.py')).toBeVisible();
  await expect(hint).toBeVisible();
  await page.screenshot({ path: 'shots/links-hint.png' });
  await page.locator('[data-panel]').getByRole('combobox', { name: 'Add a caller' }).selectOption({ label: 'one' });
  await expect(hint).toHaveCount(0);
  await expectSaved(page, p.id, (d) => expect(d.calls[0].sourceId).toBe(saved(d, 'one').id));
});
