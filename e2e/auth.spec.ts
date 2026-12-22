import { expect, test, type Page } from '@playwright/test';
import { audit, expectSaved, file, openProject } from './helpers';

test.describe.configure({ mode: 'default' }); // the password belongs to the whole app

const PASSWORD = 'correct horse';
let current = PASSWORD;
const enable = async (page: Page) => {
  current = PASSWORD;
  expect((await page.request.post('/api/auth/enable', { data: { password: PASSWORD } })).ok()).toBe(true);
};
test.afterEach(async ({ page }) => {
  await page.request.post('/api/auth/login', { data: { password: current } });
  await page.request.post('/api/auth/disable', { data: { current } });
  expect(await (await page.request.get('/api/auth')).json()).toEqual({ state: 'off' });
});
const menu = (page: Page) => page.getByRole('button', { name: /^(Password settings|パスワードの設定)$/ }).click();
const logIn = async (page: Page, password: string) => {
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.keyboard.press('Enter');
};

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`password screens look right: ${theme} ${lang}`, async ({ page }) => {
      const ja = lang === 'ja';
      const shot = async (name: string) => {
        await page.waitForTimeout(200);
        await page.screenshot({ path: `shots/auth-${theme}-${lang}-${name}.png` });
        expect(await audit(page)).toEqual([]);
      };
      await openProject(page, page.request, 'Look', { theme, lang });
      await enable(page);
      await page.reload();
      await menu(page);
      await shot('1-menu');
      await page.getByRole('menuitem', { name: ja ? 'パスワードを変更' : 'Change password' }).click();
      await shot('2-change');
      await page.keyboard.press('Escape');
      await menu(page);
      await page.getByRole('menuitem', { name: ja ? 'ログアウト' : 'Log out' }).click();
      await expect(page.getByRole('heading', { name: ja ? 'ログイン' : 'Log in' })).toBeVisible();
      await page.locator('input').fill('wrong');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('alert')).toBeVisible();
      await shot('3-login');
      // What a new installation shows.
      await page.route('**/api/auth', (r) => r.fulfill({ json: { state: 'setup' } }));
      await page.reload();
      await expect(page.getByRole('heading', { name: ja ? 'パスワードを使いますか？' : 'Use a password?' })).toBeVisible();
      await shot('4-ask');
      await page.getByRole('button', { name: ja ? 'はい' : 'Yes' }).click();
      await expect(page.locator('input')).toHaveCount(2);
      await shot('5-setup');
      await page.unroute('**/api/auth');
    });
  }
}

test('set, log out, log in, change and switch off', async ({ page }) => {
  await openProject(page, page.request, 'Secret');
  await menu(page);
  await page.getByRole('menuitem', { name: 'Set a password' }).click();
  const save = page.getByRole('button', { name: 'Save' });
  await page.getByLabel('New password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('New password again').fill('correct house');
  await expect(page.getByRole('dialog')).toContainText('different');
  await expect(save).toBeDisabled();
  await page.getByLabel('New password again').fill(PASSWORD);
  await save.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await menu(page);
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page).toHaveTitle('Crescode');
  await expect(page.locator('body')).not.toContainText('Secret');
  expect((await page.request.get('/api/projects')).status()).toBe(401);
  await logIn(page, 'wrong password');
  await expect(page.getByRole('alert')).toHaveText('Wrong password');
  await logIn(page, PASSWORD);
  await expect(page).toHaveTitle('Secret');
  await page.reload();
  await expect(page).toHaveTitle('Secret'); // still logged in

  await menu(page);
  await page.getByRole('menuitem', { name: 'Change password' }).click();
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByLabel('New password', { exact: true }).fill('battery staple');
  await page.getByLabel('New password again').fill('battery staple');
  await save.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  current = 'battery staple';

  await menu(page);
  await page.getByRole('menuitem', { name: 'Stop using a password' }).click();
  await page.getByLabel('Current password').fill(current);
  await page.getByRole('dialog').getByRole('button', { name: 'Stop using a password' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveTitle('Secret'); // no password asked
});

test('the first visit asks whether to use a password', async ({ page }) => {
  await openProject(page, page.request, 'First');
  const firstVisit = async () => {
    await page.route('**/api/auth', (r) => r.fulfill({ json: { state: 'setup' } }));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Use a password?' })).toBeVisible();
    await page.unroute('**/api/auth');
  };
  await firstVisit();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page).toHaveTitle('First');
  await page.reload();
  await expect(page).toHaveTitle('First'); // not asked again
  await menu(page);
  await expect(page.getByRole('menuitem', { name: 'Set a password' })).toBeVisible();

  await firstVisit();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Password again').fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('First');
  current = PASSWORD;
  expect(await (await page.request.get('/api/auth')).json()).toEqual({ state: 'signedIn' });
});

test('work done after being logged out elsewhere is kept and saved', async ({ page }) => {
  const p = await openProject(page, page.request, 'Kept');
  await enable(page);
  await page.route('**/info', (r) => r.abort()); // so that the save is the first to notice
  await page.context().clearCookies();
  await page.getByRole('toolbar').getByRole('button', { name: 'Add file' }).click();
  await page.keyboard.type('mine.py');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.locator('h1').click();
  await page.keyboard.press('Control+z'); // must not touch the design out of sight
  await logIn(page, PASSWORD);
  await expect(file(page, 'mine.py')).toBeVisible();
  await expectSaved(page, p.id, (d) => expect(d.files.map((f: any) => f.name)).toEqual(['mine.py']));
});
