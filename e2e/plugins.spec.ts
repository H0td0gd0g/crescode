import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { zip } from '../frontend/src/lib/zip';
import { audit, expectSaved, fn, openProject, openSample, saved, STATUS_BUTTON } from './helpers';

test.describe.configure({ mode: 'default' }); // one after another: they share the plugin list

const dist = (id: string) => `../plugins/dist/${id}.zip`;
const clear = async (page: Page) => {
  for (const p of await (await page.request.get('/api/plugins')).json()) {
    await page.request.delete(`/api/plugins/${p.manifest.id}`);
  }
};
test.beforeEach(({ page }) => clear(page));
test.afterEach(({ page }) => clear(page));

function pack(manifest: object, words: Record<string, string>, code: string) {
  const all = JSON.stringify({ name: 'Test plugin', description: 'For a test', ...words });
  return Buffer.from(zip([
    { path: 'plugin.json', content: JSON.stringify({ id: 'test', version: '1.0.0', apiVersion: 1, ...manifest }) },
    { path: 'main.js', content: code },
    { path: 'ja.json', content: all },
    { path: 'en.json', content: all },
  ]));
}
const install = (page: Page, data: Buffer) => page.request.post('/api/plugins', { data });
const openMenu = (page: Page) => page.getByRole('button', { name: /^(Export, import and plugins|書き出し、読み込み、プラグイン)$/ }).click();
const choose = async (page: Page, name: string) => {
  await openMenu(page);
  await page.getByRole('menuitem', { name, exact: true }).click();
};
const zipPicker = (page: Page) => page.locator('dialog input[type=file]');

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`plugins look right: ${theme} ${lang}`, async ({ page }) => {
      const ja = lang === 'ja';
      const shot = async (name: string) => {
        await page.waitForTimeout(200);
        await page.screenshot({ path: `shots/plugins-${theme}-${lang}-${name}.png` });
        expect(await audit(page)).toEqual([]);
      };
      await openSample(page, ja ? '認証サービス' : 'Auth service', { theme, lang });
      await choose(page, ja ? 'プラグイン' : 'Plugins');
      await shot('1-empty');
      for (const id of ['skeleton-python', 'next-functions']) {
        await zipPicker(page).setInputFiles(dist(id));
        const add = page.getByRole('button', { name: ja ? '追加' : 'Add', exact: true });
        await expect(add).toBeVisible();
        if (id === 'next-functions') await shot('2-install');
        await add.click();
        await expect(add).toHaveCount(0);
      }
      await expect(page.locator('dialog li')).toHaveCount(2);
      await shot('3-list');
      await page.getByRole('dialog').getByRole('button', { name: ja ? '閉じる' : 'Close' }).click();
      const mark = page.getByRole('button', { name: ja ? '次にやる関数' : 'Next functions' });
      await expect(mark).toContainText(/\d/);
      await fn(page, 'refresh_session').click();
      await expect(page.getByRole('region', { name: ja ? '次にやる関数' : 'Next functions' })).toContainText('verify_token');
      await shot('4-canvas');
      await openMenu(page);
      await shot('5-menu');
    });
  }
}

test('next functions follow the design and can be hidden', async ({ page }) => {
  await install(page, readFileSync(dist('next-functions')));
  await openSample(page, 'Next');
  const marked = () => page.locator('[data-marked] span.font-mono').allInnerTexts().then((t) => t.map((s) => s.trim()).sort());
  // compare_hash calls nothing; touch_last_login waits for save_user, which is in progress.
  await expect.poll(marked).toEqual(['compare_hash']);
  await fn(page, 'save_user').getByRole('button', { name: STATUS_BUTTON }).click();
  await page.getByRole('menuitemradio', { name: 'Done' }).click();
  await expect.poll(marked).toEqual(['compare_hash', 'touch_last_login']);

  const mark = page.getByRole('button', { name: 'Next functions' });
  await mark.click();
  await expect.poll(marked).toEqual([]);
  await page.reload();
  await expect(mark).toHaveAttribute('aria-pressed', 'false');
  await mark.click();
  await expect.poll(marked).toHaveLength(2);

  // Switched off, the plugin leaves nothing behind.
  await choose(page, 'Plugins');
  await page.getByRole('checkbox', { name: 'Use Next functions' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(mark).toHaveCount(0);
  await expect.poll(marked).toEqual([]);
});

test('the exported skeleton is valid Python, whatever the names are', async ({ page }) => {
  await install(page, readFileSync(dist('skeleton-python')));
  const p = await openSample(page, 'Skeleton');
  const { project, design } = await (await page.request.get(`/api/projects/${p.id}`)).json();
  const names = ['class', '2nd step', '保存 する', 'User.save', 'User.save', 'def', 'a"""b', 'x(y)', '***', 'User'];
  const texts = ['ends in "', '"""', 'back\\slash\\', 'two\nlines\r\nthree\rfour', '\\"""', "it's", '名前', '\\N{x}', '', '# x'];
  const types = ['int', 'str | None', 'list[', 'dict[str, list[int]]', 'text or bytes', 'class', 'int = 3', '[int, str]', 'a.b.C', '1x'];
  const params = ['*', '*args', 'a', 'a', '**kw', 'if', '*more', 'self', '**opts'];
  design.functions.forEach((f: any, i: number) => Object.assign(f, {
    name: names[i], role: texts[i], returns: types[i], notes: texts[(i + 3) % 10],
    apis: [{ id: crypto.randomUUID(), name: texts[(i + 1) % 10] }],
    checklist: [{ id: crypto.randomUUID(), text: texts[(i + 2) % 10], done: false }],
    params: params.map((name, j) => ({ id: crypto.randomUUID(), name, type: types[(i + j) % 10], description: texts[(i + j) % 10] })),
  }));
  const saved = await page.request.put(`/api/projects/${p.id}/design`, { data: { revision: project.revision, design } });
  expect(saved.ok()).toBe(true);
  await page.reload();
  const download = page.waitForEvent('download');
  await choose(page, 'Export Python skeleton');
  const file = await download;
  expect(file.suggestedFilename()).toBe('Skeleton.zip');
  const check = `
import ast, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
found = 0
for n in z.namelist():
    exec(compile(z.read(n), n, "exec"), {})
    found += sum(isinstance(x, ast.FunctionDef) for x in ast.walk(ast.parse(z.read(n))))
print(sorted(z.namelist()), found)`;
  const out = execFileSync('python3', ['-W', 'error', '-c', check, await file.path()], { encoding: 'utf8' });
  expect(out.trim()).toBe("['api/auth.py', 'core/crypto.py', 'db/users.py'] 10");
});

test('a plugin cannot reach the network, the app or its storage', async ({ page, baseURL }) => {
  const code = `
    const attempt = async (name, run) => { try { return name + ': ' + ((await run()) ?? 'REACHED'); } catch { return name + ': blocked'; } };
    const socket = (Type, url) => new Promise((ok, no) => { const s = new Type(url); s.onopen = () => ok(); s.onerror = no; });
    crescode.register({ exports: { probe: async () => ({ files: [], message: (await Promise.all([
      attempt('api', async () => { await fetch('${baseURL}/api/projects'); }),
      attempt('api no-cors', async () => { await fetch('${baseURL}/api/projects', { mode: 'no-cors' }); }),
      attempt('import', () => { importScripts('${baseURL}/api/projects'); }),
      attempt('module', async () => { await import('${baseURL}/boot.js'); }),
      attempt('websocket', () => socket(WebSocket, '${baseURL}'.replace('http', 'ws'))),
      attempt('events', () => socket(EventSource, '${baseURL}/api/projects')),
      attempt('database', () => new Promise((ok, no) => { const r = indexedDB.open('x'); r.onsuccess = () => ok(); r.onerror = no; })),
      attempt('page', () => { document.title; }),
      attempt('storage', () => { localStorage.length; }),
    ])).join('\\n') }) } });`;
  await install(page, pack({ exports: [{ id: 'probe', label: 'go' }] }, { go: 'Probe' }, code));
  await openProject(page, page.request, 'Probe');
  // Only what the server answered counts: the browser also reports attempts that it blocks itself.
  const answered: string[] = [];
  page.context().on('response', (r) => {
    const { protocol, pathname } = new URL(r.url());
    // The worker itself is a blob, and the app loads its fonts when text first needs them.
    if (protocol !== 'blob:' && !pathname.endsWith('.woff2')) answered.push(pathname);
  });
  await choose(page, 'Probe');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('storage: blocked');
  await expect(dialog).not.toContainText('REACHED');
  expect((await dialog.innerText()).match(/blocked/g)).toHaveLength(9);
  expect(answered.sort()).toEqual(['/plugin-host.html', '/plugin-host.js']);
});

test('a plugin that never ends or fails is stopped, and the app keeps working', async ({ page }) => {
  const words = { loop: 'Loop', crash: 'Crash', bad: 'Bad path' };
  const exports = Object.keys(words).map((id) => ({ id, label: id }));
  await install(page, pack({ exports }, words, `crescode.register({ exports: {
    loop() { for (;;); }, crash() { throw new Error('x'); }, bad: () => ({ files: [{ path: '../x', content: '' }] }) } })`));
  await openProject(page, page.request, 'Stopped');
  const dialog = page.getByRole('dialog');
  await choose(page, 'Loop');
  await page.getByRole('button', { name: 'Add file' }).first().click(); // not frozen meanwhile
  await expect(page.locator('.react-flow__node-file')).toHaveCount(1);
  await expect(dialog).toContainText('Stopped because it took too long', { timeout: 8000 });
  for (const name of ['Crash', 'Bad path']) {
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await choose(page, name);
    await expect(dialog).toContainText('The plugin had an error');
  }
});

test('a command asks for permission, changes the design and can be undone', async ({ page }) => {
  const manifest = { permissions: ['edit-design'], commands: [{ id: 'all', label: 'all' }, { id: 'break', label: 'break' }, { id: 'slow', label: 'slow' }] };
  const code = `crescode.register({ commands: {
    all: ({ design }) => ({ ...design, functions: design.functions.map((f) => ({ ...f, status: 'done' })) }),
    slow: ({ design }) => new Promise((ok) => setTimeout(() => ok({ files: [], functions: [], calls: [] }), 1500)),
    break: ({ design }) => ({ ...design, files: [] }) } })`;
  const p = await openSample(page, 'Command');
  await choose(page, 'Plugins');
  await zipPicker(page).setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: pack(manifest, { all: 'Finish all', break: 'Break', slow: 'Slow' }, code) });
  await expect(page.getByRole('dialog', { name: 'Add Test plugin?' })).toContainText('Change the design');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  await choose(page, 'Break');
  await expect(page.getByRole('dialog')).toContainText('The plugin had an error');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.react-flow__node-file')).toHaveCount(3);

  // An edit made while the command runs wins over its answer.
  await choose(page, 'Slow');
  await page.getByRole('button', { name: 'Add file' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('the design changed');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.react-flow__node-file')).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo' }).click();

  await choose(page, 'Finish all');
  await expectSaved(page, p.id, (d) => expect(saved(d, 'sign_token').status).toBe('done'));
  await page.keyboard.press('Control+z');
  await expectSaved(page, p.id, (d) => expect(saved(d, 'sign_token').status).toBe('on_hold'));
});

test('files that are not plugins are refused, and removal asks first', async ({ page }) => {
  await install(page, readFileSync(dist('next-functions')));
  await openProject(page, page.request, 'Manage');
  await choose(page, 'Plugins');
  await zipPicker(page).setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') });
  await expect(page.getByRole('dialog', { name: 'Could not add the plugin' })).toContainText('not a plugin file');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Plugins' })).toBeVisible();
  // The same plugin again is an update.
  await zipPicker(page).setInputFiles(dist('next-functions'));
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.locator('dialog li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove Next functions' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await expect(page.getByText('No plugins')).toBeVisible();
});

test('a view keeps what is typed, for each project, and exports it', async ({ page }) => {
  await install(page, pack({ views: [{ id: 'v', label: 'open' }], exports: [{ id: 'e', label: 'save' }] }, { open: 'My list', save: 'Save list' }, `
    crescode.register({
      views: { v: ({ design, values }) => ({ items: ['constructor', 'b'].map((id) => ({
        id, title: id, note: Object.hasOwn(values, id) ? values[id] : 'none',
        fields: [{ key: id, label: 'Version' }], rows: [{ label: 'Functions', value: String(design.functions.length) }] })) }) },
      exports: { e: ({ values }) => ({ files: [{ path: 'list.json', content: JSON.stringify(values) }] }) },
    });`));
  await openSample(page, 'View');
  await choose(page, 'My list');
  const dialog = page.getByRole('dialog', { name: 'My list' });
  const row = dialog.getByRole('button', { name: /^constructor/ });
  await expect(row).toHaveText(/none/);
  await expect(dialog.getByRole('textbox')).toHaveCount(0); // closed at first
  await row.click();
  await expect(dialog.getByRole('textbox', { name: 'Version' })).toHaveValue('');
  await expect(dialog).toContainText('Functions');
  await dialog.getByRole('textbox', { name: 'Version' }).pressSequentially('1.2.3');
  await expect(row).toHaveText(/1\.2\.3/);
  const wait = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save list' }).click();
  expect(JSON.parse(readFileSync((await (await wait).path())!, 'utf8'))).toEqual({ constructor: '1.2.3' });

  // Closing right after the last key loses nothing.
  await dialog.getByRole('textbox', { name: 'Version' }).press('End');
  await page.keyboard.type('45');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await choose(page, 'My list');
  await expect(row).toHaveText(/1\.2\.345/);
  await openSample(page, 'Other');
  await choose(page, 'My list');
  await expect(row).toHaveText(/none/);
});
