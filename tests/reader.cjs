const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const url = process.env.READER_URL || 'http://127.0.0.1:18746/',
  out = process.env.READER_TEST_OUTPUT;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
  const errors = [],
    requests = [],
    key = 'mock-session-only',
    endpoint = 'https://local-test.invalid/v1';
  async function page(ctx) {
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('dialog', (d) => d.accept());
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error('ERROR', e.stack.slice(0, 350));
    });
    p.on('console', (m) => {
      if (m.type() === 'error') console.error('console', m.text().slice(0, 200));
    });
    await p.route('**/*', async (route) => {
      const req = route.request(),
        target = req.url();
      if (target === url + 'local/chat' || target === endpoint + '/chat/completions') {
        const data = req.postDataJSON(),
          body = data.body || data;
        requests.push(body);
        assert(!JSON.stringify(body).includes(key));
        const task = body.messages[0].content,
          question = body.messages.at(-1).content;
        let answer = '样本量很小，只能作描述性比较。';
        if (task.includes('连接测试')) answer = 'OK';
        if (task.includes('学术译者')) answer = '两组学生阅读了同一篇文章。';
        if (task.includes('辅助导读'))
          answer = JSON.stringify({
            opening: '文献讨论阅读研究。',
            sections: [
              { heading: '研究设计', body: '比较两种阅读提示。', page: 1, quote: 'Two groups of students' },
            ],
            closing: '验证可比性。',
          });
        if (task.includes('识别截图')) answer = 'x=\\frac{a}{b}';
        if (task.includes('页码摘要')) answer = '{"pages":[1],"image_page":null}';
        if (body.stream) {
          const frame = JSON.stringify({ choices: [{ delta: { content: answer } }] });
          return route.fulfill({
            contentType: 'text/event-stream',
            body: 'data: ' + frame + '\n\ndata: [DONE]\n\n',
          });
        }
        return route.fulfill({
          json: { choices: [{ message: { content: answer }, finish_reason: 'stop' }] },
        });
      }
      if (!target.startsWith(url) || req.method() !== 'GET' || target.includes('/api/')) {
        errors.push(target);
        return route.abort();
      }
      await route.continue();
    });
    await p.addInitScript(() => localStorage.setItem('topsight.reader.language', 'zh'));
    await p.goto(url);
    return p;
  }
  async function select(p, s = 'Two groups') {
    const el = p.locator('.textLayer span').filter({ hasText: s }).first();
    await el.waitFor();
    const r = await el.boundingBox();
    const y = r.y + r.height * 0.5;
    await p.mouse.move(r.x + 1, y);
    await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.79, y, { steps: 20 });
    await p.mouse.up();
  }
  async function click(p, q) {
    await p.click(q);
  }
  async function download(p, selector, name) {
    const [d] = await Promise.all([p.waitForEvent('download'), click(p, selector)]);
    const buffer = fs.readFileSync(await d.path());
    if (name.endsWith('.docx')) {
      assert.equal(buffer.slice(0, 2).toString(), 'PK');
      assert(await p.isVisible('#readerworddownloadready'));
      assert(await p.isHidden('#errorbar'), 'Word export should leave only the download bar');
    }
    if (out) fs.writeFileSync(out + '/' + name, buffer);
    return buffer;
  }
  async function shot(p, name) {
    if (out) await p.screenshot({ path: out + '/' + name + '.png' });
  }
  async function answerSpacing(p) {
    return p
      .locator('#chatlog .bubble.ai .ai-section-body')
      .last()
      .evaluate((body) => {
        const style = getComputedStyle(body);
        const text = getComputedStyle(body.querySelector('p'));
        return [
          style.fontSize,
          Math.round(parseFloat(style.lineHeight) * 3),
          style.marginTop,
          text.textAlign,
          text.textAlignLast,
          text.letterSpacing,
          getComputedStyle(body.closest('.bubble')).padding,
        ];
      });
  }
  async function configure(p) {
    await click(p, '#api-open');
    await p.selectOption('#provider', 'custom');
    await p.fill('#endpoint', endpoint);
    await p.fill('#secret', key);
    await p.fill('#fast', 'fast');
    await p.fill('#deep', 'deep');
    await p.fill('#translation', 'live-only');
    assert.equal(await p.locator('#bilingual').count(), 0);
    await p.fill('#formula', 'ocr-only');
    await p.fill('#chart', 'chart-only');
    await click(p, '#api-test');
    await p.waitForSelector('#api-status:has-text("连接成功")');
    await click(p, '#settings .primary');
  }
  let p;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    p = await page(ctx);
    await shot(p, 'library');
    await click(p, '#demo');
    await p.waitForSelector('.textLayer span');
    await p.waitForTimeout(300);
    await shot(p, 'reader');
    assert.equal(requests.length, 0);
    await select(p);
    await click(p, '[data-act=highlight]');
    await click(p, '#undo');
    await click(p, '#redo');
    await select(p, 'other group');
    await click(p, '[data-act=note]');
    await p.fill('#noteeditorinput', '核对分组方式，暂时不能推断因果关系。');
    await click(p, '#noteeditorsave');
    await p.waitForSelector('#notelist:has-text("核对分组方式")');
    await shot(p, 'notes');
    await click(p, '#fulltextsearch');
    await p.fill('#fulltextsearchinput', 'table');
    await p.waitForSelector('#fulltextsearchresults button');
    await click(p, '#fulltextsearchclose');
    await select(p);
    await click(p, '[data-act=bookmark]');
    await p.waitForSelector('.reader-bookmark-mark');
    const pdf = await download(p, '#export', 'annotated.pdf');
    assert.equal(pdf.slice(0, 5).toString(), '%PDF-');
    console.log('OK selection, highlight, undo/redo, note, search, bookmark, PDF');
    await click(p, '#formulastab');
    await click(p, '#formulapaste');
    await p.fill('#formulapasteinput', 'x=\\frac{a}{b}');
    await click(p, '#formulapastesave');
    await p.waitForSelector('#formulalist .note-card');
    await shot(p, 'formula');
    await click(p, '#formulabatchtoggle');
    await click(p, '#formulabatchall');
    const word = await download(p, '#formulabatchword', 'formula.docx');
    assert.equal(word.slice(0, 2).toString(), 'PK');
    await click(p, '#chattab');
    assert.equal(requests.length, 0);
    console.log('OK formula, DOCX, local-only');
    await configure(p);
    await click(p, '#modeldeep');
    await p.fill('#question', '请解释证据的边界');
    await click(p, '#send');
    await p.waitForSelector('#chatlog:has-text("样本量很小")');
    await p.waitForFunction(() => !document.querySelector('#send').disabled);
    console.log(
      'models',
      requests.map((r) => r.model),
    );
    assert(requests.some((r) => r.model === 'deep'));
    const questionSpacing = await answerSpacing(p);
    assert.deepEqual(questionSpacing, ['16px', 80, '4px', 'justify', 'auto', 'normal', '0px']);
    await shot(p, 'answer');
    await click(p, '#livetranslatetoggle');
    await select(p, 'Two groups');
    await p.waitForSelector('#chatlog:has-text("两组学生")');
    await p.waitForSelector('#chatlog .live-translation-actions');
    assert.deepEqual(await answerSpacing(p), questionSpacing);
    await shot(p, 'translation-answer');
    await p.locator('#chatlog button').filter({ hasText: '保存到翻译' }).last().click();
    await click(p, '#livetranslatetoggle');
    await click(p, '#translationstab');
    await click(p, '#translationbatchtoggle');
    await click(p, '#translationbatchall');
    await download(p, '#translationbatchword', 'translation.docx');
    await click(p, '#guidetab');
    await click(p, '#guideaction');
    await p.waitForSelector('#guidecontent:has-text("比较两种")');
    await download(p, '#guideexport', 'guide.docx');
    await p.locator('.word-download-ready button').click();
    assert(requests.some((r) => r.model === 'live-only' && r.messages[0].content.includes('学术译者')));
    assert(requests.some((r) => r.model === 'deep' && r.messages[0].content.includes('辅助导读')));
    assert(await p.isHidden('#bilingualtoggle'));
    assert(await p.isHidden('#academic-translation-only'));
    console.log('OK streamed Q&A, selection translation, guide and original PDF');
    await click(p, '#library-open');
    const backup = await download(p, '#backup', 'demo.tsreader');
    assert(!backup.includes(key));
    await click(p, '#library [data-close]');
    assert(!(await p.evaluate((k) => JSON.stringify(localStorage).includes(k), key)));
    const fresh = await page(await browser.newContext());
    await click(fresh, '#library-open');
    const load = (buf) =>
      fresh.setInputFiles('#archive', {
        name: 'demo.tsreader',
        mimeType: 'application/octet-stream',
        buffer: buf,
      });
    const corrupt = Buffer.from(backup);
    corrupt[80] ^= 1;
    await load(corrupt);
    await fresh.waitForSelector('#library-status:has-text("损坏")');
    await load(backup);
    await fresh.waitForSelector('.textLayer span');
    await fresh.waitForSelector('.reader-bookmark-mark');
    await click(fresh, '#notestab');
    await fresh.waitForSelector('#notelist:has-text("核对分组方式")');
    await click(fresh, '#formulastab');
    await fresh.waitForSelector('#formulalist .note-card');
    await fresh.reload();
    await click(fresh, '#readinghistory');
    await click(fresh, '#readinghistorymenu .local-item button');
    await fresh.waitForSelector('.textLayer span');
    await click(fresh, '#guidetab');
    await fresh.waitForSelector('#guidecontent:has-text("比较两种")');
    console.log('OK new context restore, corruption rejection and reload');
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(e.message.slice(0, 580));
    for (const c of browser.contexts())
      for (const q of c.pages()) {
        console.log((await q.innerText('body')).slice(-680));
        await shot(q, 'failed');
      }
    throw e;
  } finally {
    await browser.close();
  }
})().catch(() => {
  process.exitCode = 1;
});
