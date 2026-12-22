import { expect, test } from '@playwright/test';
import { buildSample, center, drag, expectSaved, file, fn, link, openProject } from './helpers';

for (const theme of ['dark', 'light'] as const) {
  for (const lang of ['ja', 'en'] as const) {
    test(`builds the sample by mouse: ${theme} ${lang}`, async ({ page, request }) => {
      const external: string[] = [];
      const errors: string[] = [];
      page.on('request', (r) => {
        if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url())) external.push(r.url());
      });
      // Chromium asks for favicon.ico only on the bare SVG that openProject visits.
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.location().url.endsWith('/favicon.ico') && errors.push(`${m.text()} ${m.location().url}`));
      page.on('pageerror', (e) => errors.push(String(e)));
      const p = await openProject(page, request, lang === 'ja' ? '認証サービス' : 'Auth service', { theme, lang });
      const shot = (n: string) => page.screenshot({ path: `shots/stage1-${theme}-${lang}-${n}.png` });
      await shot('1-empty');
      const [addFile, addFunction, arrange] = lang === 'ja'
        ? ['ファイルを追加', '関数を追加', '自動整列'] : ['Add file', 'Add function', 'Auto-arrange'];
      await buildSample(page, addFile, addFunction);
      await page.getByRole('button', { name: arrange }).click();
      await page.waitForTimeout(500);
      await fn(page, 'login').click();
      await page.mouse.move(5, 500);
      await shot('2-canvas');
      await expectSaved(page, p.id, (d) => {
        expect([d.files.length, d.functions.length, d.calls.length]).toEqual([3, 10, 10]);
      });

      const clipped = () => page.evaluate(() =>
        [...document.querySelectorAll('header *, [role=toolbar] *, [role=menu] *, dialog *')]
          .filter((e) => e.children.length === 0 && e.textContent && (e as HTMLElement).offsetWidth)
          // Very long names end in an ellipsis on purpose and keep the full text in a tooltip.
          .filter((e) => !((e as HTMLElement).title && e.textContent!.length > 60))
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
          .map((e) => e.textContent));
      expect(await clipped()).toEqual([]);
      await page.locator('header button[aria-haspopup=menu]').first().click();
      await shot('3-project-menu');
      expect(await clipped()).toEqual([]);
      await page.getByRole('menuitem').last().click();
      await shot('4-delete-dialog');
      expect(await clipped()).toEqual([]);
      await page.getByRole('dialog').getByRole('button').first().click();
      await fn(page, 'verify_token').click({ button: 'right' });
      await shot('5-context-menu');
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('drag, reparent, snap back, undo, redo, delete', async ({ page, request }) => {
  const p = await openProject(page, request, 'Ops');
  const bar = page.getByRole('toolbar');
  for (const [f, g] of [['one.py', 'alpha'], ['two.py', 'beta']]) {
    await bar.getByRole('button', { name: 'Add file' }).click();
    await page.keyboard.type(f);
    await page.keyboard.press('Enter');
    await bar.getByRole('button', { name: 'Add function' }).click();
    await page.keyboard.type(g);
    await page.keyboard.press('Enter');
  }
  await link(page, 'alpha', 'beta');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  // Dropped on empty canvas: returns home.
  const home = await fn(page, 'alpha').boundingBox();
  await drag(page, await center(page, fn(page, 'alpha')), { x: 300, y: 780 });
  await expect.poll(async () => (await fn(page, 'alpha').boundingBox())!.x).toBeCloseTo(home!.x, 0);

  // Dropped on the other file: moves in, arrow kept.
  await drag(page, await center(page, fn(page, 'alpha')), await center(page, fn(page, 'beta'), 0, 12));
  await expectSaved(page, p.id, (d) => {
    const two = d.files.find((f: any) => f.name === 'two.py').id;
    expect(d.functions.map((f: any) => f.fileId)).toEqual([two, two]);
    expect(d.calls).toHaveLength(1);
  });
  await bar.getByRole('button', { name: 'Undo' }).click();
  await expectSaved(page, p.id, (d) => expect(new Set(d.functions.map((f: any) => f.fileId)).size).toBe(2));
  await bar.getByRole('button', { name: 'Redo' }).click();
  await expectSaved(page, p.id, (d) => expect(new Set(d.functions.map((f: any) => f.fileId)).size).toBe(1));

  // Moving a file carries its functions.
  const before = (await fn(page, 'beta').boundingBox())!;
  const head = (await file(page, 'two.py').boundingBox())!;
  await drag(page, { x: head.x + 100, y: head.y + 16 }, { x: head.x + 200, y: head.y + 116 });
  await expect.poll(async () => Math.round((await fn(page, 'beta').boundingBox())!.x - before.x)).toBeGreaterThan(80);

  // Rename by double click; Escape cancels.
  await fn(page, 'beta').dblclick();
  await page.keyboard.type('nope');
  await page.keyboard.press('Escape');
  await expect(fn(page, 'beta')).toBeVisible();

  // Delete a file: its functions and arrows go too, in one undo step.
  await file(page, 'two.py').click({ position: { x: 60, y: 16 } });
  await bar.getByRole('button', { name: 'Delete selection' }).click();
  await expect(page.locator('.react-flow__node-function')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  // Delete an arrow from its context menu.
  const onArrow = await page.locator('.react-flow__edge-interaction').evaluate((path: SVGPathElement) => {
    const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
    return { x: p.x, y: p.y };
  });
  await page.mouse.click(onArrow.x, onArrow.y, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);

  // Double click on empty canvas adds a file. Recursion: port to port on one box.
  await page.mouse.dblclick(250, 700);
  await expect(page.locator('.react-flow__node-file')).toHaveCount(3);
  await page.keyboard.press('Enter');
  const b = (await fn(page, 'alpha').boundingBox())!;
  await drag(page, { x: b.x + b.width, y: b.y + b.height / 2 }, { x: b.x + 1, y: b.y + b.height / 2 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
});

test('projects: create, rename, switch, delete with confirmation', async ({ page, request }) => {
  await openProject(page, request, 'First-X');
  const opener = page.locator('header button[aria-haspopup=menu]').first();
  await opener.click();
  await page.getByRole('menuitem', { name: 'New project' }).click();
  await page.keyboard.type('Second-X');
  await page.keyboard.press('Enter');
  await expect(opener).toContainText('Second-X');
  await opener.click();
  await page.getByRole('menuitem', { name: 'Rename project' }).click();
  await page.keyboard.type('Renamed-X');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(opener).toContainText('Renamed-X');
  await opener.click();
  await page.getByRole('menuitemradio', { name: 'First-X' }).click();
  await expect(opener).toContainText('First-X');
  await opener.click();
  await page.getByRole('menuitem', { name: 'Delete project' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(opener).toContainText('First-X');
  await opener.click();
  await page.getByRole('menuitem', { name: 'Delete project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(opener).not.toContainText('First-X');
});

test('save conflicts and outages are shown, never overwritten', async ({ page, request }) => {
  const p = await openProject(page, request, 'Conflict');
  const add = page.getByRole('toolbar').getByRole('button', { name: 'Add file' });
  await page.route('**/design', (r) => r.abort());
  await add.click();
  await page.keyboard.type('mine.py');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText("Couldn't save");
  await page.screenshot({ path: 'shots/stage1-save-failed.png' });
  await page.unroute('**/design');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const other = { id: crypto.randomUUID(), name: 'theirs.py', x: 0, y: 0, width: 232, height: 96 };
  const saved = await request.put(`/api/projects/${p.id}/design`, {
    data: { revision: 1, design: { files: [other], functions: [], calls: [] } },
  });
  expect(saved.ok()).toBe(true);
  await add.click();
  await expect(page.getByRole('alert')).toContainText('Changed in another tab');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(file(page, 'theirs.py')).toBeVisible();
  await expect(file(page, 'mine.py')).toHaveCount(0);
});

test('an edit made just before a reload is kept', async ({ page, request }) => {
  await openProject(page, request, 'Reload');
  await page.getByRole('toolbar').getByRole('button', { name: 'Add file' }).click();
  await page.keyboard.type('quick.py');
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(file(page, 'quick.py')).toBeVisible();
});

for (const [locale, scheme, title] of [
  ['ja-JP', 'light', 'ファイルを追加'],
  ['fr-FR', 'dark', 'Add file'],
] as const) {
  test(`first visit follows ${locale} and ${scheme}; choices survive reload without a flash`, async ({ browser }) => {
    const context = await browser.newContext({ locale, colorScheme: scheme });
    const page = await context.newPage();
    // Records theme and language at every animation frame from the very first one.
    await page.addInitScript(() => {
      const seen = ((window as any).seen = new Set<string>());
      const tick = () => {
        const e = document.documentElement;
        if (document.body) seen.add(`${e.dataset.theme} ${e.lang} ${getComputedStyle(document.body).backgroundColor}`);
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.goto('/');
    await expect(page.getByRole('toolbar').getByRole('button', { name: title })).toBeVisible();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', scheme);
    await expect(html).toHaveAttribute('lang', locale === 'ja-JP' ? 'ja' : 'en');

    await page.getByRole('button', { name: locale === 'ja-JP' ? 'EN' : '日本語', exact: true }).click();
    await page.getByRole('button', { name: /^(Switch to|ライトテーマ|ダークテーマ)/ }).click();
    const theme = scheme === 'dark' ? 'light' : 'dark';
    const lang = locale === 'ja-JP' ? 'en' : 'ja';
    await expect(html).toHaveAttribute('lang', lang);
    await page.reload();
    await expect(page.locator('.react-flow')).toBeVisible();
    const seen: string[] = await page.evaluate(() => [...(window as any).seen]);
    expect(seen.filter((s) => !s.startsWith(`${theme} ${lang} `))).toEqual([]);
    expect(seen.filter((s) => !s.includes('rgba(0, 0, 0, 0)'))).toHaveLength(1);
    await context.close();
  });
}

test('the icon and the install manifest are served', async ({ page, request }) => {
  await openProject(page, request, 'Icon');
  await expect(page.locator('header img')).toHaveJSProperty('complete', true);
  expect(await page.locator('header img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.headers()['content-type']).toContain('manifest+json');
  const links = await page.locator('link[rel*=icon]').evaluateAll((l) => l.map((e) => e.getAttribute('href')!));
  for (const path of [...links, ...(await manifest.json()).icons.map((i: { src: string }) => i.src)]) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    expect(response.headers()['content-type'], path).toMatch(/^image\//);
  }
  // Chromium's own check: an empty list means the app can be installed.
  const devtools = await page.context().newCDPSession(page);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
});
