const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const url = process.env.READER_URL || 'http://127.0.0.1:18746/',
  out = process.env.READER_TEST_OUTPUT;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const open = async () => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    p.on('request', (r) => {
      if (!r.url().startsWith(url) || r.method() !== 'GET') errors.push(r.url());
    });
    await p.addInitScript(() => localStorage.setItem('topsight.reader.language', 'zh'));
    await p.goto(url);
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    return p;
  };
  const p = await open();
  try {
    for (const [width, left, right] of [
      [1440, 864, 566],
      [1280, 768, 502],
      [1024, 614, 400],
      [390, 390, 390],
    ]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(330);
      const metrics = await p.evaluate(() =>
        ['.reader-head', '.docbar', '.document-side', '.chat-side', '.composer'].map((sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return [Math.round(r.width), Math.round(r.height)];
        }),
      );
      assert.deepEqual(metrics, [
        [width, 64],
        [left, width === 390 ? 94 : 64],
        [left, width === 390 ? 458 : 836],
        [right, width === 390 ? 378 : 836],
        [right, 106],
      ]);
      console.log('layout', width, metrics);
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(320);
    await p.click('#demo');
    await p.waitForSelector('.pagewrap[data-page="2"] .textLayer span');
    await p.click('#readertheme');
    await p.waitForTimeout(100);
    if (out) await p.screenshot({ path: out + '/dark.png' });
    await p.click('#readertheme');
    const divider = await p.locator('#splitter').boundingBox();
    await p.mouse.move(divider.x + 4, 420);
    await p.mouse.down();
    await p.mouse.move(divider.x - 92, 420, { steps: 4 });
    await p.mouse.up();
    assert((await p.locator('.document-side').boundingBox()).width < 830);
    await p.dblclick('#splitter');
    await p.waitForTimeout(300);
    await p.click('#zoomout');
    await p.waitForTimeout(420);
    const first = p.locator('.textLayer span').filter({ hasText: 'The means coincide' }).first();
    const last = p.locator('.textLayer span').filter({ hasText: 'What the chart' }).first();
    await p.evaluate(() => {
      const viewer = document.querySelector('#viewer'),
        page = document.querySelector('.pagewrap[data-page="2"]');
      viewer.scrollTop = page.offsetTop - viewer.clientHeight * 0.56;
    });
    await p.waitForTimeout(300);
    const a = await first.boundingBox(),
      z = await last.boundingBox();
    console.log('cross page', a.y, z.y);
    await p.mouse.move(a.x + 3, a.y + a.height * 0.45);
    await p.mouse.down();
    await p.mouse.move(z.x + z.width * 0.9, z.y + z.height * 0.55, { steps: 18 });
    await p.mouse.up();
    await p.click('[data-act=highlight]');
    await p.waitForTimeout(200);
    assert.equal(await p.locator('.pagewrap:has(.annotationLayer .mark)').count(), 2);
    if (out) await p.screenshot({ path: out + '/cross-page.png' });
    const [download] = await Promise.all([p.waitForEvent('download'), p.click('#export')]);
    if (out) await download.saveAs(out + '/cross-page.pdf');
    await p.locator('.word-download-ready button').click();
    await p.waitForTimeout(500);
    const other = await open();
    await other.click('#readinghistory');
    await other.click('#readinghistorymenu .local-item button');
    await other.waitForSelector('.mark');
    await p.click('#undo');
    await p.waitForTimeout(300);
    await other.click('#library-open');
    await other.waitForSelector('#books .local-item');
    await other.click('#library [data-close]');
    await other.evaluate(() => {
      document.querySelector('#viewer').scrollTop = 0;
    });
    await other.waitForTimeout(800);
    const data = await p.evaluate(async () => {
      const db = await import('./storage.js');
      return (await db.list())[0];
    });
    assert.equal(data.annotations.length, 0);
    assert(data.versions.length > 0);
    await other.close();
    await p.click('#library-open');
    await p.click('#books button:has-text("历史")');
    await p.click('#books button:has-text("恢复")');
    await p.waitForSelector('.mark');
    await p.click('#library-open');
    await p.click('#books button:has-text("移除")');
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    await p.click('#library-open');
    await p.waitForSelector('#books:has-text("打开文档后")');
    assert.deepEqual(errors, []);
    console.log('OK split, zoom, cross-page PDF, history, removal');
  } catch (e) {
    console.log(errors, (await p.innerText('body')).slice(-260));
    if (out) await p.screenshot({ path: out + '/cross-error.png' });
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 600));
  process.exitCode = 1;
});
