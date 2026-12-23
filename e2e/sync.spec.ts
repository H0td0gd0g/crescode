import { expect, test, type Page } from '@playwright/test';
import { expectSaved, fn, openSample, saved, STATUS_BUTTON } from './helpers';

/** What an editor extension does. */
async function setStatus(page: Page, projectId: string, name: string, status: string) {
  const { design } = await (await page.request.get(`/api/projects/${projectId}`)).json();
  const response = await page.request.patch(`/api/projects/${projectId}/functions/${saved(design, name).id}`, { data: { status } });
  expect(response.ok()).toBe(true);
}
const statusOf = (page: Page, name: string) => fn(page, name).getByRole('button', { name: STATUS_BUTTON });
const rename = async (page: Page, from: string, to: string) => {
  await fn(page, from).getByText(from).dblclick();
  await page.keyboard.type(to);
  await page.keyboard.press('Enter');
};

test('a status set in an editor shows up, and undo keeps it', async ({ page }) => {
  const p = await openSample(page, 'Sync');
  await rename(page, 'login', 'sign_in');
  await expectSaved(page, p.id, (d) => expect(saved(d, 'sign_in')).toBeTruthy());
  await setStatus(page, p.id, 'compare_hash', 'done');
  await expect(statusOf(page, 'compare_hash')).toHaveAccessibleName(/Done/);
  await expect(page.locator('header')).toContainText('5/10');
  await page.keyboard.press('Control+z');
  await expect(fn(page, 'login')).toBeVisible();
  await expect(statusOf(page, 'compare_hash')).toHaveAccessibleName(/Done/);
  await expectSaved(page, p.id, (d) => {
    expect(saved(d, 'login')).toBeTruthy();
    expect(saved(d, 'compare_hash').status).toBe('done');
  });
});

test('editing here while an editor sets a status loses neither', async ({ page }) => {
  const p = await openSample(page, 'Sync-both');
  // Holds the browser back from noticing, so that its save runs into the conflict.
  await page.route('**/info', (route) => route.abort());
  await setStatus(page, p.id, 'compare_hash', 'done');
  const conflict = page.waitForResponse((r) => r.status() === 409);
  await rename(page, 'login', 'sign_in');
  await conflict;
  await expectSaved(page, p.id, (d) => {
    expect(saved(d, 'sign_in')).toBeTruthy();
    expect(saved(d, 'compare_hash').status).toBe('done');
  });
  await expect(page.locator('header')).toContainText('Saved');
  await expect(statusOf(page, 'compare_hash')).toHaveAccessibleName(/Done/);
});

test('an edit in another tab shows up', async ({ page, context }) => {
  await openSample(page, 'Sync-tabs');
  const other = await context.newPage();
  await other.goto('/');
  await rename(other, 'login', 'sign_in');
  await page.bringToFront();
  await expect(fn(page, 'sign_in')).toBeVisible();
});
