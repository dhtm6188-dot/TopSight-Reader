// Examine the exact public build. Run against a local artifact or the deployed URL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8765/');
const browserOpts = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

async function main() {
  const browser = await chromium.launch(browserOpts);
  try {
    for (const lang of ['en', 'zh']) {
      const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [],
        requests = [];
      page.setDefaultTimeout(30000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push([r.status(), r.url()]);
      });
      page.on('request', (r) => {
        if (/^https?:/.test(r.url())) requests.push([r.method(), r.url()]);
      });
      const target = new URL(base);
      target.searchParams.set('lang', lang);
      target.searchParams.set('demo', '1');
      const started = Date.now();
      const result = await page.goto(target.href, { timeout: 90000 });
      assert.equal(result.status(), 200);
      await page.waitForSelector('#sample-follow');
      await page.waitForSelector('.textLayer span');
      const opened = Date.now() - started;
      const rev = await page.evaluate(() => document.querySelector('meta[name=source-revision]')?.content);
      if (process.env.GITHUB_SHA) assert.equal(rev, process.env.GITHUB_SHA);
      if (rev) assert((await page.getAttribute('#source-link', 'href')).endsWith('/tree/' + rev));
      assert.equal(await page.getAttribute('html', 'lang'), lang === 'en' ? 'en' : 'zh-CN');
      await page.click('#sample-follow');
      await page.waitForFunction(() => document.getElementById('pageno').textContent.startsWith('2 /'));
      const line = page.locator('.textLayer span').filter({ hasText: 'The table contains' }).first();
      await line.scrollIntoViewIfNeeded();
      const rect = await line.boundingBox(),
        y = rect.y + rect.height / 2;
      await page.mouse.move(rect.x + 1, y);
      await page.mouse.down();
      await page.mouse.move(rect.x + rect.width * 0.6, y, { steps: 15 });
      await page.mouse.up();
      await page.click('[data-act=note]');
      await page.fill('#noteeditorinput', 'Sample note');
      await page.click('#noteeditorsave');
      await page.waitForSelector('#notelist:has-text("Sample note")');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
      const bytes = fs.readFileSync(await download.path());
      assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
      assert(bytes.includes(Buffer.from('/Underline')));
      const reloadTime = Date.now();
      await page.reload({ timeout: 90000 });
      await page.waitForSelector('#sample-follow');
      await page.click('#notestab');
      await page.waitForSelector('#notelist:has-text("Sample note")');
      assert.deepEqual(errors, []);
      assert.deepEqual(
        requests.filter(([method, url]) => method !== 'GET' || !url.startsWith(base.href)),
        [],
      );
      console.log(
        lang,
        rev || 'local',
        opened + 'ms to demo',
        Date.now() - reloadTime + 'ms to restored note',
        bytes.length + ' PDF bytes',
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
