// A PDF is immutable. Small revisioned records can be updated without rewriting it.
const DOCUMENTS = 'records',
  FILES = 'pdfs';
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('topsight-reader-local-v1', 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore(DOCUMENTS, { keyPath: 'key' });
    req.result.createObjectStore(FILES);
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function transact(mode, work) {
  const connection = await db;
  return new Promise((resolve, reject) => {
    const tx = connection.transaction([DOCUMENTS, FILES], mode);
    let result, failure;
    const fail = (reason) => {
      failure = new Error(reason);
      tx.abort();
    };
    tx.oncomplete = () => resolve(result());
    tx.onabort = () => reject(failure || tx.error || new Error(trUI('Save failed', '保存失败')));
    result = work(tx.objectStore(DOCUMENTS), tx.objectStore(FILES), fail);
  });
}
export function list() {
  return transact('readonly', (records) => {
    const req = records.getAll();
    return () => req.result.sort((a, b) => b.updated - a.updated);
  });
}
export function read(key) {
  return transact('readonly', (records, files) => {
    const record = records.get(key),
      file = files.get(key);
    return () => ({ record: record.result, file: file.result });
  });
}
export function commit(record, { file, remove = false } = {}) {
  const next = { ...record, revision: crypto.randomUUID(), updated: Date.now() };
  return transact('readwrite', (records, files, fail) => {
    const req = records.get(record.key);
    req.onsuccess = () => {
      if (file && req.result)
        return fail(
          trUI(
            'This paper is already in your library. The backup was not imported.',
            '本机已有这篇论文。为避免覆盖，未导入备份。',
          ),
        );
      if (!file && (!req.result || record.revision !== req.result.revision))
        return fail(
          trUI(
            'Another tab changed or removed the paper. Copy your unsaved text and reload.',
            '另一标签页已修改或删除这篇论文。请复制未保存的文字，刷新后重试。',
          ),
        );
      if (!remove && req.result && !file) {
        const old = req.result;
        const snapshot = ({ annotations, formulas, bookmarks, guide, page, updated }) => ({
          annotations,
          formulas,
          bookmarks,
          guide,
          page,
          updated,
        });
        const before = snapshot(old),
          after = snapshot(next);
        delete after.updated;
        delete after.page;
        const changed = Object.keys(after).some(
          (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
        );
        next.versions = changed ? [before, ...(old.versions || [])].slice(0, 10) : old.versions || [];
      }
      if (remove) {
        records.delete(record.key);
        files.delete(record.key);
      } else {
        if (file) files.add(file, record.key);
        records.put(next);
      }
    };
    return () => next;
  });
}

export async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Versioned container. Body is a 4-byte big-endian manifest length, UTF-8 JSON and original PDF.
const encoder = new TextEncoder(),
  decoder = new TextDecoder('utf-8', { fatal: true });
const magic = 'TSR1',
  maxMeta = 8 * 1024 * 1024;
export const maxPDF = 80 * 1024 * 1024;
export async function pack(record, file) {
  const { key, name, page, pages, annotations, formulas, bookmarks, history, guide, translations } = record;
  const meta = encoder.encode(
    JSON.stringify({
      key,
      name,
      page,
      pages,
      annotations,
      formulas,
      bookmarks,
      history,
      guide,
      translations,
    }),
  );
  if (meta.length > maxMeta)
    throw Error(trUI('Record too large. Export the annotated PDF first.', '记录过大，请先导出批注 PDF。'));
  const count = new DataView(new ArrayBuffer(4));
  count.setUint32(0, meta.length);
  const body = new Blob([count, meta, file]);
  return new Blob([magic, await digest(await body.arrayBuffer()), body], {
    type: 'application/octet-stream',
  });
}
const bad = () => {
  throw Error(
    trUI(
      'Invalid, incomplete or unsupported backup. Existing documents were kept.',
      '备份不完整、版本不支持或记录无效。原有资料未变更。',
    ),
  );
};
export async function unpack(blob) {
  if (blob.size < 74 || blob.size > maxPDF + maxMeta + 72) bad();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (
    decoder.decode(bytes.subarray(0, 4)) !== magic ||
    decoder.decode(bytes.subarray(4, 68)) !== (await digest(bytes.subarray(68)))
  )
    bad();
  const size = new DataView(bytes.buffer).getUint32(68);
  if (size > maxMeta || 72 + size >= blob.size) bad();
  const file = blob.slice(72 + size, blob.size, 'application/pdf');
  const data = JSON.parse(decoder.decode(bytes.subarray(72, 72 + size)));
  const {
    key,
    name,
    page,
    pages,
    annotations,
    formulas = [],
    bookmarks = [],
    history = [],
    guide = null,
    translations = {},
  } = data;
  if (
    !Array.isArray(formulas) ||
    !Array.isArray(bookmarks) ||
    !Array.isArray(history) ||
    !translations ||
    typeof translations !== 'object' ||
    Object.values(translations).some((v) => typeof v !== 'string')
  )
    bad();
  const validPage = (n) => Number.isInteger(n) && n >= 1 && n <= pages;
  if (
    typeof name !== 'string' ||
    name.length > 512 ||
    !Number.isInteger(pages) ||
    !validPage(page) ||
    !Array.isArray(annotations) ||
    annotations.length > 10000
  )
    bad();
  const ids = new Set();
  const notes = annotations.map((item) => {
    const { id, kind, page, note, text, rects, quads } = item;
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f-]{36}$/.test(id) ||
      ids.has(id) ||
      !validPage(page) ||
      !['highlight', 'user_note', 'commentary', 'translation'].includes(kind) ||
      typeof note !== 'string' ||
      typeof text !== 'string' ||
      !Array.isArray(rects) ||
      !Array.isArray(quads) ||
      rects.length !== quads.length ||
      !quads.every(
        (q) => Array.isArray(q) && q.length === 8 && q.every((x) => Number.isFinite(x) && Math.abs(x) < 1e8),
      )
    )
      bad();
    ids.add(id);
    const boxes = rects.map(({ x, y, w, h }) => {
      if (
        ![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1.00001) ||
        x + w > 1.00001 ||
        y + h > 1.00001
      )
        bad();
      return { x, y, w, h };
    });
    if (item.groupId && !/^[0-9a-f-]{36}$/.test(item.groupId)) bad();
    if (item.translationHighlights && !Array.isArray(item.translationHighlights)) bad();
    return { ...item, id, kind, page, note, text, rects: boxes, quads };
  });
  const cleanFormulas = formulas.map((f) => {
    if (
      typeof f?.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,120}$/.test(f.id) ||
      !Number.isInteger(f.page) ||
      f.page < 0 ||
      f.page > pages ||
      !Array.isArray(f.pages) ||
      typeof f.latex !== 'string'
    )
      bad();
    return { ...f, nativeHtml: '', originalNativeHtml: '' };
  });
  const turns = history.slice(-6).map(({ question, answer, scope, page, page_end, evidence }) => {
    if (typeof question !== 'string' || typeof answer !== 'string' || !validPage(page)) bad();
    return { question, answer, scope, page, page_end, evidence, document_id: key, owner_id: 'device' };
  });
  if (
    guide &&
    (!Array.isArray(guide.sections) ||
      !Array.isArray(guide.evidence) ||
      guide.sections.some(
        (s) => typeof s.heading !== 'string' || typeof s.body !== 'string' || !Array.isArray(s.evidence_ids),
      ) ||
      guide.evidence.some((e) => !validPage(e.page) || typeof e.quote !== 'string'))
  )
    bad();
  return {
    file,
    record: {
      key,
      name,
      page,
      pages,
      annotations: notes,
      formulas: cleanFormulas,
      bookmarks,
      history: turns,
      guide,
      translations,
    },
  };
}
