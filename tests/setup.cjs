// Exercise provider isolation and the feature probes without spending credits.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
const key = 'synthetic-reader-secret';
const fromPaper = 'Two groups of students read the same article';
const seen = [],
  issues = [];
(async () => {
  const browser = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => issues.push(e.message));
  p.setDefaultTimeout(10000);
  let allow = false;
  p.on('dialog', (d) => (allow ? d.accept() : d.dismiss()));
  await p.route('**/*', async (route) => {
    const req = route.request();
    if (req.method() === 'GET' && req.url().startsWith(base)) return route.continue();
    const local = req.url() === base + 'local/chat';
    const item = req.postDataJSON(),
      body = local ? item.body : item;
    const dest = local ? item.url : req.url();
    if (
      ![
        'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
        'https://reader.invalid/v1/chat/completions',
      ].includes(dest)
    )
      issues.push('wrong origin');
    assert.equal(local ? item.key : req.headers().authorization, local ? key : 'Bearer ' + key);
    assert(!JSON.stringify(body).includes(key));
    seen.push(body);
    const prompt = body.messages[0].content;
    let value = 'OK';
    if (prompt.includes('arithmetic')) value = '42';
    if (prompt.includes('translation only')) value = 'There are 37 students.';
    if (prompt.includes('supporting excerpt ID'))
      value = JSON.stringify({
        sections: [{ heading: 'Study', body: '37 students', source_ids: ['S3'] }],
      });
    if (prompt.includes('Transcribe this equation')) value = 'x^{2}+7=16';
    if (prompt.includes('tallest bar')) value = 'B';
    if (body.model === 'wrong-result') value = 'I cannot see an image.';
    if (body.model === 'overdue')
      return route.fulfill({
        status: 400,
        json: { error: { code: 'Arrearage', message: 'Private provider diagnostic' } },
      });
    if (body.model === 'deny')
      return route.fulfill({ status: 401, body: 'Private provider diagnostic ' + key });
    if (body.model === 'echo-test') value = key;
    if (body.stream) {
      const delta = (content) => 'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n';
      return route.fulfill({
        contentType: 'text/event-stream',
        body: delta(value.slice(0, 5)) + delta(value.slice(5)) + 'data: [DONE]\n\n',
      });
    }
    return route.fulfill({ json: { choices: [{ message: { content: value }, finish_reason: 'stop' }] } });
  });
  try {
    await p.goto(base);
    await p.click('#demo');
    await p.waitForSelector('#sample-follow');
    await p.click('#api-open');
    assert.equal(await p.inputValue('#provider'), 'openai');
    await p.fill('#secret', key);
    await p.selectOption('#provider', 'qwen');
    assert.equal(await p.inputValue('#secret'), '');
    assert.equal(await p.inputValue('#formula'), 'qwen3-vl-plus');
    await p.fill('#secret', key);
    await p.click('#check-all');
    assert.equal(seen.length, 0);
    allow = true;
    await p.click('#check-all');
    await p.waitForSelector('#row-chart[data-state=pass]');
    assert.equal(await p.locator('.probe[data-state=pass]').count(), 6);
    assert.deepEqual(
      seen.map((x) => x.model),
      ['qwen-flash', 'qwen-plus', 'qwen-plus', 'qwen-plus', 'qwen3-vl-plus', 'qwen3-vl-plus'],
    );
    assert(!JSON.stringify(seen).includes(fromPaper));
    assert(!JSON.stringify(seen).includes('Reading beyond'));
    for (const item of seen) {
      assert.equal(item.messages.length, 2);
      if (item.model === 'qwen3-vl-plus')
        assert(item.messages[1].content[1].image_url.url.startsWith('data:image/png;base64,'));
      else assert.equal(typeof item.messages[1].content, 'string');
    }
    await p.fill('#formula', 'wrong-result');
    assert.equal(await p.locator('.probe[data-state=pass]').count(), 0);
    await p.click('#probe-formula');
    await p.waitForSelector('#row-formula[data-state=mismatch]');
    await p.fill('#chart', 'qwen-plus');
    assert(await p.isDisabled('#probe-chart'));
    await p.fill('#fast', 'deny');
    await p.click('#check-all');
    await p.waitForSelector('#row-quick[data-state=error]');
    assert.equal(seen.length, 8);
    assert(!(await p.innerText('body')).includes('Private provider diagnostic'));
    await p.fill('#fast', 'overdue');
    await p.click('#check-all');
    await p.waitForSelector('#api-status:has-text("billing"),#api-status:has-text("欠费")');
    assert(!(await p.innerText('body')).includes('Private provider diagnostic'));
    await p.fill('#fast', 'echo-test');
    await p.click('#api-test');
    await p.waitForSelector('#row-quick[data-state=error]');
    assert(!(await p.innerText('body')).includes(key));
    await p.selectOption('#provider', 'ollama');
    assert.equal(await p.inputValue('#secret'), '');
    assert(await p.isHidden('#secret'));
    await p.selectOption('#provider', 'custom');
    await p.fill('#secret', key);
    await p.fill('#endpoint', 'https://reader.invalid/v1');
    assert.equal(await p.inputValue('#secret'), '');
    await p.fill('#secret', key);
    await p.fill('#fast', 'chat-only');
    await p.fill('#translation', 'translate-only');
    await p.fill('#deep', 'long-only');
    await p.click('#settings .primary');
    assert.equal(await p.inputValue('#secret'), '');
    const storage = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(!storage.includes(key) && !storage.includes('reader.invalid') && !storage.includes('chat-only'));
    await p.evaluate(async () => {
      const { complete } = await import('./ai.js');
      await complete('Translate', 'Test text', { role: 'translation' });
      await complete('Write a guide', 'Test text', { mode: 'deep' });
      for (const [input, opts] of [
        ['image', { images: ['data:image/png;base64,AA=='] }],
        ['synthetic-reader-secret', {}],
      ]) {
        let blocked = false;
        try {
          await complete('Test', input, opts);
        } catch {
          blocked = true;
        }
        if (!blocked) throw Error('missing preflight check');
      }
    });
    assert.equal(seen.length, 12);
    assert.deepEqual(
      seen.slice(-2).map((x) => x.model),
      ['translate-only', 'long-only'],
    );
    await p.reload();
    await p.click('#api-open');
    assert.equal(await p.inputValue('#secret'), '');
    assert.equal(await p.inputValue('#endpoint'), '');
    assert.deepEqual(issues, []);
    console.log(
      'PASS preset selection, consent, six sample checks, wrong answer, rejected key, split response, model routing, no paper or secret persistence',
    );
  } catch (e) {
    console.log('probe status', await p.locator('#api-status').innerText(), issues);
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 1200));
  process.exitCode = 1;
});
