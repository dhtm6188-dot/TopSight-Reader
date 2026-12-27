// A deterministic sample from the PDF text layer, independent of viewport or page cache.
export function samplePages(total) {
  const n = Math.min(120, total);
  return Array.from({ length: n }, (_, i) => 1 + Math.round((i * (total - 1)) / Math.max(1, n - 1)));
}
export function guideLines(items) {
  const lines = [];
  let line = '';
  for (const item of items) {
    line += ' ' + (item.str || '');
    if (item.hasEOL) {
      lines.push(line);
      line = '';
    }
  }
  lines.push(line);
  return lines.map((l) => l.normalize('NFKC').replace(/\s+/g, ' ').trim()).filter(Boolean);
}
const references =
  /^(?:(?:[\dIVX.]+)\s+)?(?:references|bibliography|works cited|literature cited|参考文献)\s*[:：]?$/i;
const appendix = /^(?:(?:[\dIVX.]+)\s+)?(?:appendix|online appendix|supplementary material|附录)(?:\s|$)/i;
const signal =
  /\b(?:abstract|introduction|results?|method(?:s|ology)?|experiment|estimates?|effect|sample|identification|limitations?|conclusions?|discussion|evidence|we (?:find|show|study|use)|data|in contrast|however|insignificant|uncertainty|robustness|cannot)\b|摘要|研究设计|发现|结论|局限|然而|实证|结果|假设|方法|数据|不足/i;
function passages(lines) {
  const text = lines.join(' ').replace(/([a-z])- ([a-z])/g, '$1$2');
  const chunks = [];
  for (let sentence of text.split(/(?<=[.?!])\s+(?=[A-Z0-9“"(])|(?<=[。！？])/u)) {
    while (sentence.length > 650) {
      const space = sentence.lastIndexOf(' ', 640);
      const end = space > 320 ? space : 640;
      chunks.push(sentence.slice(0, end));
      sentence = sentence.slice(end).trim();
    }
    if (!sentence) continue;
    if (chunks.length && chunks.at(-1).length + sentence.length < 410)
      chunks[chunks.length - 1] += ' ' + sentence;
    else chunks.push(sentence);
  }
  return chunks;
}
export function sampleGuide(pages, limit = 30000) {
  const edges = new Map();
  const edgeLabel = (line) => line.replace(/^\d{1,5}\s+|\s+\d{1,5}$/g, '');
  for (const { lines } of pages) {
    for (const line of new Set([...lines.slice(0, 3), ...lines.slice(-3)])) {
      if (line.length < 100) edges.set(edgeLabel(line), (edges.get(edgeLabel(line)) || 0) + 1);
    }
  }
  const candidates = [];
  let refs = false;
  for (const { page, lines } of pages) {
    const content = [];
    for (const [i, line] of lines.entries()) {
      if (references.test(line)) {
        refs = true;
        continue;
      }
      if (appendix.test(line)) refs = false;
      if (refs || /^Downloaded from (?:https?:\/\/|[\w.-]+\.[a-z]{2,}\/)/i.test(line)) continue;
      if (
        (i < 3 || i >= lines.length - 3) &&
        (/^\d{1,5}$/.test(line) || edges.get(edgeLabel(line)) >= Math.max(3, pages.length * 0.18))
      )
        continue;
      content.push(line);
    }
    const parts = passages(content);
    for (const [index, text] of parts.entries()) {
      if (!/[\p{L}]/u.test(text)) continue;
      const score =
        (signal.test(text) ? 4 : 0) +
        (/\d(?:\.\d+)?\s*(?:%|percentage points?|percent\b)/i.test(text) ? 3 : 0) +
        (index === 0 || index === parts.length - 1 ? 1 : 0) +
        (page === 1 && index < 3 ? 3 : 0) -
        (text.length < 50 ? 2 : 0);
      candidates.push({ page, index, text, score });
    }
  }
  // Cover the paper before adding more detailed results, methods and caveats.
  const used = new Set(),
    picked = [];
  candidates.sort((a, b) => b.score - a.score || a.index - b.index || a.page - b.page);
  for (const first of [true, false])
    for (const c of candidates) {
      if ((first && used.has(c.page)) || c.chosen || c.text.length > limit) continue;
      c.chosen = true;
      used.add(c.page);
      picked.push(c);
      limit -= c.text.length;
    }
  return picked
    .sort((a, b) => a.page - b.page || a.index - b.index)
    .map(({ page, text }, i) => ({ id: 'S' + (i + 1), page, text }));
}
export function guidePrompt(chinese) {
  const task = chinese
    ? '用中文写论文辅助导读。依次写研究问题、方法和样本、主要发现、局限与适用范围四节。每节围绕一个可核实的主张，用至多两个 source_ids 引用直接支持它的摘录编号。摘录不足时说明未知，引用留空。'
    : 'Write a reading guide in English. Cover the question, design and sample, main result, and limitations in four sections. Keep each section to one checkable claim. Cite at most two directly supporting excerpt IDs in source_ids. State what is unknown and leave citations empty when unsupported.';
  return (
    task +
    ' Use only the supplied excerpts. Keep the outcome, population, baseline, direction, uncertainty and units exactly as reported. Preserve relative percentage changes as percentages, never percentage points. Distinguish counts per hour from success rates. Do not infer causality or extrapolate subgroup results. Do not cite table fragments without context. Never invent page numbers. Use a short opening and end with a question to check against the PDF. JSON shape {"opening":"…","sections":[{"heading":"…","body":"…","source_ids":["S1"]}],"closing":"…"}'
  );
}
export function guideSources(section, excerpts) {
  const ids = section.source_ids;
  if (Array.isArray(ids)) {
    return [...new Set(ids)]
      .map((id) => excerpts.find((e) => e.id === id))
      .filter(Boolean)
      .slice(0, 2);
  }
  // Accept older clients' literal quotes only on the claimed page, preserving punctuation and units.
  const clean = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const quote = typeof section.quote === 'string' ? clean(section.quote) : '';
  const match =
    quote.length >= 12 &&
    excerpts.find((e) => e.page === Number(section.page) && clean(e.text).includes(quote));
  return match ? [{ ...match, text: quote }] : [];
}
