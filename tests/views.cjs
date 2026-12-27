const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
(async () => {
  const b = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  const issues = [];
  try {
    for (const lang of ['zh', 'en']) {
      const p = await b.newPage({ viewport: { width: 1280, height: 856 } });
      p.setDefaultTimeout(12000);
      p.on('pageerror', (e) => issues.push(e.message));
      p.on('request', (r) => {
        if (r.method() !== 'GET' || !r.url().startsWith(base)) issues.push(r.url());
      });
      p.on('dialog', (d) => {
        issues.push('unexpected dialog');
        return d.dismiss();
      });
      await p.goto(base + '?lang=' + lang + '&demo=1');
      await p.waitForSelector('#sample-follow');
      const shot = async (name) => {
        await p.waitForTimeout(320);
        if (process.env.SHOTS)
          await p.screenshot({ path: process.env.SHOTS + '/' + name + '-' + lang + '.png' });
      };
      await p.click('#readinghistory');
      await p.waitForSelector('#readinghistorymenu .local-item');
      for (const width of [1440, 1280, 1024, 900, 820, 390, 340, 1280]) {
        await p.setViewportSize({ width, height: 856 });
        await p.waitForTimeout(320);
        const v = await p.evaluate(() =>
          ['#readinghistorymenu', '#academic-original', '#bilingualtoggle', '#academic-translation-only'].map(
            (s) => document.querySelector(s).getBoundingClientRect().toJSON(),
          ),
        );
        assert(v[0].left >= 0 && v[0].right <= width && v[0].bottom <= 856);
        await p.locator('#readinghistorymenu .local-item button').first().click({ trial: true });
        assert.equal(v[1].top, v[2].top);
        assert.equal(v[2].top, v[3].top);
      }
      await p.keyboard.press('Escape');
      await p.click('#guidetab');
      await p.waitForSelector('#guidecontent .guide-section');
      await shot('guide');
      await p.locator('.guide-refs button').nth(1).click();
      await p.waitForFunction(() => document.querySelector('#pageno').innerText.startsWith('2 /'));
      await p.locator('.guide-refs button').first().click();
      await p.waitForFunction(() => document.querySelector('#pageno').innerText.startsWith('1 /'));
      await p.click('#bilingualtoggle');
      await p.waitForSelector('.flow-translation.ready');
      await shot('dual');
      await p.click('#academic-translation-only');
      await p.waitForSelector('body.academic-translation-only');
      await shot('single');
      console.log(lang, (await p.innerText('#bilingualview')).slice(0, 148));
      assert(
        !(await p.locator('.flow-block:has(.flow-translation.ready) .bilingual-source').first().isVisible()),
      );
      await p.locator('#bilingualview').evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await p.waitForSelector('.flow-page.ready[data-page="2"] .flow-translation.ready');
      await p.waitForFunction(() => document.querySelector('#bilingualpageno').innerText.startsWith('2 /'));
      await p.click('#academic-original');
      await p.waitForSelector('#pages');
      await p.click('#api-open');
      await shot('key');
      await p.close();
    }
    assert.deepEqual(issues, []);
    console.log('PASS viewport clamping, grouped controls, bilingual demo, guide links and no model calls');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 380));
  process.exitCode = 1;
});
