import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type Look = { theme?: 'dark' | 'light'; lang?: 'ja' | 'en' };

export async function openProject(page: Page, request: APIRequestContext, name: string, look: Look = {}) {
  const project = await (await request.post('/api/projects', { data: { name } })).json();
  await page.goto('/favicon.svg');
  await page.evaluate(
    ([id, theme, lang]) => {
      localStorage.setItem('crescode.project', id);
      localStorage.setItem('crescode.theme', theme);
      localStorage.setItem('crescode.lang', lang);
    },
    [project.id, look.theme ?? 'dark', look.lang ?? 'en'],
  );
  await page.goto('/');
  await expect(page.locator('.react-flow')).toBeVisible();
  return project as { id: string };
}

export const file = (page: Page, name: string) => page.locator('.react-flow__node-file', { hasText: name });
export const fn = (page: Page, name: string) =>
  page.locator('.react-flow__node-function').filter({ has: page.getByText(name, { exact: true }) });

/** The button on a box that shows and changes the status, in either language. */
export const STATUS_BUTTON = /^(Change status|状態を変更)/;

export async function center(page: Page, target: ReturnType<typeof fn>, dx = 0, dy = 0) {
  const b = (await target.boundingBox())!;
  return { x: b.x + b.width / 2 + dx, y: b.y + b.height / 2 + dy };
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

/** Drags from the right-hand port of one box onto the body of another. */
export async function link(page: Page, from: string, to: string) {
  const b = (await fn(page, from).boundingBox())!;
  await drag(page, { x: b.x + b.width, y: b.y + b.height / 2 }, await center(page, fn(page, to), 20));
}

export const FILES: Record<string, string[]> = {
  'api/auth.py': ['login', 'verify_token', 'logout', 'refresh_session'],
  'db/users.py': ['find_user', 'save_user', 'touch_last_login'],
  'core/crypto.py': ['hash_password', 'compare_hash', 'sign_token'],
};
export const CALLS = [
  ['login', 'find_user'], ['login', 'compare_hash'], ['login', 'sign_token'],
  ['login', 'touch_last_login'], ['verify_token', 'find_user'], ['refresh_session', 'verify_token'],
  ['refresh_session', 'sign_token'], ['logout', 'verify_token'], ['save_user', 'hash_password'],
  ['touch_last_login', 'save_user'],
];

/** Mouse for everything, keyboard for names only. */
export async function buildSample(page: Page, addFile: string, addFunction: string) {
  const toolbar = page.getByRole('toolbar');
  for (const [name, functions] of Object.entries(FILES)) {
    await toolbar.getByRole('button', { name: addFile, exact: true }).click();
    await expect(page.locator('.react-flow__node-file input')).toBeFocused();
    await page.keyboard.type(name);
    for (const f of functions) {
      await toolbar.getByRole('button', { name: addFunction, exact: true }).click();
      await expect(page.locator('.react-flow__node-function input')).toBeFocused();
      await page.keyboard.type(f);
    }
  }
  await page.mouse.click(300, 850);
  await expect(page.locator('.react-flow__node input')).toHaveCount(0);
  await page.waitForTimeout(400); // fit animation
  for (const [a, b] of CALLS) await link(page, a, b);
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
}

export async function expectSaved(page: Page, id: string, check: (design: any) => void) {
  await expect(async () => {
    const body = await (await page.request.get(`/api/projects/${id}`)).json();
    check(body.design);
  }).toPass({ timeout: 5000 });
}

const uid = () => crypto.randomUUID();
const STATUS: Record<string, string> = {
  login: 'done', logout: 'done', find_user: 'done', hash_password: 'done',
  verify_token: 'in_progress', save_user: 'in_progress', sign_token: 'on_hold',
};

function sampleDesign() {
  const ids: Record<string, string> = {};
  const at = [[0, 0], [336, 84], [672, 22]];
  const files = Object.keys(FILES).map((name, i) => ({
    id: uid(), name, x: at[i][0], y: at[i][1], width: 232, height: 60 + FILES[name].length * 44 - 8,
  }));
  const functions = files.flatMap((f) =>
    FILES[f.name].map((name, i) => ({
      id: (ids[name] = uid()), fileId: f.id, name, status: STATUS[name] ?? 'todo', x: 12, y: 48 + i * 44,
      role: '', returns: '', notes: '', params: [], apis: [], checklist: [], updatedAt: '2026-01-01T00:00:00.000Z',
    })));
  const calls = CALLS.map(([a, b]) => ({ id: uid(), sourceId: ids[a], targetId: ids[b] }));
  return { files, functions, calls };
}

export async function openSample(page: Page, name: string, look = {}) {
  const p = await openProject(page, page.request, name, look);
  await page.request.put(`/api/projects/${p.id}/design`, { data: { revision: 0, design: sampleDesign() } });
  await page.reload();
  await expect(page.locator('.react-flow__edge')).toHaveCount(10);
  await page.waitForTimeout(400);
  await expect(page.locator('.react-flow__viewport')).toHaveAttribute('style', /scale\(1\)/);
  return p;
}
export const saved = (d: any, name: string) => d.functions.find((f: any) => f.name === name);

/** Text that is cut off, spills out of its box, or has less than 4.5:1 contrast. */
export const audit = (page: Page) => page.evaluate(() => {
  const luminance = (c: number[]) => {
    const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
  const problems: string[] = [];
  for (const e of document.querySelectorAll<HTMLElement>('body *')) {
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!own || !e.offsetWidth || e.closest(':disabled')) continue;
    const style = getComputedStyle(e);
    // Very long names end in an ellipsis on purpose and keep the full text in a tooltip.
    const shortened = e.title !== '' && e.textContent!.length > 60;
    if (!shortened && style.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) problems.push(`clipped: ${e.textContent}`);
    let back: HTMLElement | null = e;
    while (back && (parse(getComputedStyle(back).backgroundColor)[3] ?? 1) === 0) back = back.parentElement;
    const [a, b] = [parse(style.color), parse(getComputedStyle(back ?? document.body).backgroundColor)]
      .map((c) => luminance(c.slice(0, 3))).sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 4.5) problems.push(`contrast ${ratio.toFixed(2)}: ${e.textContent}`);
  }
  return problems;
});
