// Protect selected-text translation and guide citations while full-page modes are paused.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
(async () => {
  const b = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 840 }, locale: 'zh-CN' });
    p.setDefaultTimeout(12000);
    let allow = false,
      errors = [],
      requests = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => (allow ? d.accept() : d.dismiss()));
    await p.route('**/*', async (r) => {
      const req = r.request();
      if (req.method() === 'GET' && req.url().startsWith(base)) return r.continue();
      if (![base + 'local/chat', 'https://translation.invalid/v1/chat/completions'].includes(req.url())) {
        errors.push('unexpected request');
        return r.abort();
      }
      const data = req.postDataJSON();
      const body = data.body || data;
      requests.push(body);
      const excerpts = JSON.parse(body.messages.at(-1).content);
      if (requests.length > 1)
        return r.fulfill({ json: { choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] } });
      const ref = excerpts.find((e) => e.page === 2);
      const reply = {
        sections: [
          {
            heading: 'Evidence',
            body: 'Check the example.',
            source_ids: [ref.id],
            page: 99,
            quote: 'invented quote',
          },
          { heading: 'Limits', body: 'Unknown.', source_ids: ['S9999'] },
        ],
      };
      return r.fulfill({
        json: { choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }] },
      });
    });
    await p.goto(base);
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    assert.equal(await p.locator('html').getAttribute('lang'), 'en');
    await p.click('#nav-toggle');
    await p.click('#demo');
    await p.waitForSelector('#sample-follow');
    assert(await p.isHidden('#main-links'));
    await p.setViewportSize({ width: 1400, height: 840 });
    await p.click('#api-open');
    await p.selectOption('#provider', 'custom');
    await p.fill('#endpoint', 'https://translation.invalid/v1');
    await p.fill('#secret', 'placeholder-only');
    await p.fill('#fast', 'text');
    await p.fill('#deep', 'guide-model');
    await p.click('#settings .primary');
    assert(await p.isVisible('#livetranslatetoggle'));
    await p.click('#guidetab');
    await p.click('#guideaction');
    assert.equal(requests.length, 0);
    allow = true;
    await p.click('#guideaction');
    await p.waitForSelector('.unlinked-source');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].model, 'guide-model');
    assert.equal(await p.locator('.guide-refs button').count(), 1);
    await p.locator('.guide-refs button').click();
    await p.waitForFunction(() => document.querySelector('#pageno').innerText.startsWith('2 /'));
    assert(!(await p.innerText('#guidecontent')).includes('invented quote'));
    allow = false;
    await p.click('.guide-again');
    assert.equal(requests.length, 1);
    allow = true;
    await p.click('.guide-again');
    await p.waitForSelector('.guide-scope:has-text("Kept the saved guide")');
    assert.equal(await p.locator('.guide-refs button').count(), 1);
    assert.equal(requests.length, 2);
    const stats = await p.evaluate(async () => {
      const { sampleGuide, samplePages, guideSources } = await import('./guide.js');
      const data = Array.from({ length: 54 }, (_, i) => ({
        page: i + 1,
        lines: [
          'Journal',
          String(i + 1),
          i === 48 ? 'References' : '',
          i >= 48
            ? 'Citation number ' + i
            : 'Abstract. We study education effects. '.repeat(34) + 'The main result is 15.2%.',
          'Downloaded from https://example.org/reader',
          'Footer',
        ].filter(Boolean),
      }));
      const src = sampleGuide(data);
      const text = src.map((x) => x.text).join('');
      return [
        text.length <= 30000,
        /15.2%/.test(text),
        !/Journal|Citation|Downloaded|Footer/.test(text),
        samplePages(400).at(-1),
        src.some((x) => x.page === 48),
        guideSources({ page: 1, quote: 'The main result is 152%.' }, src).length,
      ];
    });
    assert.deepEqual(stats, [true, true, true, 400, true, 0]);
    assert.deepEqual(errors, []);
    console.log(
      'PASS English default, mobile menu, no extra requests, excerpt sampling and source navigation',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 420));
  process.exitCode = 1;
});
