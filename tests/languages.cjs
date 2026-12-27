const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.READER_URL || 'http://127.0.0.1:18746/';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const errors = [],
    calls = [];
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/*', async (r) => {
    const req = r.request();
    if (req.url() === url + 'local/chat' || req.url() === 'https://reader-test.invalid/v1/chat/completions') {
      const body = req.postDataJSON().body || req.postDataJSON(),
        prompt = body.messages[0].content;
      calls.push(prompt);
      let content = 'A range measures the distance between the largest and smallest scores.';
      if (prompt.includes('academic translator')) content = 'The two groups read the same article.';
      if (prompt.includes('学术译者')) content = '两组学生阅读同一篇文章。';
      if (prompt.includes('reading guide'))
        content = JSON.stringify({
          opening: 'Reading guide',
          sections: [
            {
              heading: 'Design',
              body: 'Two groups read one article.',
              page: 1,
              quote: 'Two groups of students',
            },
          ],
          closing: 'Check assignment.',
        });
      return r.fulfill({ json: { choices: [{ message: { content }, finish_reason: 'stop' }] } });
    }
    if (!req.url().startsWith(url) || req.method() !== 'GET') {
      errors.push(req.url());
      return r.abort();
    }
    return r.continue();
  });
  const lang = () => p.locator('html').getAttribute('lang');
  const toggle = () => p.click('#language');
  const en = async () => {
    const text = await p.locator('body').innerText();
    assert.equal(text.replaceAll('中文', '').match(/[\u4e00-\u9fff]+/g), null, text.slice(-340));
  };
  try {
    await p.goto(url);
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    assert.equal(await lang(), 'en');
    await en();
    for (const [width, left, right] of [
      [1440, 864, 566],
      [1280, 768, 502],
      [1024, 614, 400],
      [390, 390, 390],
    ]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(370);
      const metrics = await p.evaluate(() =>
        ['.reader-head', '.docbar', '.chat-side', '.composer'].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return [Math.round(r.width), Math.round(r.height)];
        }),
      );
      assert.deepEqual(metrics, [
        [width, 64],
        [left, width === 390 ? 94 : 64],
        [right, width === 390 ? 378 : 836],
        [right, 106],
      ]);
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(350);
    await p.click('#demo');
    await p.waitForSelector('#sample-follow');
    await en();
    await p.click('#sample-follow');
    await p.waitForSelector('#sample-chat:has-text("We can’t tell")');
    const draft = 'Question · 翻译 · Notes';
    await p.fill('#question', draft);
    await toggle();
    assert.equal(await lang(), 'zh-CN');
    assert.equal(await p.inputValue('#question'), draft);
    await p.waitForSelector('#sample-chat:has-text("还不能")');
    assert.equal((await p.locator('#formulastab').innerText()).trim().split(/\s+/)[0], '公式');
    assert.equal(await p.locator('#modelquick strong').textContent(), '快速模式');
    assert.equal(await p.locator('#formulabox strong').textContent(), '提取公式');
    assert.equal(calls.length, 0);
    await p.reload();
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    assert.equal(await lang(), 'zh-CN');
    await toggle();
    await p.reload();
    await p.waitForFunction(() => typeof document.querySelector('#api-open').onclick === 'function');
    assert.equal(await lang(), 'en');
    await p.click('#demo');
    await p.waitForSelector('#sample-follow');
    await p.click('#api-open');
    await p.selectOption('#provider', 'custom');
    await p.fill('#endpoint', 'https://reader-test.invalid/v1');
    await p.fill('#fast', 'test-model');
    await p.fill('#secret', 'test-session-key');
    await p.selectOption('#translation-target', 'zh');
    await p.click('#settings .primary');
    await p.fill('#question', 'How do the two ranges compare?');
    await p.click('#send');
    await p.waitForSelector('#chatlog:has-text("A range measures")');
    assert(calls[0].includes('research reading assistant'));
    await p.waitForFunction(() => !document.getElementById('send').disabled);
    await p.click('#guidetab');
    await p.click('#guideaction');
    await p.waitForSelector('#guidecontent:has-text("Two groups read")');
    await en();
    await p.click('#chattab');
    await p.click('#livetranslatetoggle');
    const el = p.locator('.textLayer span').filter({ hasText: 'Two groups' }).first();
    await el.scrollIntoViewIfNeeded();
    const a = await el.boundingBox();
    await p.mouse.move(a.x + 1, a.y + 6);
    await p.mouse.down();
    await p.mouse.move(a.x + a.width * 0.75, a.y + 6, { steps: 14 });
    await p.mouse.up();
    await p.waitForSelector('#chatlog:has-text("两组学生")');
    assert(calls.some((t) => t.includes('学术译者')));
    assert.equal(await lang(), 'en');
    assert.deepEqual(errors, []);
    console.log(
      'PASS English default, viewport sizes, English and Chinese demo, input preservation, locale persistence, English AI, separate Chinese translation',
    );
  } catch (e) {
    console.log(errors, (await p.innerText('body')).slice(-450));
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 650));
  process.exitCode = 1;
});
