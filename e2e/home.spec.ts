import { expect, test } from '@playwright/test';
import { audit, fn, openProject, openSample, STATUS_BUTTON } from './helpers';

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`home looks right: ${theme} ${lang}`, async ({ page }) => {
      const ja = lang === 'ja';
      await openProject(page, page.request, (ja ? '長い名前のプロジェクト' : 'A long project name ').repeat(9), { theme, lang });
      const name = `${ja ? '認証サービス' : 'Auth service'} ${theme}`;
      await openSample(page, name, { theme, lang });
      await page.getByRole('button', { name: ja ? 'プロジェクト一覧を開く' : 'Show all projects' }).click();
      const row = page.locator('tbody tr', { hasText: name }).first();
      await expect(row).toContainText('4/10');
      await expect(row).toContainText('40%');
      await row.hover();
      await page.waitForTimeout(200);
      await page.screenshot({ path: `shots/home-${theme}-${lang}.png` });
      expect(await audit(page)).toEqual([]);
    });
  }
}

test('home opens, creates, renames and deletes projects', async ({ page, request }) => {
  await openProject(page, request, 'Home-other');
  await openSample(page, 'Home-main');
  const home = page.getByRole('button', { name: 'Show all projects' });
  const row = (name: string) => page.locator('tbody tr', { hasText: name });

  // Totals include an edit made a moment ago.
  await fn(page, 'compare_hash').getByRole('button', { name: STATUS_BUTTON }).click();
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await home.click();
  await expect(row('Home-main')).toContainText('5/10');
  await expect(page).toHaveTitle('Crescode');

  // Keys must not edit the design that is out of sight.
  await page.keyboard.press('Control+z');
  await expect(row('Home-main')).toContainText('5/10');

  await row('Home-other').click();
  await expect(page.locator('.react-flow')).toBeVisible();
  await expect(page).toHaveTitle('Home-other');
  await home.click();
  await row('Home-main').getByRole('button', { name: 'Rename' }).click();
  await page.keyboard.type('Home-renamed');
  await page.keyboard.press('Enter');
  await expect(row('Home-renamed')).toContainText('5/10');

  // Deleting another project stays here; deleting the open one does too.
  for (const name of ['Home-renamed', 'Home-other']) {
    await row(name).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(row(name)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  }

  await page.getByRole('button', { name: 'New project' }).click();
  await page.keyboard.type('Home-new');
  await page.keyboard.press('Enter');
  await expect(page.locator('.react-flow')).toBeVisible();
  await page.reload();
  await expect(page).toHaveTitle('Home-new');
  await expect(page.locator('.react-flow')).toBeVisible();
});

test('importing from home opens the new project', async ({ page, request }) => {
  await openProject(page, request, 'Home-import');
  await page.getByRole('button', { name: 'Show all projects' }).click();
  const text = JSON.stringify({ format: 'crescode-design', schemaVersion: 1, name: 'Home-imported', design: { files: [], functions: [], calls: [] } });
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page).toHaveTitle('Home-imported');
  await expect(page.locator('.react-flow')).toBeVisible();
});

test('settings saved under the former name carry over', async ({ page, request }) => {
  const project = await (await request.post('/api/projects', { data: { name: 'Carried' } })).json();
  await page.goto('/favicon.svg');
  await page.evaluate((id) => {
    localStorage.setItem('mona.theme', 'light');
    localStorage.setItem('mona.lang', 'ja');
    localStorage.setItem('mona.project', id);
  }, project.id);
  await page.goto('/');
  await expect(page).toHaveTitle('Carried');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
});
