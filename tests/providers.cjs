const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
const main = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const ocr = 'https://api.openai.com/v1/chat/completions';
const chart = 'https://chart.invalid/v1/chat/completions';
const secrets = new Map([
  [main, 'synthetic-primary'],
  [ocr, 'synthetic-formula'],
  [chart, 'synthetic-chart'],
]);
(async () => {
  const browser = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  const page = await browser.newPage({ viewport: { width: 1370, height: 835 } });
  page.setDefaultTimeout(16000);
  const requests = [],
    issues = [];
  let fail = false;
  page.on('pageerror', (e) => issues.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.method() === 'GET' && req.url().startsWith(base)) return route.continue();
    if (req.method() !== 'POST') {
      issues.push('unexpected method');
      return route.abort();
    }
    const local = req.url() === base + 'local/chat';
    const item = req.postDataJSON(),
      body = local ? item.body : item,
      target = local ? item.url : req.url();
    const expected = secrets.get(target);
    if (!expected || (local ? item.key !== expected : req.headers().authorization !== 'Bearer ' + expected))
      issues.push('credential destination mismatch');
    if ([...secrets.values()].some((k) => JSON.stringify(body).includes(k))) issues.push('key in body');
    requests.push([target, body.model, body.messages.length]);
    if (fail) return route.fulfill({ status: 403, body: 'synthetic error' });
    const response = target === ocr ? 'x^2+7=16' : target === chart ? 'B' : 'OK';
    return route.fulfill({ json: { choices: [{ message: { content: response }, finish_reason: 'stop' }] } });
  });
  try {
    await page.goto(base);
    await page.click('#api-open');
    assert.equal(await page.inputValue('#translation'), 'gpt-5.4-mini');
    assert.equal(await page.inputValue('#bilingual'), 'gpt-5.4');
    await page.selectOption('#provider', 'qwen');
    await page.fill('#secret', secrets.get(main));
    await page.click('#routing-title');
    await page.selectOption('#formula-provider', 'openai');
    assert.equal(await page.inputValue('#formula'), 'gpt-5.4-mini');
    assert.equal(await page.inputValue('#chart'), 'qwen3-vl-plus');
    await page.click('#probe-formula');
    assert.equal(requests.length, 0);
    await page.fill('#formula-secret', secrets.get(ocr));
    await page.selectOption('#chart-provider', 'custom');
    await page.fill('#chart-secret', 'discard-on-host-change');
    await page.fill('#chart-endpoint', chart);
    assert.equal(await page.inputValue('#chart-secret'), '');
    await page.fill('#chart-secret', secrets.get(chart));
    await page.fill('#chart', 'graph-model');
    await page.click('#probe-formula');
    await page.waitForSelector('#row-formula[data-state=pass]');
    await page.click('#probe-chart');
    await page.waitForSelector('#row-chart[data-state=pass]');
    await page.click('#settings .primary');
    for (const id of ['secret', 'chart-secret', 'formula-secret'])
      assert.equal(await page.inputValue('#' + id), '');
    const call = (role) =>
      page.evaluate(async (role) => {
        const { complete } = await import('./ai.js');
        await complete('test', 'synthetic passage', {
          role,
          images: role === 'fast' ? [] : ['data:image/png;base64,AA=='],
          previous: [{ question: 'old question', answer: 'old answer' }],
        });
      }, role);
    await call('fast');
    await call('formula');
    await call('chart');
    assert.deepEqual(requests, [
      [ocr, 'gpt-5.4-mini', 2],
      [chart, 'graph-model', 2],
      [main, 'qwen-flash', 4],
      [ocr, 'gpt-5.4-mini', 2],
      [chart, 'graph-model', 2],
    ]);
    fail = true;
    await assert.rejects(call('chart'));
    assert.equal(requests.length, 6);
    assert.equal(requests.at(-1)[0], chart);
    await page.click('#api-open');
    assert.equal(await page.inputValue('#chart-provider'), 'custom');
    await page.fill('#chart-secret', secrets.get(chart));
    await page.selectOption('#chart-provider', 'ollama');
    assert.equal(await page.inputValue('#chart-secret'), '');
    await page.click('#forget');
    await page.reload();
    await page.click('#api-open');
    for (const role of ['formula', 'chart'])
      assert.equal(await page.inputValue('#' + role + '-provider'), '');
    const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(
      !stored.includes('synthetic') && !stored.includes('chart.invalid') && !stored.includes('graph-model'),
    );
    assert.deepEqual(issues, []);
    console.log('PASS independent OCR and chart credentials, no fallback or prior turns, no stored keys');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 450));
  process.exitCode = 1;
});
