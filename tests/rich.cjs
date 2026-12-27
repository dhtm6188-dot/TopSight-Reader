const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.READER_URL || 'http://127.0.0.1:18746/';
(async () => {
  const b = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
    const urls = [];
    p.on('request', (r) => {
      if (!r.url().startsWith(base)) urls.push('external request');
    });
    await p.goto(base);
    const result = await p.evaluate(async () => {
      const { renderReply, normalizeReplyMath } = await import('./reply.js');
      const body = document.createElement('div');
      body.className = 'ai-section-body';
      document.querySelector('#chatlog').replaceChildren(body);
      const tex = (s, display) => {
        const el = document.createElement(display ? 'div' : 'span');
        el.className = display ? 'math-display' : 'math-inline';
        katex.render(s, el, { displayMode: display, trust: false, throwOnError: true });
        return el;
      };
      renderReply(
        body,
        [
          '## Main effect',
          '中文 **mixed** *text* and \\(x_{it}\\).',
          '- First item',
          '- Second item',
          '',
          '1. alpha',
          '2. beta',
          '',
          '| Term | Value |',
          '| --- | ---: |',
          '| Group | $x^2$ |',
          '',
          '> Verify the unit.',
          '',
          'See [paper](https://example.org/study) and `A_B`.',
          '',
          'Formula: \\(y_{it}=\\beta x_i+\\epsilon_{it}\\)。\\(\\tag{1}\\)',
          '',
          '~~~js',
          'const value = 2;',
          '~~~',
          '',
          'Plain costs $10 and $20.',
          '',
          '<img src="/not-an-asset" onerror="bad()">',
          '',
          '![external](https://example.invalid/image.png)',
          '[unsafe](javascript:void(0))',
        ].join('\n'),
        tex,
      );
      const q = (s) => body.querySelectorAll(s).length;
      return {
        counts: [
          'h3',
          'strong',
          'em',
          'li',
          'table',
          'blockquote',
          'a',
          'code',
          '.katex',
          '.katex-tag',
          'img',
          'script',
        ].map(q),
        space: getComputedStyle(body.querySelector('p')).lineHeight,
        currency: body.textContent.includes('$10 and $20'),
        tag: normalizeReplyMath('\\(x=1\\). \\tag{3}').includes('x=1 \\tag{3}'),
        href: body.querySelector('a')?.href,
      };
    });
    assert.deepEqual(result.counts, [1, 1, 1, 4, 1, 1, 1, 2, 3, 1, 0, 0]);
    assert(result.currency && result.tag);
    assert.equal(result.href, 'https://example.org/study');
    assert(Math.abs(parseFloat(result.space) - 80 / 3) < 0.01);
    assert.deepEqual(urls, []);
    console.log(
      'PASS Markdown, LaTeX, tag placement, spacing, prices, inert HTML and no remote image requests',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 350));
  process.exitCode = 1;
});
