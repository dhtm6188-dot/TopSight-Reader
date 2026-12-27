const { chromium } = require('playwright'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const received = [],
  token = 'local-test-session-key',
  issue = [];
const stub = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    const payload = JSON.parse(raw);
    received.push(payload);
    if (
      req.headers.authorization !== 'Bearer ' + token ||
      req.url !== '/v1/chat/completions' ||
      raw.includes(token)
    )
      issue.push('request boundary');
    if (payload.model === 'invalid') {
      res.writeHead(401);
      return res.end('sensitive-provider-error');
    }
    if (payload.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(
        'data: ' +
          JSON.stringify({
            choices: [
              {
                delta: {
                  content: payload.messages[0].content.includes('连接测试') ? 'OK' : '图表显示两组数据。',
                },
              },
            ],
          }) +
          '\n\n',
      );
      return res.end('data: [DONE]\n\n');
    }
    const content = payload.model === 'ocr-only' ? 'x=\\frac{1}{2}' : 'OK';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
  });
});
(async () => {
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  const out = process.env.READER_TEST_OUTPUT;
  const shot = async (name) => {
    if (out) await p.screenshot({ path: out + '/' + name + '.png' });
  };
  p.on('pageerror', (err) => issue.push(err.message));
  p.setDefaultTimeout(6000);
  try {
    await p.addInitScript(() => localStorage.setItem('topsight.reader.language', 'zh'));
    await p.goto('http://127.0.0.1:18746/');
    await p.click('#demo');
    await p.waitForSelector('.textLayer span');
    await p.click('#api-open');
    await shot('config');
    await p.selectOption('#provider', 'custom');
    await p.fill('#endpoint', 'http://127.0.0.1:' + stub.address().port + '/v1');
    await p.fill('#secret', token);
    await p.fill('#fast', 'invalid');
    await p.click('#api-test');
    await p.waitForSelector('#api-status:has-text("密钥无效")');
    assert(!(await p.innerText('body')).includes('sensitive-provider-error'));
    await p.fill('#fast', 'fast');
    await p.fill('#formula', 'ocr-only');
    await p.fill('#chart', 'chart-only');
    await p.click('#api-test');
    await p.waitForSelector('#api-status:has-text("连接成功")');
    await p.click('#settings .primary');
    await p.fill('#question', '文中的均值能代表成绩分布吗？');
    await p.click('#send');
    await p.waitForSelector('#chatlog:has-text("图表显示")');
    await p.waitForFunction(() => !document.querySelector('#send').disabled);
    const drag = async (x1, y1, x2, y2) => {
      const box = await p.locator('.pagewrap').first().boundingBox();
      await p.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 15 });
      await p.mouse.up();
    };
    await p.click('#visualbox');
    await drag(0.08, 0.43, 0.89, 0.635);
    await p.fill('#question', '这张图说明什么？');
    await p.click('#send');
    await p.waitForFunction(() => !document.querySelector('#send').disabled);
    await p.waitForTimeout(350);
    await shot('visual');
    assert(received.some((r) => r.stream && r.model === 'fast'));
    assert(
      received.some(
        (r) =>
          r.stream &&
          r.model === 'chart-only' &&
          r.messages.at(-1).content.some((c) => c.type === 'image_url'),
      ),
    );
    await p.click('#formulabox');
    await drag(0.22, 0.48, 0.38, 0.565);
    await p.waitForSelector('#formulalist .note-card');
    await p.waitForTimeout(420);
    await shot('ocr');
    assert(received.some((r) => !r.stream && r.model === 'ocr-only'));
    assert.deepEqual(issue, []);
    console.log(
      'OK loopback adapter, rejected key, SSE, chart crop, formula crop',
      received.map((r) => r.model),
    );
  } catch (e) {
    console.log(
      received.map((r) => r.model),
      issue,
      (await p.innerText('body')).slice(-440),
    );
    await shot('model-failed');
    throw e;
  } finally {
    await b.close();
    stub.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 500));
  stub.close();
  process.exitCode = 1;
});
