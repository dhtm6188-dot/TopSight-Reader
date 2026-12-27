const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
(async () => {
  const b = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  const p = await b.newPage({ viewport: { width: 1280, height: 856 } });
  const problems = [],
    sent = [];
  let confirm = false,
    permissionCount = 0;
  p.setDefaultTimeout(12000);
  p.on('dialog', (d) => {
    permissionCount++;
    return confirm ? d.accept() : d.dismiss();
  });
  p.on('pageerror', (e) => problems.push(e.message));
  await p.route('**/*', async (r) => {
    const req = r.request();
    if (req.url().startsWith(base) && req.method() === 'GET') return r.continue();
    if (![base + 'local/chat', 'https://translation.invalid/v1/chat/completions'].includes(req.url())) {
      problems.push('unexpected request');
      return r.abort();
    }
    const data = req.postDataJSON(),
      body = data.body || data;
    const passages = JSON.parse(body.messages.at(-1).content);
    sent.push(passages);
    const list = passages.map(({ id }) => ({ id: String(id), translation: 'Translated ' + id }));
    if (sent.length === 1) list.shift();
    return r.fulfill({
      json: {
        choices: [{ message: { content: JSON.stringify({ translations: list }) }, finish_reason: 'stop' }],
      },
    });
  });
  try {
    await p.goto(base);
    await p.waitForSelector('#academic-original');
    await p.click('#demo');
    await p.waitForSelector('#sample-follow');
    await p.click('#api-open');
    await p.selectOption('#provider', 'custom');
    await p.fill('#endpoint', 'https://translation.invalid/v1');
    await p.fill('#secret', 'placeholder-only');
    await p.fill('#fast', 'text');
    await p.click('#settings .primary');
    await p.click('#academic-translation-only');
    await p.waitForFunction(() => !document.body.classList.contains('academic-reading'));
    assert.equal(sent.length, 0);
    confirm = true;
    await p.click('#bilingualtoggle');
    await p.waitForSelector('.flow-retry');
    assert((await p.locator('.flow-translation.ready').count()) > 0);
    await p.click('.flow-retry');
    await p.waitForSelector('.flow-retry', { state: 'detached' });
    assert.equal(sent.length, 2);
    assert.equal(sent[1].length, 1);
    assert.equal(sent[1][0].text, sent[0][0].text);
    await p.click('#academic-translation-only');
    await p.click('#bilingualtoggle');
    await p.click('#academic-original');
    await p.click('#academic-translation-only');
    await p.waitForSelector('.flow-translation.ready');
    await p.waitForTimeout(350);
    assert.equal(sent.length, 2);
    assert.equal(permissionCount, 2);
    assert.deepEqual(problems, []);
    console.log('PASS consent, partial response, retry missing only, cached view switching');
  } catch (e) {
    console.log(problems, (await p.innerText('body')).slice(-220));
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 480));
  process.exitCode = 1;
});
