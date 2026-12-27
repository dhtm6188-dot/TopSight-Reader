import { Marked } from './vendor/marked/lib/marked.esm.js';

// Tokenize math before Markdown escapes and emphasis consume TeX backslashes and stars.
// Only recognized tokens are materialized. Model HTML and remote images stay inert.
const inlineMath = {
  name: 'inlineMath',
  level: 'inline',
  start(src) {
    return src.search(/\\[(\[]|\$/);
  },
  tokenizer(src) {
    const slash = /^\\\(([\s\S]+?)\\\)/.exec(src);
    if (slash) return { type: 'inlineMath', raw: slash[0], text: slash[1] };
    const dollar = /^\$(?![\s$])((?:\\\$|[^$\n])+?)(?<![\\\s])\$(?!\d)/.exec(src);
    if (dollar && !/^\d[\d,.]*\s+[a-zA-Z]{2,}/.test(dollar[1]))
      return { type: 'inlineMath', raw: dollar[0], text: dollar[1] };
  },
};
const blockMath = {
  name: 'blockMath',
  level: 'block',
  start(src) {
    return src.search(/(?:^|\n) {0,3}(?:\\\[|\$\$)/);
  },
  tokenizer(src) {
    const m = /^ {0,3}(?:\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$)[ \t]*(?:\n|$)/.exec(src);
    if (m) return { type: 'blockMath', raw: m[0], text: m[1] ?? m[2] };
  },
};
const parser = new Marked({ gfm: true, extensions: [inlineMath, blockMath] });

// Some models send a display equation and its tag as two separate math spans.
// Keep the tag with its equation, including when the span follows a sentence.
export function normalizeReplyMath(text) {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) => {
      if (i % 2) return part;
      return part
        .replace(
          /\\\(((?:(?!\\\))[^\n])+?)\\\)(?:[。.]?[ \t]*(?:\\\((?:\\tag\{([\w.:-]+)\}|\(([\w.:-]+)\))\\\)|\\tag\{([\w.:-]+)\}|\((\d+[a-zA-Z]?)\)))?/g,
          (all, tex, tag, label, raw, num) => {
            const id = tag || label || raw || num;
            if (id && /[=<>≈]|\\(?:le|ge|sim|equiv)\b/.test(tex) && !tex.includes('\\tag{'))
              return '\\[' + tex + ' \\tag{' + id + '}\\]';
            return tex.includes('\\tag{') ? '\\[' + tex + '\\]' : all;
          },
        )
        .replace(/\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g, (raw, math, dollars, at, source) => {
          const lead = source.slice(source.lastIndexOf('\n', at - 1) + 1, at);
          const rest = source.slice(at + raw.length);
          if (/^\s*$/.test(lead) && /^[ \t]*(?:\n|$)/.test(rest)) return raw;
          const pad = lead.match(/^ */)[0];
          return '\n\n' + pad + '\\[' + (math ?? dollars).trim() + '\\]\n\n' + pad;
        });
    })
    .join('')
    .trim();
}
const tags = { strong: 'strong', em: 'em', del: 'del', blockquote: 'blockquote', paragraph: 'p' };
function el(parent, tag, value) {
  const child = document.createElement(tag);
  parent.append(child);
  if (value !== undefined) child.textContent = value;
  return child;
}
function render(target, tokens, math, level = 0) {
  if (level > 40) throw Error('Too many nested blocks');
  const nested = (parent, items) => render(parent, items, math, level + 1);
  for (const t of tokens) {
    if (Object.hasOwn(tags, t.type)) {
      nested(el(target, tags[t.type]), t.tokens);
      continue;
    }
    switch (t.type) {
      case 'space':
        break;
      case 'heading':
        nested(el(target, t.depth <= 2 ? 'h3' : 'h4'), t.tokens);
        break;
      case 'br':
        el(target, 'br');
        break;
      case 'hr':
        el(target, 'hr');
        break;
      case 'inlineMath':
      case 'blockMath':
        target.append(math(t.text.trim(), t.type === 'blockMath'));
        break;
      case 'code':
        if (/^(?:tex|math|latex)$/i.test(t.lang || ''))
          target.append(math(t.text.trim().replace(/^\\\[|\\\]$/g, ''), true));
        else el(el(target, 'pre'), 'code', t.text);
        break;
      case 'codespan':
        el(target, 'code', t.text);
        break;
      case 'image':
        target.append(t.text || '');
        break;
      case 'link': {
        let link = target;
        if (/^https?:\/\//i.test(t.href)) {
          link = el(target, 'a');
          link.href = t.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        nested(link, t.tokens);
        break;
      }
      case 'list': {
        const list = el(target, t.ordered ? 'ol' : 'ul');
        if (t.ordered && Number.isInteger(t.start)) list.start = t.start;
        for (const item of t.items) nested(el(list, 'li'), item.tokens);
        break;
      }
      case 'checkbox':
        target.append(t.checked ? '☑ ' : '☐ ');
        break;
      case 'table': {
        const wrapper = el(target, 'div');
        wrapper.className = 'reply-table';
        const table = el(wrapper, 'table');
        function row(parent, cells, tag) {
          const tr = el(parent, 'tr');
          cells.forEach((cell, j) => {
            const td = el(tr, tag);
            if (t.align[j]) td.style.textAlign = t.align[j];
            nested(td, cell.tokens);
          });
        }
        row(el(table, 'thead'), t.header, 'th');
        const body = el(table, 'tbody');
        for (const cells of t.rows) row(body, cells, 'td');
        break;
      }
      case 'text':
        if (t.tokens?.length) nested(target, t.tokens);
        else target.append(t.text.replace(/\n/g, ' '));
        break;
      default:
        target.append(t.text ?? t.raw ?? '');
    }
  }
}
export function renderReply(target, source, math) {
  const text = normalizeReplyMath(source);
  try {
    render(target, parser.lexer(text), math);
  } catch {
    target.textContent = text;
    target.classList.add('reply-plain');
  }
}
