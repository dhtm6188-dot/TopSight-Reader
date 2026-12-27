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
      const spacing = await p.locator('#sample-chat').evaluate((sample) => {
        const css = (q) => getComputedStyle(sample.querySelector(q));
        const body = css('.ai-section-body');
        return [
          getComputedStyle(sample).padding,
          css('.bubble.user').padding,
          css('.bubble.user').marginBottom,
          css('.bubble.ai').padding,
          body.fontSize,
          Math.round(parseFloat(body.lineHeight) * 3),
          body.marginTop,
          css('.ai-section-body p').marginBottom,
          css('.ai-section-body p:last-child').marginBottom,
          css('.ai-section-body p:last-child').textAlignLast,
        ];
      });
      assert.deepEqual(spacing, ['0px', '6px 12px', '10px', '0px', '16px', 80, '4px', '6px', '0px', 'auto']);
      await p.click('#readinghistory');
      await p.waitForSelector('#readinghistorymenu .local-item');
      for (const width of [1440, 1280, 1024, 900, 820, 390, 340, 1280]) {
        await p.setViewportSize({ width, height: 856 });
        await p.waitForTimeout(320);
        assert(await p.locator('#chatlog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
        const rect = await p.locator('#readinghistorymenu').boundingBox();
        assert(rect.x >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= 856);
        await p.locator('#readinghistorymenu .local-item button').first().click({ trial: true });
        for (const id of ['#academic-original', '#bilingualtoggle', '#academic-translation-only'])
          assert(await p.isHidden(id));
      }
      await p.keyboard.press('Escape');
      await p.click('#guidetab');
      await p.waitForSelector('#guidecontent .guide-section');
      await shot('guide');
      await p.locator('.guide-refs button').nth(1).click();
      await p.waitForFunction(() => document.querySelector('#pageno').innerText.startsWith('2 /'));
      await p.locator('.guide-refs button').first().click();
      await p.waitForFunction(() => document.querySelector('#pageno').innerText.startsWith('1 /'));
      await p.waitForSelector('#pages');
      await p.click('#api-open');
      assert.equal(await p.locator('.probe').count(), 6);
      assert.equal(await p.locator('#row-bilingual').count(), 0);
      await shot('key');
      await p.close();
    }
    assert.deepEqual(issues, []);
    console.log('PASS viewport clamping, original PDF, demo, guide links and no model calls');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 380));
  process.exitCode = 1;
});
