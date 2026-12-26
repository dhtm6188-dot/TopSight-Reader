// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Adapted for TopSight Reader as an ES module. See docs/AGPL-3.0.txt.

'use strict';

// Build a small, self-contained OPC package. Entries use the ZIP "store" method.
const browserWord = (() => {
  const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const mathNS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const bytes = new TextEncoder();
  function zip(entries) {
    const files = [],
      index = [];
    let offset = 0,
      directorySize = 0;
    const u16 = (n) => [n & 255, (n >>> 8) & 255];
    const u32 = (n) => [...u16(n), ...u16(n >>> 16)];
    for (const [path, xml] of Object.entries(entries)) {
      const name = bytes.encode(path);
      const data = bytes.encode(header + xml);
      let crc = -1;
      for (const b of data) {
        crc ^= b;
        for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      const info = [
        ...u16(20),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(33),
        ...u32(~crc),
        ...u32(data.length),
        ...u32(data.length),
        ...u16(name.length),
        ...u16(0),
      ];
      const record = new Uint8Array([...u32(0x04034b50), ...info, ...name]);
      const entry = new Uint8Array([
        ...u32(0x02014b50),
        ...u16(20),
        ...info,
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
        ...name,
      ]);
      files.push(record, data);
      index.push(entry);
      offset += record.length + data.length;
      directorySize += entry.length;
    }
    const end = new Uint8Array([
      ...u32(0x06054b50),
      ...u32(0),
      ...u16(index.length),
      ...u16(index.length),
      ...u32(directorySize),
      ...u32(offset),
      ...u16(0),
    ]);
    return new Blob([...files, ...index, end], { type: mime });
  }

  function esc(value) {
    return String(value)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }
  function fail() {
    throw new Error(
      trUI(
        'Some equations cannot be converted to Word. Check the LaTeX commands.',
        '部分公式无法转为 Word 原生格式，请检查 LaTeX 命令。',
      ),
    );
  }
  function group(tag, content) {
    return '<m:' + tag + '>' + content + '</m:' + tag + '>';
  }
  function val(tag, value) {
    return '<m:' + tag + ' m:val="' + esc(value) + '"/>';
  }
  const arg = (xml) => group('e', xml);
  const props = (name, xml) => group(name + 'Pr', xml);
  function run(text, variant) {
    const value = text.replace(/[\u2061\u2062\u2063]/g, '');
    if (!value) return '';
    const script = {
      'double-struck': 'double-struck',
      script: 'script',
      fraktur: 'fraktur',
      'sans-serif': 'sans-serif',
      monospace: 'monospace',
    }[variant];
    const style = { bold: 'b', 'bold-italic': 'bi', italic: 'i' }[variant];
    let p = '';
    if (script) p = val('scr', script) + val('sty', 'p');
    else if (style) p = val('sty', style);
    else if (variant === 'normal') p = '<m:nor/>';
    return group('r', (p ? props('r', p) : '') + '<m:t xml:space="preserve">' + esc(value) + '</m:t>');
  }

  const largeOperator = (node) =>
    ['msub', 'msup', 'msubsup', 'mover', 'munder', 'munderover'].includes(node.localName) &&
    node.firstElementChild?.localName === 'mo' &&
    /^[∑∏∫∬∭∮⋂⋃⋁⋀∐]$/u.test(node.firstElementChild.textContent);
  function sequence(items) {
    let xml = '';
    for (let i = 0; i < items.length; i++) {
      const node = items[i];
      if (!largeOperator(node)) {
        xml += convert(node);
        continue;
      }
      // Word gives an empty n-ary argument a visible placeholder.
      // Consume the following factor, keeping a parenthesized group together.
      let factor = run('\u200b', 'normal');
      const next = items[i + 1];
      if (next && !largeOperator(next) && (next.localName !== 'mo' || next.textContent === '(')) {
        let end = i + 1;
        if (next.localName === 'mo') {
          let depth = 0;
          for (let k = end; k < items.length; k++) {
            if (items[k].textContent === '(') depth++;
            if (items[k].textContent === ')' && --depth === 0) {
              end = k;
              break;
            }
          }
        }
        factor = sequence(items.slice(i + 1, end + 1)) || factor;
        i = end;
      }
      xml += convert(node, factor);
    }
    return xml;
  }

  function convert(node, operand = run('\u200b', 'normal')) {
    if (!node) fail();
    const tag = node.localName,
      items = Array.from(node.children),
      [a, b, c] = items;
    const attr = (name) => node.getAttribute(name);
    const all = () => sequence(items);
    switch (tag) {
      case 'math':
      case 'mstyle':
      case 'mtd':
      case 'mpadded':
        return all();
      case 'semantics':
        return convert(a); // skip the original TeX annotation
      case 'mi':
      case 'mn':
      case 'mo':
      case 'mtext':
      case 'ms':
        return run(
          node.textContent,
          attr('mathvariant') ||
            (tag === 'mtext' || (tag === 'mi' && node.textContent.length > 1) ? 'normal' : ''),
        );
      case 'mspace':
        return parseFloat(attr('width')) > 0 ? run('\u2009', 'normal') : '';
      case 'mrow': {
        const fence = (n) => n?.localName === 'mo' && n.getAttribute('fence') === 'true';
        const left = fence(a),
          right = items.length > 1 && fence(items.at(-1));
        if (!left && !right) return all();
        const begin = left ? items.shift().textContent : '';
        const end = right ? items.pop().textContent : '';
        const chunks = [[]];
        let sep = '';
        for (const item of items) {
          if (fence(item) && (!sep || sep === item.textContent)) {
            sep = item.textContent;
            chunks.push([]);
          } else chunks[chunks.length - 1].push(item);
        }
        return group(
          'd',
          props(
            'd',
            val('begChr', begin) + (sep ? val('sepChr', sep) : '') + val('endChr', end) + val('grow', 1),
          ) + chunks.map((part) => arg(sequence(part))).join(''),
        );
      }
      case 'mfrac':
        return group(
          'f',
          (/^0(?:px|em|pt)?$/.test(attr('linethickness')) ? props('f', val('type', 'noBar')) : '') +
            group('num', convert(a)) +
            group('den', convert(b)),
        );
      case 'msqrt':
      case 'mroot':
        return group(
          'rad',
          props('rad', val('degHide', tag === 'msqrt' ? 1 : 0)) +
            group('deg', tag === 'msqrt' ? '' : convert(b)) +
            arg(tag === 'msqrt' ? all() : convert(a)),
        );
      case 'msup':
      case 'msub':
      case 'msubsup':
      case 'munder':
      case 'mover':
      case 'munderover': {
        const upper = tag === 'msup' || tag === 'mover';
        const both = tag === 'msubsup' || tag === 'munderover';
        const base = convert(a),
          sign = b?.textContent;
        if (largeOperator(node)) {
          const settings =
            val('chr', a.textContent) +
            val('limLoc', tag.startsWith('ms') ? 'subSup' : 'undOvr') +
            val('subHide', upper ? 1 : 0) +
            val('supHide', !upper && !both ? 1 : 0);
          return group(
            'nary',
            props('nary', settings) +
              group('sub', upper ? '' : convert(b)) +
              group('sup', both ? convert(c) : upper ? convert(b) : '') +
              arg(operand),
          );
        }
        if (tag.startsWith('ms')) {
          return group(
            both ? 'sSubSup' : upper ? 'sSup' : 'sSub',
            arg(base) +
              (upper ? '' : group('sub', convert(b))) +
              (both || upper ? group('sup', convert(both ? c : b)) : ''),
          );
        }
        if (sign === '⏞' || sign === '⏟') {
          const pos = sign === '⏞' ? 'top' : 'bot';
          return group(
            'groupChr',
            props(
              'groupChr',
              val('chr', sign) + val('pos', pos) + val('vertJc', pos === 'top' ? 'bot' : 'top'),
            ) + arg(base),
          );
        }
        if ((attr('accent') === 'true' || attr('accentunder') === 'true') && b?.localName === 'mo') {
          if (['ˉ', '¯', '‾', '_', '―'].includes(sign))
            return group('bar', props('bar', val('pos', upper ? 'top' : 'bot')) + arg(base));
          const marks = { '^': '\u0302', '~': '\u0303', '→': '\u20d7', '˙': '\u0307', '¨': '\u0308' };
          return group('acc', props('acc', val('chr', marks[sign] || sign)) + arg(base));
        }
        const limit = group(upper ? 'limUpp' : 'limLow', arg(base) + group('lim', convert(b)));
        return both ? group('limUpp', arg(limit) + group('lim', convert(c))) : limit;
      }
      case 'mtable': {
        const cols = Math.max(...items.map((row) => row.children.length));
        if (!cols || cols > 63) fail();
        const rows = items.map((row) => {
          const cells = Array.from(row.children, (cell) => convert(cell));
          while (cells.length < cols) cells.push('');
          return group('mr', cells.map((x) => arg(x || run(' ', 'normal'))).join(''));
        });
        return group(
          'm',
          props('m', group('mcs', group('mc', props('mc', val('count', cols) + val('mcJc', 'center'))))) +
            rows.join(''),
        );
      }
      default:
        fail();
    }
  }

  function equation(latex, displayMode) {
    const box = document.createElement('div');
    try {
      katex.render(latex, box, {
        displayMode,
        output: 'mathml',
        trust: false,
        maxExpand: 500,
        maxSize: 30,
        strict: 'ignore',
      });
      const content = convert(box.querySelector('math'));
      if (content) return group('oMath', content);
    } catch {
      fail();
    }
    fail();
  }
  const plain = (s) => '<w:r><w:t xml:space="preserve">' + esc(s) + '</w:t></w:r>';
  function paragraphs(block) {
    if (block.type === 'formula') {
      const math = equation(block.latex, true);
      if (!block.label)
        return '<w:p>' + group('oMathPara', props('oMathPara', val('jc', 'center')) + math) + '</w:p>';
      const tabs = '<w:tabs><w:tab w:val="center" w:pos="4513"/><w:tab w:val="right" w:pos="9026"/></w:tabs>';
      const tab = '<w:r><w:tab/></w:r>';
      return (
        '<w:p><w:pPr>' + tabs + '</w:pPr>' + tab + math + tab + plain('(' + block.label + ')') + '</w:p>'
      );
    }
    const lines = [''];
    for (const item of block.runs || [block]) {
      if (item.type === 'inline_formula') {
        lines[lines.length - 1] += equation(item.latex, false);
      } else {
        item.text.split('\n').forEach((s, i) => {
          if (i) lines.push('');
          if (s) lines[lines.length - 1] += plain(s);
        });
      }
    }
    return lines
      .filter(Boolean)
      .map(
        (line, i) =>
          '<w:p><w:pPr><w:spacing w:after="130"/>' +
          (i === 0 && block.first_line_indent ? '<w:ind w:firstLine="440"/>' : '') +
          '</w:pPr>' +
          line +
          '</w:p>',
      )
      .join('');
  }
  function exportDocument(doc) {
    const body = doc.blocks.map(paragraphs).join('');
    if ((body.match(/<m:oMath>/g) || []).length !== doc.formulas) fail();
    return zip({
      '[Content_Types].xml':
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':
        '<w:document xmlns:w="' +
        wordNS +
        '" xmlns:m="' +
        mathNS +
        '"><w:body>' +
        body +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440"/></w:sectPr></w:body></w:document>',
    });
  }
  return { exportDocument };
})();

export { browserWord };
