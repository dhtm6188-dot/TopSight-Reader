import { renderReply, normalizeReplyMath } from './reply.js';
import { samplePages, guideLines, sampleGuide, guideSources, guidePrompt } from './guide.js';
import {
  isConfigured,
  modelDestination,
  configuredModel,
  apiReady,
  complete,
  structured,
  localMode,
} from './ai.js';
import { supportsImages } from './setups.js';
import * as store from './storage.js';
import { example, exampleBlocks, exampleGuide } from './example.js';
import { browserWord } from './word.js';
const assets = new URL('./vendor/pdfjs-dist/', import.meta.url).href;
let demoKey = null;
const useDemo = () => !!docKey && docKey === demoKey && !isConfigured();
let active = null,
  currentTask = null;

import * as pdfjsLib from './vendor/pdfjs-dist/build/pdf.min.mjs';
import { createReaderNavigation } from './reader-navigation.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = assets + 'build/pdf.worker.min.mjs';
const readerPdfResources = {
  wasmUrl: assets + 'wasm/',
  cMapUrl: assets + 'cmaps/',
  cMapPacked: true,
  standardFontDataUrl: assets + 'standard_fonts/',
  iccUrl: assets + 'iccs/',
};

// PDF.js 6 also uses the current Map upsert proposal. Safari 18.3 has the
// surrounding modern APIs but not this method yet.
if (typeof Map !== 'undefined' && !Map.prototype.getOrInsertComputed) {
  Object.defineProperty(Map.prototype, 'getOrInsertComputed', {
    configurable: true,
    writable: true,
    value: function (key, callback) {
      if (this.has(key)) return this.get(key);
      const value = callback(key);
      this.set(key, value);
      return value;
    },
  });
}

// Safari 18.3 exposes ReadableStream without the async-iterator method that
// PDF.js 6 uses in getTextContent().  Keep the compatibility layer local to
// the missing capability so newer browsers continue to use their native path.
if (
  typeof ReadableStream !== 'undefined' &&
  typeof Symbol !== 'undefined' &&
  Symbol.asyncIterator &&
  !ReadableStream.prototype[Symbol.asyncIterator]
) {
  Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, {
    configurable: true,
    value: function () {
      const reader = this.getReader();
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        try {
          reader.releaseLock();
        } catch (_error) {}
      };
      return {
        async next() {
          try {
            const result = await reader.read();
            if (result.done) release();
            return result;
          } catch (error) {
            release();
            throw error;
          }
        },
        async return() {
          try {
            await reader.cancel();
          } finally {
            release();
          }
          return { done: true, value: undefined };
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      };
    },
  });
}

const $ = (id) => document.getElementById(id);
const els = {
  desk: document.querySelector('.desk'),
  splitter: $('splitter'),
  chatSide: $('chatpanel')?.closest('.chat-side'),
  chatTab: $('chattab'),
  guideTab: $('guidetab'),
  guidePanel: $('guidepanel'),
  guideState: $('guidestate'),
  guideAction: $('guideaction'),
  guideContent: $('guidecontent'),
  guideSaved: $('guidesaved'),
  guideExport: $('guideexport'),
  guideReturn: $('guidereturn'),
  translationsTab: $('translationstab'),
  formulasTab: $('formulastab'),
  notesTab: $('notestab'),
  chatPanel: $('chatpanel'),
  translationsPanel: $('translationspanel'),
  formulasPanel: $('formulaspanel'),
  notesPanel: $('notespanel'),
  translationList: $('translationlist'),
  translationCount: $('translationcount'),
  formulaList: $('formulalist'),
  formulaCount: $('formulacount'),
  formulaContinue: $('formulacontinue'),
  formulaBatchToggle: $('formulabatchtoggle'),
  formulaBatchBar: $('formulabatchbar'),
  formulaBatchCount: $('formulabatchcount'),
  formulaBatchAll: $('formulabatchall'),
  formulaBatchCopy: $('formulabatchcopy'),
  formulaBatchWord: $('formulabatchword'),
  formulaBatchCancel: $('formulabatchcancel'),
  modelQuick: $('modelquick'),
  modelDeep: $('modeldeep'),
  scopeToggle: $('scopetoggle'),
  viewer: $('viewer'),
  drop: $('dropzone'),
  pages: $('pages'),
  name: $('docname'),
  num: $('pageno'),
  zin: $('zoomin'),
  zout: $('zoomout'),
  visualBox: $('visualbox'),
  formulaBox: $('formulabox'),
  fullTextSearch: $('fulltextsearch'),
  fullTextSearchPanel: $('fulltextsearchpanel'),
  fullTextSearchInput: $('fulltextsearchinput'),
  fullTextSearchResults: $('fulltextsearchresults'),
  fullTextSearchMeta: $('fulltextsearchmeta'),
  fullTextSearchClose: $('fulltextsearchclose'),
  undo: $('undo'),
  redo: $('redo'),
  exp: $('export'),
  scope: $('scopecard'),
  label: $('scopelabel'),
  clear: $('clear'),
  notes: $('notes'),
  noteList: $('notelist'),
  noteCount: $('notecount'),
  log: $('chatlog'),
  q: $('question'),
  send: $('send'),
  err: $('errorbar'),
  tools: $('selectiontools'),
  popover: $('notepopover'),
  poplabel: $('poplabel'),
  poptext: $('poptext'),
  popExpand: $('popexpand'),
  scan: $('scanstatus'),
  liveTranslateToggle: $('livetranslatetoggle'),
  readerTheme: $('readertheme'),
  readingHistory: $('readinghistory'),
  readingHistoryMenu: $('readinghistorymenu'),
  readingHistoryFile: $('readinghistoryfile'),
};
Object.assign(els, {
  noteEditor: $('noteeditor'),
  noteEditorTitle: $('noteeditortitle'),
  noteEditorInput: $('noteeditorinput'),
  noteEditorSave: $('noteeditorsave'),
  noteEditorCancel: $('noteeditorcancel'),
  noteEditorClose: $('noteeditorclose'),
});
Object.assign(els, {
  translationBatchToggle: $('translationbatchtoggle'),
  translationBatchBar: $('translationbatchbar'),
  translationBatchCount: $('translationbatchcount'),
  translationBatchAll: $('translationbatchall'),
  translationBatchWord: $('translationbatchword'),
  translationBatchCancel: $('translationbatchcancel'),
});
els.translationHighlightTools = $('translationhighlighttools');
Object.assign(els, {
  formulaUpload: $('formulaupload'),
  formulaUploadFile: $('formulauploadfile'),
  formulaPaste: $('formulapaste'),
  formulaPasteEditor: $('formulapasteeditor'),
  formulaPasteTitle: $('formulapastetitle'),
  formulaPasteHint: $('formulapastehint'),
  formulaPasteInput: $('formulapasteinput'),
  formulaPastePreview: $('formulapastepreview'),
  formulaPasteStatus: $('formulapastestatus'),
  formulaPasteSave: $('formulapastesave'),
  formulaPasteCancel: $('formulapastecancel'),
});
let pdf = null,
  originalBytes = null,
  fileName = '',
  docKey = '',
  pageNo = 1,
  zoom = 1,
  generation = 0,
  openGeneration = 0,
  conversionGeneration = 0,
  documentInteractionVersion = 0,
  history = [],
  asking = false,
  answerModel = 'quick',
  selected = null,
  annotations = [],
  formulaRecords = [],
  formulaSourceImages = new Map(),
  formulaPasteTargetRecord = null,
  formulaPending = null,
  formulaPendingTimer = 0,
  formulaBatchMode = false,
  formulaBatchSelection = new Set(),
  formulaWordExporting = false,
  annotationUndo = [],
  annotationRedo = [],
  pageStates = new Map(),
  pageTexts = {},
  pinnedNote = '',
  dragStart = null,
  selecting = false,
  visualBoxMode = false,
  visualBoxDrag = null,
  formulaBoxMode = false,
  formulaBoxDrag = null,
  documentApproved = false,
  previewSignatures = new Map(),
  translationFocusTimer = 0,
  pinchTargetZoom = 1,
  pinchTimer = 0,
  pinchPreviewRaf = 0,
  pinchAnchor = null,
  pinchOriginX = 0,
  pinchOriginY = 0,
  pinchOriginSet = false,
  gestureBaseZoom = 1,
  gestureActive = false,
  zoomCommitToken = 0,
  zoomSettling = false,
  liveTranslateEnabled = false,
  liveTranslationJob = 0,
  liveTranslationAbort = null,
  fullTextSearchQuery = '',
  fullTextSearchPages = new Set(),
  pendingReadingRecord = null,
  pendingReadingDeleteKey = '',
  readerUserId = 'device',
  currentRecordRemoved = false,
  visualFocusAnchor = null,
  readingHistoryLimitNotice = '';
let guideStartRequested = false,
  guideEnqueuePending = false,
  guidePollTimer = 0,
  guidePollCount = 0,
  guideSeq = 0,
  guideActiveRange = null,
  guideActiveSection = -1,
  guideActiveButton = null,
  guideActiveActions = null,
  guideQuoteJob = 0,
  guideQuoteAbort = null,
  guideHasReport = false;
const guideQuoteCache = new Map();
let readerNavigation = null;
let noteEditorState = null,
  translationBatchMode = false,
  translationBatchSelection = new Set(),
  recordWordExporting = false;
let suppressTranslationCardClickUntil = 0,
  translationPairPending = null,
  pendingTranslationHighlight = null,
  hoverTranslationSentence = null;
const hiddenInlineTranslations = new Set();
const MAX_SELECTION_CHARACTERS = 12000;
const MAX_READER_CONTEXT_CHARACTERS = 20000;
const MAX_LIVE_TRANSLATION_CHARS = 4000;
const PDF_FILE_READ_TIMEOUT_MS = 15000;
const PDF_HASH_TIMEOUT_MS = 15000;
const PDF_OPEN_TIMEOUT_MS = 45000;
const PDF_PREFLIGHT_TIMEOUT_MS = 60000;

function statusTone(msg, tone = 'auto') {
  if (tone !== 'auto') return tone;
  const text = String(msg || '');
  if (/^(正在提取|正在生成|正在识别|正在上传|正在转换|正在等待)/.test(text)) return 'busy';
  if (/(?:失败|无法|不足|损坏|异常|未成功|请重新|暂时不可用|不支持)/.test(text)) return 'error';
  if (/(?:已保存|已修正|已核对|已复制|已撤销|已恢复|已经分开|转换完成)/.test(text)) return 'success';
  return 'info';
}
function hideStatus() {
  els.err.className = 'errorbar';
  els.err.style.display = 'none';
}
function showError(msg, tone = 'auto') {
  msg = String(msg || '');
  const kind = statusTone(msg, tone),
    target = els.err.querySelector('.status-text');
  target.textContent = msg;
  els.err.className = 'errorbar show ' + kind;
  els.err.style.display = 'flex';
  clearTimeout(showError.t);
  if (kind !== 'busy') showError.t = setTimeout(hideStatus, kind === 'error' ? 6500 : 4600);
}
function readerEscape(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
}
function toggleReaderTheme() {
  const root = document.documentElement,
    current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
    next = current === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try {
    localStorage.setItem('theme', next);
  } catch (_e) {}
}

function clearVisualFocusAnchor() {
  visualFocusAnchor = null;
}
function readerWelcomeMarkup() {
  return trUI(
    '<div class="reader-start"><div class="reader-start-head"><div class="reader-start-eyebrow">GET STARTED</div><h2>Read and ask side by side</h2><p>Ask a question without losing your place in a paper or lecture.</p></div><div class="reader-start-guide-slot"></div><section class="reader-start-detail"><div class="reader-start-label">CLOSE READING</div><h3>Select a passage</h3><p>Highlight a sentence, ask about a figure or turn on live translation to read a passage in another language.</p><div class="reader-start-hint">Select text on the left or ask a question below <span aria-hidden="true">↗</span></div></section></div>',
    '<div class="reader-start"><div class="reader-start-head"><div class="reader-start-eyebrow">阅读起点</div><h2>从全篇到一段</h2><p>左侧读原文，右侧梳理思路、追问细节。</p></div><div class="reader-start-guide-slot"></div><section class="reader-start-detail"><div class="reader-start-label">选段细读</div><h3>划选或提问</h3><p>在左侧划中原文，即时翻译；也可以直接提问，读懂概念、公式和研究思路。</p><div class="reader-start-hint">划中左侧原文，或在下方输入问题 <span aria-hidden="true">↗</span></div></section></div>',
  );
}
function textOf(items) {
  return items
    .map((x) => x.str || '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function fitScale(width) {
  const viewerWidth = els.viewer.getBoundingClientRect().width || els.viewer.clientWidth,
    columnWidth = els.viewer.closest('.document-side')?.getBoundingClientRect().width || viewerWidth,
    available = Math.max(320, Math.min(viewerWidth, columnWidth) - 42);
  return Math.min(3.2, available / width) * zoom;
}
function renderPixelRatio(scale, width = 1000, height = 1400) {
  const device = Math.min(window.devicePixelRatio || 1, 2),
    pixelBudget = Math.sqrt(4000000 / Math.max(1, width * height));
  return Math.max(0.6, Math.min(device, pixelBudget));
}
const splitKey = 'topsight-reader-split-v1',
  splitDefault = 0.6,
  splitGap = 10;
function savedSplitRatio() {
  try {
    const value = Number(localStorage.getItem(splitKey));
    return value >= 0.35 && value <= 0.7 ? value : splitDefault;
  } catch (_e) {
    return splitDefault;
  }
}
function applySplitRatio(ratio, persist = false) {
  if (matchMedia('(max-width:820px)').matches) {
    els.desk.style.removeProperty('grid-template-columns');
    return;
  }
  const total = els.desk.clientWidth;
  if (!total) return;
  const minDoc = 440,
    minChat = 360,
    maxDoc = Math.max(minDoc, total - splitGap - minChat),
    left = Math.max(
      minDoc,
      Math.min(maxDoc, total * Math.max(0.35, Math.min(0.7, Number(ratio) || splitDefault))),
    ),
    actual = left / total;
  els.desk.style.gridTemplateColumns =
    Math.round(left) + 'px ' + splitGap + 'px minmax(' + minChat + 'px,1fr)';
  els.splitter.setAttribute('aria-valuenow', String(Math.round(actual * 100)));
  if (persist)
    try {
      localStorage.setItem(splitKey, String(actual));
    } catch (_e) {}
}
function finishSplitResize() {
  if (pdf) {
    els.viewer.scrollLeft = 0;
    resizePages();
  }
}
let splitDrag = null;
function beginSplit(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const box = els.desk.getBoundingClientRect();
  splitDrag = { pointerId: e.pointerId, left: box.left, width: box.width, x: e.clientX, raf: 0 };
  els.splitter.setPointerCapture?.(e.pointerId);
  els.splitter.classList.add('dragging');
  document.body.classList.add('split-resizing');
  els.tools.classList.remove('show');
}
function moveSplit(e) {
  if (!splitDrag || e.pointerId !== splitDrag.pointerId) return;
  splitDrag.x = e.clientX;
  if (splitDrag.raf) return;
  splitDrag.raf = requestAnimationFrame(() => {
    if (!splitDrag) return;
    splitDrag.raf = 0;
    applySplitRatio((splitDrag.x - splitDrag.left) / splitDrag.width);
  });
}
function endSplit(e) {
  if (!splitDrag || e.pointerId !== splitDrag.pointerId) return;
  const ratio = (e.clientX - splitDrag.left) / splitDrag.width;
  splitDrag = null;
  try {
    els.splitter.releasePointerCapture?.(e.pointerId);
  } catch (_e) {}
  els.splitter.classList.remove('dragging');
  document.body.classList.remove('split-resizing');
  applySplitRatio(ratio, true);
  finishSplitResize();
}
function cancelSplit(e) {
  if (!splitDrag || e.pointerId !== splitDrag.pointerId) return;
  splitDrag = null;
  els.splitter.classList.remove('dragging');
  document.body.classList.remove('split-resizing');
  applySplitRatio(savedSplitRatio());
  finishSplitResize();
}
function resetSplit() {
  applySplitRatio(splitDefault, true);
  finishSplitResize();
}
function keySplit(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const step = (e.shiftKey ? 60 : 24) / Math.max(1, els.desk.clientWidth),
    ratio =
      els.viewer.closest('.document-side').getBoundingClientRect().width / Math.max(1, els.desk.clientWidth) +
      (e.key === 'ArrowLeft' ? -step : step);
  applySplitRatio(ratio, true);
  clearTimeout(keySplit.t);
  keySplit.t = setTimeout(finishSplitResize, 160);
}
// Keep automatic page translation paused while the PDF layout and units are unreliable.
const bilingualAllowed = false;
function setControls(on) {
  readerNavigation?.sync();
  els.zin.disabled = !on;
  els.zout.disabled = !on;
  els.visualBox.disabled = !on || asking || !documentApproved;
  els.formulaBox.disabled = !on || asking || !documentApproved;
  els.formulaList
    .querySelectorAll('.formula-range-edit')
    .forEach((button) => (button.disabled = !on || asking || !documentApproved));
  if (els.formulaContinue) els.formulaContinue.disabled = !on || asking || !documentApproved;
  if (els.formulaBatchToggle)
    els.formulaBatchToggle.disabled =
      asking || formulaWordExporting || recordWordExporting || !formulaRecords.some(formulaRecordExportable);
  if (els.formulaUpload) els.formulaUpload.disabled = asking;
  if (els.formulaPaste) els.formulaPaste.disabled = asking;
  if (els.formulaPasteSave) els.formulaPasteSave.disabled = asking;
  if (els.translationBatchToggle)
    els.translationBatchToggle.disabled = !on || asking || recordWordExporting || !translationGroups().length;
  els.modelQuick.disabled = asking;
  els.modelDeep.disabled = asking;
  els.fullTextSearch.disabled = !on;
  els.undo.disabled = !on || !annotationUndo.length;
  els.redo.disabled = !on || !annotationRedo.length;
  if (els.guideTab) els.guideTab.disabled = !on;
  const aiOn = on && documentApproved;
  els.q.disabled = !aiOn;
  els.send.disabled = !aiOn || asking;
  els.exp.disabled = !on || !annotations.length;
  $('bilingualtoggle').hidden = !bilingualAllowed || !on;
  $('bilingualtoggle').disabled = !bilingualAllowed || !on || !documentApproved;
  syncReaderToolbar();
}
function clearGuideHighlight() {
  guideQuoteJob++;
  guideQuoteAbort?.abort();
  guideQuoteAbort = null;
  guideActiveButton?.setAttribute('aria-expanded', 'false');
  guideActiveButton = null;
  guideActiveActions = null;
  els.guideContent.querySelectorAll('.guide-quote').forEach((node) => node.remove());
  try {
    CSS.highlights?.delete('reader-guide-source');
  } catch (_e) {}
  guideActiveRange = null;
  guideActiveSection = -1;
  els.guideReturn.hidden = true;
}
function resetGuideState() {
  clearTimeout(guidePollTimer);
  guidePollTimer = 0;
  guidePollCount = 0;
  guideSeq++;
  guideStartRequested = false;
  guideEnqueuePending = false;
  guideHasReport = false;
  clearGuideHighlight();
  guideQuoteCache.clear();
  els.guideContent.replaceChildren();
  els.guideContent.hidden = true;
  els.guideExport.hidden = true;
  els.guideSaved.hidden = true;
  els.guideAction.hidden = true;
  delete els.guideState.dataset.message;
  els.guideState.dataset.phase = 'idle';
  els.guideState.removeAttribute('aria-busy');
  els.guideState.hidden = false;
  els.guideState.textContent = trUI(
    'Open a document to create a guide.',
    '打开文献后，可以从这里开始辅助导读。',
  );
  if (els.chatSide.dataset.panel === 'guide') switchPanel('chat');
}
function updateGuideAccess() {
  const available = !!pdf,
    welcome = els.log.querySelector('#welcome');
  els.guideTab.hidden = !available;
  els.guideTab.disabled = !available;
  if (!available && els.chatSide.dataset.panel === 'guide') switchPanel('chat');
  let card = welcome?.querySelector('.reader-guide-entry');
  if (!available) {
    card?.remove();
    return;
  }
  if (!card && welcome) {
    card = document.createElement('section');
    card.className = 'reader-guide-entry';
    card.innerHTML = trUI(
      '<div class="reader-start-label">THE BIG PICTURE</div><h3>Reading guide</h3><p>Explore the question, method, results and limitations. Follow the page links to check the evidence.</p><button type="button"></button><small></small>',
      '<div class="reader-start-label">全篇脉络</div><h3>辅助导读</h3><p>沿论文结构看清问题、方法、发现与边界；点击页码，随时回到左侧原文。</p><button type="button"></button><small></small>',
    );
    (welcome.querySelector('.reader-start-guide-slot') || welcome).appendChild(card);
    card.querySelector('button').onclick = () => {
      switchPanel('guide');
      void startGuide();
    };
  }
  if (card) {
    card.querySelector('button').textContent = active?.guide
      ? trUI('Open guide ↗', '打开辅助导读 ↗')
      : trUI('Create guide ↗', '生成辅助导读 ↗');
    card.querySelector('small').textContent = trUI(
      'Uses your model. The guide stays on this device.',
      '使用自配模型，导读保存在本机。',
    );
  }
}
function guideMessage(message, showAction = false, phase = 'idle') {
  els.guideState.hidden = false;
  els.guideState.dataset.phase = phase;
  els.guideState.setAttribute('aria-busy', String(phase === 'working'));
  if (els.guideState.dataset.message !== message || !els.guideState.firstChild) {
    els.guideState.dataset.message = message;
    els.guideState.replaceChildren();
    if (phase === 'working') {
      const halo = document.createElement('span');
      halo.className = 'guide-halo';
      halo.setAttribute('aria-hidden', 'true');
      els.guideState.appendChild(halo);
    }
    const copy = document.createElement('span');
    copy.className = 'guide-state-copy';
    copy.textContent = message;
    els.guideState.appendChild(copy);
  }
  els.guideAction.hidden = !showAction;
  if (showAction) els.guideAction.textContent = trUI('Create guide', '生成辅助导读');
  els.guideSaved.hidden = true;
  els.guideContent.hidden = true;
  els.guideExport.hidden = true;
}
function renderGuide(review) {
  guideHasReport = true;
  guideStartRequested = false;
  guidePollCount = 0;
  els.guideState.setAttribute('aria-busy', 'false');
  els.guideState.hidden = true;
  els.guideAction.hidden = true;
  els.guideSaved.hidden = Boolean(review.sample);
  els.guideExport.hidden = false;
  clearGuideHighlight();
  const area = els.guideContent;
  area.replaceChildren();
  area.hidden = false;
  const add = (tag, css, value, parent = area) => {
    const node = document.createElement(tag);
    if (css) node.className = css;
    node.textContent = String(value || '');
    parent.appendChild(node);
    return node;
  };
  add(
    'p',
    'guide-scope',
    trUI('Sampled ', '摘录来自 ') +
      Number(review.readable_pages || 0) +
      '/' +
      Number(review.page_count || 0) +
      trUI(' pages. ', ' 页。') +
      (review.sample
        ? trUI(' Prewritten guide · No API call.', ' 预写示例，未调用 API。')
        : String(review.quality_note || '')),
  );
  add('p', '', review.opening);
  const sources = new Map((review.evidence || []).map((item) => [item.id, item]));
  for (const [index, section] of (review.sections || []).entries()) {
    const block = add('section', 'guide-section', '');
    block.dataset.guideSection = String(index);
    add('h3', '', section.heading, block);
    add('p', '', section.body, block);
    const refs = add('div', 'guide-refs', '', block);
    const links = (section.evidence_ids || []).map((id) => sources.get(id)).filter(Boolean);
    if (!links.length)
      add(
        'small',
        'unlinked-source',
        trUI('No source linked · Check the PDF', '无可核对出处 · 请查阅原文'),
        refs,
      );
    for (const [n, source] of links.entries()) {
      const page = Number(source.page);
      const suffix = links.filter((x) => x.page === page).length > 1 ? ' · ' + (n + 1) : '';
      const button = add(
        'button',
        '',
        trUI('p. ', '原文第 ') + page + trUI('', ' 页') + suffix + ' ↗',
        refs,
      );
      button.title = source.quote;
      button.type = 'button';
      button.setAttribute('aria-expanded', 'false');
      button.onclick = () => void jumpToGuideEvidence(source, index, block, button);
    }
  }
  const closing = add('section', 'guide-closing', '');
  add('h3', '', trUI('After reading', '读完之后'), closing);
  add('p', '', review.closing, closing);
  if (!review.sample) {
    const again = add('button', 'guide-again', trUI('Regenerate guide', '重新生成导读'), closing);
    again.type = 'button';
    again.onclick = () => void startGuide(true);
  }
}
function guideKey(value) {
  return Array.from(
    String(value || '')
      .normalize('NFKC')
      .toLocaleLowerCase(),
  )
    .filter((char) => /[\p{L}\p{N}]/u.test(char))
    .join('');
}
function guideSourceRange(layer, quote) {
  const nodes = [],
    walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) if (node.data) nodes.push(node);
  let text = '',
    positions = [];
  for (const item of nodes)
    for (let offset = 0; offset < item.data.length; offset++) {
      const normalized = item.data[offset].normalize('NFKC').toLocaleLowerCase();
      for (const char of normalized)
        if (/[\p{L}\p{N}]/u.test(char)) {
          text += char;
          positions.push({ node: item, offset });
        }
    }
  const target = guideKey(quote);
  let at = -1,
    length = 0;
  for (const size of [Math.min(120, target.length), 70, 45]) {
    const part = target.slice(0, size);
    if (part.length >= 12 && (at = text.indexOf(part)) >= 0) {
      length = part.length;
      break;
    }
  }
  if (at < 0) return null;
  while (length < target.length && text[at + length] === target[length]) length++;
  const first = positions[at],
    last = positions[at + length - 1],
    range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}
function guideTranslationTarget(source, range) {
  const no = Number(source.page),
    state = pageStates.get(no);
  const geometry =
    state && range ? selectionGeometry(state, [...range.getClientRects()], true) : { rects: [], quads: [] };
  const rects = geometry.rects.length ? geometry.rects : [{ x: 0.04, y: 0.04, w: 0.92, h: 0.88 }];
  const text = String(source.quote || '');
  return {
    page: no,
    endPage: no,
    text,
    rawText: text,
    pages: [{ page: no, text, rawText: text, rects, quads: geometry.quads }],
  };
}
function guideQuoteActions(source, quote, range) {
  const footer = document.createElement('div'),
    highlight = document.createElement('button'),
    save = document.createElement('button');
  const translationKey = 'guide:translation:' + String(source.id || ''),
    highlightKey = 'guide:highlight:' + String(source.id || '');
  let translated = '';
  footer.className = 'guide-quote-actions';
  highlight.type = save.type = 'button';
  highlight.className = 'guide-quote-highlight';
  save.className = 'guide-quote-save';
  const existingTranslation = () =>
    annotations.find((item) => item.kind === 'translation' && item.sourceKey === translationKey);
  const existingHighlight = () =>
    annotations.find((item) => item.kind === 'highlight' && item.sourceKey === highlightKey);
  const sync = () => {
    const marked = !!existingHighlight();
    highlight.setAttribute('aria-pressed', String(marked));
    highlight.textContent = marked
      ? trUI('Remove highlight', '取消高亮')
      : trUI('Keep highlight', '保持高亮');
    highlight.disabled = !range;
    highlight.title = range
      ? marked
        ? trUI('Remove the saved highlight for this source', '取消这条出处已保存的高亮')
        : trUI('Save the original highlight with this document', '将左侧原文高亮保留在本设备阅读记录中')
      : trUI('Could not locate this passage precisely.', '这条原文暂时无法精确定位');
    const saved = existingTranslation();
    save.disabled = !saved && !translated;
    save.textContent = saved
      ? trUI('View translation ↗', '查看翻译记录 ↗')
      : trUI('Save translation', '保存到翻译');
    save.title = saved
      ? trUI('View or edit the translation in Translations', '在翻译栏目查看或编辑译文')
      : range
        ? trUI(
            'Save this translation for editing or export',
            '保存这段译文，之后可在翻译栏目查看、编辑和导出',
          )
        : trUI(
            'Save the translation and page number. Exact passage unavailable.',
            '保存译文及来源页码；这条原文暂时无法精确定位',
          );
  };
  highlight.addEventListener('click', () => {
    if (!range) return;
    const old = existingHighlight();
    if (old) {
      commitAnnotations(annotations.filter((item) => item.sourceKey !== highlightKey));
      try {
        if (CSS.highlights && window.Highlight)
          CSS.highlights.set('reader-guide-source', new Highlight(range));
      } catch (_e) {}
    } else {
      addAnnotation(guideTranslationTarget(source, range), '', 'commentary', {
        sourceKey: highlightKey,
        preserveSelection: true,
      });
      try {
        CSS.highlights?.delete('reader-guide-source');
      } catch (_e) {}
    }
    sync();
  });
  save.addEventListener('click', () => {
    const old = existingTranslation();
    if (old) {
      switchPanel('translations');
      const card = els.translationList.querySelector(
        '[data-group="' + CSS.escape(old.groupId || old.id) + '"]',
      );
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (!translated) return;
    const target = guideTranslationTarget(source, range),
      aligned = translationTextWithSourceParagraphs(target.rawText, translated, target.pages);
    if (!range) {
      target.pages[0].rects = [];
      target.pages[0].quads = [];
    }
    const groupId = addAnnotation(target, aligned, 'translation', {
      sourceKey: translationKey,
      preserveSelection: true,
    });
    if (groupId) {
      sync();
      showError(
        trUI('Saved. View and edit it in Translations.', '已保存到“翻译”，可在翻译栏目查看和编辑。'),
        'success',
      );
    }
  });
  footer.append(highlight, save);
  quote.appendChild(footer);
  sync();
  return {
    ready(answer) {
      translated = String(answer || '');
      sync();
    },
    sync,
  };
}
async function translateGuideQuote(source, quote, body, range, job, actions) {
  const text = String(source.quote || '').trim(),
    key = docKey + '|' + String(source.id || '') + '|' + text;
  if (isPrimarilyChinese(text)) {
    body.textContent = text;
    return;
  }
  const saved = annotations.find(
    (item) =>
      item.kind === 'translation' && item.sourceKey === 'guide:translation:' + String(source.id || ''),
  );
  if (saved) {
    renderTranslationAnswer(body, saved.note);
    actions.ready(saved.note);
    return;
  }
  const cached = guideQuoteCache.get(key);
  if (cached) {
    renderTranslationAnswer(body, cached);
    actions.ready(cached);
    return;
  }
  const controller = new AbortController();
  guideQuoteAbort = controller;
  const requestDocKey = docKey,
    requestVersion = documentInteractionVersion;
  const current = () =>
    job === guideQuoteJob &&
    !controller.signal.aborted &&
    quote.isConnected &&
    requestBelongsToCurrentDocument(requestDocKey, requestVersion);
  let requestId = '',
    sent = false,
    answer = '';
  try {
    const material = await liveTranslationMaterial(guideTranslationTarget(source, range));
    if (!current()) return;
    requestId = newReaderRequestId('reader-guide-quote');
    sent = true;
    const result = await readerAskStream(
      { ...material, request_id: requestId },
      (event, data) => {
        if (!current()) return;
        if (event === 'delta') {
          answer += String(data.text || '');
          renderTranslationAnswer(body, answer, true);
        }
        if (event === 'reset') {
          answer = '';
          body.textContent = trUI('Translating passage…', '正在翻译这段原文……');
        }
      },
      { signal: controller.signal },
    );
    if (!current()) {
      return;
    }

    if (result.partial) {
      body.textContent = trUI(
        'Translation incomplete. Collapse and reopen to retry. The source is still visible.',
        '译文尚未完整生成。可收起后再次打开重试，左侧原文仍可查看。',
      );
      return;
    }
    renderTranslationAnswer(body, result.answer);
    guideQuoteCache.set(key, result.answer);
    actions.ready(result.answer);
  } catch (_error) {
    if (current())
      body.textContent = trUI(
        'Translation unavailable. Collapse and reopen to try again.',
        '这段译文暂时无法生成。可收起后重试，左侧原文仍可查看。',
      );
  } finally {
    if (guideQuoteAbort === controller) guideQuoteAbort = null;
  }
}
async function jumpToGuideEvidence(source, index, block, button) {
  const no = Number(source.page),
    key = docKey;
  if (!pdf || !Number.isInteger(no) || no < 1 || no > pdf.numPages) return;
  if (bilingualActive) setBilingualMode(false);
  if (guideActiveButton === button) {
    clearGuideHighlight();
    return;
  }
  clearGuideHighlight();
  guideActiveButton = button;
  button.setAttribute('aria-expanded', 'true');
  guideActiveSection = index;
  const job = guideQuoteJob,
    quote = document.createElement('div'),
    label = document.createElement('div'),
    body = document.createElement('div');
  quote.className = 'guide-quote';
  label.className = 'guide-quote-label';
  body.className = 'guide-quote-body';
  label.textContent = trUI('Original · p. ', '原文 · 第 ') + no + trUI('', ' 页');
  body.textContent = source.quote;
  quote.append(label, body);
  block.appendChild(quote);
  pageNo = no;
  updatePageLabel();
  await renderPage(no);
  if (job !== guideQuoteJob || key !== docKey || !pdf) return;
  scrollReaderPage(no, { behavior: 'auto' });
  syncViewport('light');
  const state = pageStates.get(no),
    range = state?.rendered && state.layer ? guideSourceRange(state.layer, source.quote) : null;
  if (range) {
    guideActiveRange = range;
    if (
      !annotations.some(
        (item) =>
          item.kind === 'highlight' && item.sourceKey === 'guide:highlight:' + String(source.id || ''),
      )
    )
      try {
        if (CSS.highlights && window.Highlight)
          CSS.highlights.set('reader-guide-source', new Highlight(range));
      } catch (_e) {}
    const rect = range.getBoundingClientRect(),
      viewer = els.viewer.getBoundingClientRect();
    els.viewer.scrollTop += rect.top - viewer.top - els.viewer.clientHeight * 0.34;
  }
  els.guideReturn.hidden = false;
  if (matchMedia('(max-width:820px)').matches)
    els.viewer.closest('.document-side')?.scrollIntoView({ behavior: 'auto', block: 'start' });
  const actions = guideQuoteActions(source, quote, range);
  guideActiveActions = actions;
  if (!useDemo() && !isPrimarilyChinese(source.quote)) {
    const translate = action(trUI('Translate passage', '翻译这段'), async () => {
      if (!apiReady()) return;
      await translateGuideQuote(source, quote, body, range, job, actions);
    });
    quote.append(translate);
  }
}
function returnToGuide() {
  if (!pdf) return;
  switchPanel('guide');
  const section = els.guideContent.querySelector('[data-guide-section="' + guideActiveSection + '"]');
  section?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
}
function setAnswerModel(value) {
  if (asking) return;
  answerModel = value === 'deep' ? 'deep' : 'quick';
  els.modelQuick.classList.toggle('active', answerModel === 'quick');
  els.modelDeep.classList.toggle('active', answerModel === 'deep');
  els.modelQuick.setAttribute('aria-checked', String(answerModel === 'quick'));
  els.modelDeep.setAttribute('aria-checked', String(answerModel === 'deep'));
  els.q.placeholder =
    answerModel === 'deep'
      ? trUI('Ask a detailed question about this paper…', '围绕当前文献深入提问……')
      : trUI('Ask about this document…', '围绕当前文献自由提问……');
}
function localDocumentBlocked(_text) {
  return false;
}
function recordLocalBlock() {}
async function preflightDocument(doc, seq, preferredPages = [], targetTexts = pageTexts) {
  const preferred = [
    ...new Set(
      [1, ...preferredPages, 2, 3]
        .map(Number)
        .filter((no) => Number.isInteger(no) && no >= 1 && no <= doc.numPages),
    ),
  ];
  let chars = 0;
  for (const no of preferred) {
    if (seq !== openGeneration) throw new Error('cancelled');
    const page = await doc.getPage(no),
      content = await page.getTextContent(),
      text = textOf(content.items);
    if (seq !== openGeneration) throw new Error('cancelled');
    targetTexts[no] = text;
    chars += text.length;
    if (localDocumentBlocked(text)) return { allowed: false, readable: false };
    if (chars >= 20) return { allowed: true, readable: true };
    await delay(0);
  }
  // A cover or scanned opening may be empty; look for readable content elsewhere.
  for (let no = 1; no <= doc.numPages; no++) {
    if (no in targetTexts) continue;
    if (seq !== openGeneration) throw new Error('cancelled');
    const page = await doc.getPage(no),
      content = await page.getTextContent(),
      text = textOf(content.items);
    if (seq !== openGeneration) throw new Error('cancelled');
    targetTexts[no] = text;
    chars += text.length;
    if (localDocumentBlocked(text)) return { allowed: false, readable: false };
    if (chars >= 20) return { allowed: true, readable: true };
    await delay(0);
  }
  return { allowed: true, readable: chars >= 20 };
}
async function warmReadingText(doc, seq, targetTexts) {
  await delay(300);
  for (let no = 1; no <= doc.numPages; no++) {
    if (seq !== openGeneration || pdf !== doc) return;
    if (no in targetTexts) continue;
    if (document.visibilityState === 'hidden' || selecting) {
      await delay(400);
      no--;
      continue;
    }
    try {
      const page = await doc.getPage(no),
        content = await page.getTextContent();
      if (seq !== openGeneration || pdf !== doc) return;
      if (!(no in targetTexts)) targetTexts[no] = textOf(content.items);
    } catch (_e) {
      /* An unreadable page remains visibly outside search coverage. */
    }
    if (fullTextSearchQuery && !els.fullTextSearchPanel.hidden && no % 5 === 0) renderFullTextSearch();
    await delay(35);
  }
  if (seq === openGeneration && pdf === doc) {
    readerNavigation?.sync();
    if (fullTextSearchQuery) renderFullTextSearch();
  }
}
function requestBelongsToCurrentDocument(key, version) {
  return !!key && key === docKey && version === documentInteractionVersion;
}
function readingHistoryTime(value) {
  try {
    return new Intl.DateTimeFormat(trUI('en-US', 'zh-CN'), {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch (_e) {
    return trUI('Just now', '刚刚');
  }
}
function scheduleReadingRecord() {
  clearTimeout(scheduleReadingRecord.timer);
  scheduleReadingRecord.timer = setTimeout(saveReadingRecord, 350);
}
function scrollReaderPage(no, { behavior = 'auto', block = 'start', ratio = null } = {}) {
  const state = pageStates.get(no);
  if (!state) return;
  let top = state.wrap.offsetTop;
  if (Number.isFinite(ratio))
    top += state.wrap.offsetHeight * Math.max(0, Math.min(1, ratio)) - els.viewer.clientHeight * 0.3;
  else if (block === 'center') top += (state.wrap.offsetHeight - els.viewer.clientHeight) / 2;
  top = Math.max(0, top);
  if (behavior === 'smooth' && els.viewer.scrollTo) els.viewer.scrollTo({ top, behavior: 'smooth' });
  else els.viewer.scrollTop = top;
  document.body.scrollLeft = 0;
  if (document.scrollingElement) document.scrollingElement.scrollLeft = 0;
}
function formulaRecordValid(record) {
  return (
    !!record &&
    Number.isInteger(record.page) &&
    Array.isArray(record.pages) &&
    ['available', 'confirmed', 'verified', 'review', 'conflict', 'no_formula'].includes(record.status)
  );
}
function neutralFormulaMessage() {
  return '';
}
function normalizeFormulaRecord(record) {
  const copy = { ...record },
    legacyInternal =
      Object.prototype.hasOwnProperty.call(copy, 'provider') ||
      Object.prototype.hasOwnProperty.call(copy, 'reviewer') ||
      Object.prototype.hasOwnProperty.call(copy, 'confidence');
  if (typeof copy.followupReady !== 'boolean')
    copy.followupReady = !!copy.nativeEdited || ['confirmed', 'verified'].includes(copy.status);
  copy.message = '';
  copy.nativeHtml = legacyInternal ? '' : String(copy.nativeHtml || '');
  copy.nativeWarnings = [];
  copy.uncertain = [];
  copy.corrections = [];
  delete copy.provider;
  delete copy.reviewer;
  delete copy.confidence;
  return copy;
}
let formulaDeletionLoading = false,
  formulaDeletionLoadVersion = 0;
function updatePageLabel() {
  els.num.hidden = !pdf;
  els.num.textContent = pdf ? pageNo + ' / ' + pdf.numPages : '— / —';
  syncReaderToolbar();
}
function shell(no, width, height) {
  const scale = fitScale(width),
    wrap = document.createElement('div');
  wrap.className = 'pagewrap';
  wrap.dataset.page = no;
  wrap.style.width = width * scale + 'px';
  wrap.style.height = height * scale + 'px';
  wrap.innerHTML =
    trUI(
      '<canvas></canvas><div class="textLayer"></div><div class="annotationLayer"></div><div class="loading-page">Scroll here to load</div><div class="page-label">p. ',
      '<canvas></canvas><div class="textLayer"></div><div class="annotationLayer"></div><div class="loading-page">滚动到此处加载</div><div class="page-label">第 ',
    ) +
    no +
    trUI('</div>', ' 页</div>');
  els.pages.appendChild(wrap);
  pageStates.set(no, {
    wrap,
    canvas: wrap.querySelector('canvas'),
    layer: wrap.querySelector('.textLayer'),
    ann: wrap.querySelector('.annotationLayer'),
    load: wrap.querySelector('.loading-page'),
    baseWidth: width,
    baseHeight: height,
    viewport: null,
    textRows: null,
    rendered: false,
    rendering: false,
  });
}

function documentExt(name) {
  const match = String(name || '')
    .toLowerCase()
    .match(/\.(pdf|doc|docx|ppt|pptx)$/);
  return match ? '.' + match[1] : '';
}
async function documentContentHash(bytes) {
  try {
    if (crypto?.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes),
        hex = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
      if (hex) return 'sha256-' + hex;
    }
  } catch (_e) {}
  return '';
}
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function readerDeadline(promise, ms, message, onTimeout) {
  let timer,
    finished = false;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      if (finished) return;
      const error = new Error(message);
      error.readerTimeout = true;
      try {
        onTimeout?.();
      } catch (_e) {}
      reject(error);
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => {
    finished = true;
    clearTimeout(timer);
  });
}
function cancelReaderTask(task) {
  try {
    const pending = task?.destroy?.();
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch (_e) {}
}
async function responseJson(response) {
  try {
    return await response.json();
  } catch (_e) {
    return { ok: false, msg: trUI('Unrecognized service response.', '服务返回了无法识别的结果') };
  }
}
function newReaderRequestId(prefix = 'reader') {
  return (
    prefix +
    '-' +
    (crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10))
  );
}
function waitForReaderRetry(signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 650);
    if (signal)
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException(trUI('Request canceled.', '请求已取消'), 'AbortError'));
        },
        { once: true },
      );
  });
}
async function openPdfFile(file, prepared = null) {
  if (!file) return;
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    showError(trUI('Choose a PDF file.', '请选择 PDF 文件。'));
    return;
  }
  if (file.size > 80 * 1024 * 1024) {
    showError(
      trUI('This PDF exceeds 80 MiB. Compress it before opening.', '这份 PDF 超过 80 MB，请先压缩后再打开。'),
    );
    return;
  }
  if (asking) {
    showError(
      trUI(
        'Wait for the current answer before switching papers.',
        '当前 AI 请求尚未完成，为避免串文献，请等回答结束后再换一篇。',
      ),
      'error',
    );
    return;
  }
  setBilingualMode(false);
  bilingualCache.clear();
  setLiveTranslate(false, false);
  if (active && active.page !== pageNo) saveReadingRecord();
  const seq = ++openGeneration,
    oldPdf = pdf,
    oldTask = currentTask,
    hadPdf = !!oldPdf,
    oldName = els.name.textContent,
    oldScan = els.scan.textContent;
  let loadingTask = null,
    nextPdf = null;
  const stale = () => seq !== openGeneration;
  const discardNext = () => cancelReaderTask(loadingTask);
  const restorePrevious = () => {
    els.scan.textContent = oldScan;
    if (hadPdf && pdf === oldPdf) {
      els.name.textContent = oldName;
      updatePageLabel();
      setControls(true);
    } else {
      pdf = null;
      originalBytes = null;
      documentApproved = false;
      pageStates.clear();
      pageTexts = {};
      els.pages.replaceChildren();
      els.pages.hidden = true;
      els.drop.hidden = false;
      els.name.textContent = trUI('No document open', '尚未打开文献');
      els.num.textContent = '— / —';
      setControls(false);
    }
  };
  try {
    els.name.textContent = trUI('Checking ', '正在检查 ') + file.name;
    setControls(false);
    showError(
      trUI(
        'Checking the new PDF on this device before switching.',
        '正在本地检查新 PDF；确认可用后才会切换。',
      ),
      'busy',
    );
    els.scan.textContent = trUI('Reading local PDF', '正在读取本地 PDF');
    const bytes =
      prepared?.bytes instanceof Uint8Array
        ? prepared.bytes
        : new Uint8Array(
            await readerDeadline(
              file.arrayBuffer(),
              PDF_FILE_READ_TIMEOUT_MS,
              trUI(
                'Reading took too long. Choose the file again.',
                '这份 PDF 读取时间过长，请重新选择或换一篇。',
              ),
            ),
          );
    if (stale()) {
      discardNext();
      return;
    }
    els.scan.textContent = trUI('Opening document', '正在打开文献');
    const contentHash =
      prepared?.contentKey ||
      (await readerDeadline(
        documentContentHash(bytes),
        PDF_HASH_TIMEOUT_MS,
        trUI('Verification timed out. Choose the file again.', '这份 PDF 校验时间过长，请重新选择或换一篇。'),
      ));
    if (stale()) {
      discardNext();
      return;
    }
    const preservedBytes = bytes.slice();
    els.scan.textContent = trUI('Loading PDF pages', '正在解析 PDF 页面');
    loadingTask = pdfjsLib.getDocument({ data: bytes, ...readerPdfResources });
    nextPdf = await readerDeadline(
      loadingTask.promise,
      PDF_OPEN_TIMEOUT_MS,
      trUI(
        'Opening timed out. Try again or choose another PDF.',
        '这份 PDF 打开时间过长，请重新选择或换一篇。',
      ),
      () => cancelReaderTask(loadingTask),
    );
    if (stale()) {
      discardNext();
      return;
    }
    const nextKey =
        contentHash ||
        (nextPdf.fingerprints && nextPdf.fingerprints[0]) ||
        [file.name, file.size, file.lastModified].join('-'),
      nextRecord = await prepareLocal(nextKey, nextPdf.numPages, file, preservedBytes, prepared?.backup),
      resumePage = nextRecord.page,
      nextPageTexts = {};
    els.scan.textContent = trUI('Checking document', '正在检查文献是否可处理');
    const gate = await readerDeadline(
      preflightDocument(nextPdf, seq, [1, resumePage], nextPageTexts),
      PDF_PREFLIGHT_TIMEOUT_MS,
      trUI('Document check timed out. Try again.', '这份 PDF 检查时间过长，请重新选择或换一篇。'),
      () => cancelReaderTask(loadingTask),
    );
    if (stale()) {
      discardNext();
      return;
    }
    if (!gate.allowed) {
      recordLocalBlock();
      discardNext();
      restorePrevious();
      showError(
        hadPdf
          ? trUI(
              'This document cannot use the assistant. Your current paper and conversation are unchanged.',
              '新文档暂不支持 AI 伴读，已保留当前论文、选区和对话。',
            )
          : trUI(
              'AI is unavailable for this document. Try another file.',
              '当前文档暂不支持 AI 伴读，请更换其他文档。',
            ),
        'error',
      );
      return;
    }
    activate(nextRecord);
    generation++;
    documentInteractionVersion++;
    liveTranslationJob++;
    liveTranslationAbort?.abort();
    liveTranslationAbort = null;
    clearTimeout(scheduleReadingRecord.timer);
    clearVisualFocusAnchor();
    setVisualBoxMode(false, false);
    setFormulaBoxMode(false, false);
    clearSelection();
    annotationUndo = [];
    annotationRedo = [];
    previewSignatures.clear();
    pageStates.clear();
    pageTexts = nextPageTexts;
    els.pages.replaceChildren();
    els.viewer.scrollLeft = 0;
    documentApproved = true;
    currentRecordRemoved = false;
    currentTask = loadingTask;
    pdf = nextPdf;
    nextPdf = null;
    originalBytes = preservedBytes;
    docKey = nextKey;
    pageNo = resumePage;
    zoom = 1;
    fileName = file.name;
    history = active.history || [];
    resetGuideState();
    clearChat();
    els.scan.textContent = '';
    hideStatus();
    els.drop.hidden = true;
    els.pages.hidden = false;
    els.name.textContent = file.name;
    const first = await pdf.getPage(1),
      base = first.getViewport({ scale: 1 });
    for (let i = 1; i <= pdf.numPages; i++) shell(i, base.width, base.height);
    loadNotes();
    setControls(true);
    updatePageLabel();
    scrollReaderPage(pageNo);
    syncViewport();
    void warmReadingText(pdf, seq, pageTexts);
    cancelReaderTask(oldTask);
    updateGuideAccess();
    restoreChat();
    renderReadingHistory();
    if (!gate.readable)
      showError(
        trUI(
          'No text layer detected. You can still read and select figures.',
          '未检测到文字层，仍可阅读和框选图表。',
        ),
      );
    return true;
  } catch (e) {
    if (stale()) {
      discardNext();
      return;
    }
    discardNext();
    restorePrevious();
    if (e.message !== 'cancelled') {
      const failureMessage =
        e.localReason || e.readerTimeout
          ? e.message +
            (hadPdf
              ? trUI('Your current paper and conversation are unchanged.', '已保留当前论文、选区和对话。')
              : '')
          : hadPdf
            ? trUI(
                'Cannot open this PDF. Your paper and conversation are unchanged.',
                '新 PDF 暂时无法打开，已保留当前论文、选区和对话。',
              )
            : trUI(
                'Cannot open this PDF. Check for encryption or file damage.',
                '这份 PDF 暂时无法打开，请确认文件没有损坏或加密。',
              );
      showError(failureMessage, 'error');
    }
  }
}
async function openFile(file) {
  if (!file) return;
  const ext = documentExt(file.name);
  if (ext === '.pdf') {
    conversionGeneration++;
    return openPdfFile(file);
  }
  if (['.doc', '.docx', '.ppt', '.pptx'].includes(ext)) return convertOfficeFile(file);
  showError(trUI('Choose a PDF, Word or PowerPoint file.', '请选择 PDF、Word 或 PPT 文件。'));
}

const pageRenderQueue = [];
let activePageRenders = 0;
function acquirePageRender() {
  return new Promise((resolve) => {
    pageRenderQueue.push(resolve);
    drainPageRenders();
  });
}
function drainPageRenders() {
  while (activePageRenders < 2 && pageRenderQueue.length) {
    activePageRenders++;
    pageRenderQueue.shift()();
  }
}
function releasePageRender() {
  activePageRenders--;
  drainPageRenders();
}
async function renderPage(no, force = false) {
  const state = pageStates.get(no);
  if (!pdf || !state || (!force && state.rendered) || state.renderingGeneration === generation) return;
  const seq = generation,
    renderToken = (state.renderToken || 0) + 1;
  state.renderToken = renderToken;
  state.renderingGeneration = seq;
  if (!state.rendered) {
    state.load.style.display = 'flex';
    state.load.textContent = trUI('Loading page…', '正在打开这一页……');
  }
  await acquirePageRender();
  try {
    if (seq !== generation || renderToken !== state.renderToken || !pdf) return;
    const page = await pdf.getPage(no);
    if (seq !== generation || renderToken !== state.renderToken) return;
    const base = page.getViewport({ scale: 1 }),
      scale = fitScale(base.width),
      viewport = page.getViewport({ scale }),
      dpr = renderPixelRatio(scale, viewport.width, viewport.height),
      nextCanvas = document.createElement('canvas'),
      nextLayer = document.createElement('div');
    nextCanvas.width = Math.floor(viewport.width * dpr);
    nextCanvas.height = Math.floor(viewport.height * dpr);
    nextCanvas.style.width = viewport.width + 'px';
    nextCanvas.style.height = viewport.height + 'px';
    nextLayer.className = 'textLayer';
    nextLayer.style.setProperty('--total-scale-factor', scale);
    await page.render({
      canvasContext: nextCanvas.getContext('2d'),
      viewport,
      transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0],
    }).promise;
    if (seq !== generation || renderToken !== state.renderToken) return;
    const content = await page.getTextContent();
    pageTexts[no] = textOf(content.items);
    const textLayer = new pdfjsLib.TextLayer({ textContentSource: content, container: nextLayer, viewport });
    await textLayer.render();
    if (seq !== generation || renderToken !== state.renderToken) return;
    const previousCanvas = state.canvas,
      blendZoomCanvas = !!(
        state.viewport &&
        previousCanvas?.isConnected &&
        previousCanvas.width > 0 &&
        els.pages.classList.contains('zoom-committing')
      );
    state.baseWidth = base.width;
    state.baseHeight = base.height;
    state.viewport = viewport;
    state.wrap.style.setProperty('--total-scale-factor', scale);
    state.wrap.style.width = viewport.width + 'px';
    state.wrap.style.height = viewport.height + 'px';
    if (blendZoomCanvas) {
      for (const stale of state.wrap.querySelectorAll('canvas.zoom-canvas-stale')) stale.remove();
      previousCanvas.classList.add('zoom-canvas-stale');
      nextCanvas.classList.add('zoom-canvas-incoming');
      previousCanvas.after(nextCanvas);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (nextCanvas.isConnected) nextCanvas.classList.add('ready');
        }),
      );
      setTimeout(() => {
        if (previousCanvas.isConnected) previousCanvas.remove();
        nextCanvas.classList.remove('zoom-canvas-incoming', 'ready');
      }, 180);
    } else previousCanvas.replaceWith(nextCanvas);
    state.layer.replaceWith(nextLayer);
    state.canvas = nextCanvas;
    state.layer = nextLayer;
    state.ann.style.removeProperty('transform');
    state.ann.style.removeProperty('transform-origin');
    state.textRows = null;
    state.textRowsAnchor = null;
    state.rendered = true;
    state.load.style.display = 'none';
    pageTexts[no] = pageReadingText(state) || pageTexts[no];
    paintNotes(no);
    paintSearchHits(no);
    if (no === pageNo) updateScope();
  } catch (_e) {
    if (seq === generation && renderToken === state.renderToken) {
      state.load.textContent = trUI('Page unavailable', '这一页暂时无法显示');
      showError(trUI('Could not display a page.', '有一页暂时无法显示。'));
    }
  } finally {
    if (renderToken === state.renderToken) state.renderingGeneration = 0;
    releasePageRender();
  }
}
function unloadPage(no) {
  const s = pageStates.get(no);
  if (!s || !s.rendered) return;
  s.canvas.width = 0;
  s.canvas.height = 0;
  s.canvas.removeAttribute('style');
  s.layer.replaceChildren();
  s.ann.replaceChildren();
  s.viewport = null;
  s.textRows = null;
  s.textRowsAnchor = null;
  s.rendered = false;
  s.load.style.display = 'flex';
  s.load.textContent = trUI('Scroll here to load', '滚动到此处加载');
}
function nearestPage() {
  const y = els.viewer.scrollTop + els.viewer.clientHeight * 0.32;
  let best = 1;
  for (const [no, s] of pageStates) {
    if (s.wrap.offsetTop > y) break;
    best = no;
  }
  return best;
}
function syncViewport(mode = 'full') {
  if (!pdf || bilingualActive) return;
  const next = nearestPage(),
    changed = next !== pageNo;
  pageNo = next;
  if (changed || mode === 'full') updatePageLabel();
  if (changed) scheduleReadingRecord();
  const before = selecting ? (dragStart?.edgeDirection < 0 ? 5 : 3) : 1,
    after = selecting ? (dragStart?.edgeDirection > 0 ? 5 : 3) : 2;
  renderPage(pageNo);
  for (let i = Math.max(1, pageNo - before); i <= Math.min(pdf.numPages, pageNo + after); i++) renderPage(i);
  if (mode === 'unload' && !selecting)
    for (const [no] of pageStates) if (Math.abs(no - pageNo) > 4) unloadPage(no);
  if (mode === 'full' && !selecting) updateScope();
}
function scheduleSync() {
  if (zoomSettling) return;
  if (!scheduleSync.light)
    scheduleSync.light = setTimeout(() => {
      scheduleSync.light = 0;
      syncViewport('light');
    }, 60);
  clearTimeout(scheduleSync.idle);
  scheduleSync.idle = setTimeout(() => {
    scheduleSync.idle = 0;
    if (scheduleSync.light) {
      clearTimeout(scheduleSync.light);
      scheduleSync.light = 0;
    }
    syncViewport('full');
  }, 150);
  clearTimeout(scheduleSync.unload);
  scheduleSync.unload = setTimeout(() => {
    scheduleSync.unload = 0;
    syncViewport('unload');
  }, 700);
}
function readerGesturePoint(clientX, clientY) {
  const box = els.viewer.getBoundingClientRect(),
    x = Number(clientX),
    y = Number(clientY),
    safeX = Number.isFinite(x) && x >= box.left && x <= box.right ? x : box.left + box.width * 0.5,
    safeY = Number.isFinite(y) && y >= box.top && y <= box.bottom ? y : box.top + box.height * 0.46;
  return { x: safeX, y: safeY, viewerBox: box };
}
function zoomAnchor(clientX, clientY) {
  const point = readerGesturePoint(clientX, clientY),
    x = point.x,
    y = point.y,
    no = pageAtPoint(y, pageNo),
    state = pageStates.get(no),
    box = state?.wrap.getBoundingClientRect();
  return state && box
    ? {
        page: no,
        ratioX: Math.max(0, Math.min(1, (x - box.left) / Math.max(1, box.width))),
        ratioY: Math.max(0, Math.min(1, (y - box.top) / Math.max(1, box.height))),
        clientX: x,
        clientY: y,
      }
    : null;
}
function restoreZoomAnchor(anchor, keep) {
  const state = pageStates.get(keep);
  if (anchor && state) {
    const box = state.wrap.getBoundingClientRect(),
      top = els.viewer.scrollTop + box.top + box.height * anchor.ratioY - anchor.clientY,
      left = els.viewer.scrollLeft + box.left + box.width * anchor.ratioX - anchor.clientX;
    els.viewer.scrollTop = Math.max(0, top);
    els.viewer.scrollLeft = Math.max(0, left);
  } else scrollReaderPage(keep);
}
function cancelScheduledViewportSync() {
  for (const key of ['light', 'idle', 'unload', 'afterZoom']) {
    clearTimeout(scheduleSync[key]);
    scheduleSync[key] = 0;
  }
}
function resizePages(anchor = null) {
  if (!pdf) return;
  const keep = Math.max(1, Math.min(pdf.numPages, anchor?.page || pageNo)),
    token = ++zoomCommitToken;
  zoomSettling = true;
  cancelScheduledViewportSync();
  generation++;
  els.pages.classList.add('zoom-committing');
  for (const [, s] of pageStates) {
    const scale = fitScale(s.baseWidth),
      width = s.baseWidth * scale,
      height = s.baseHeight * scale,
      oldScale = s.viewport?.scale || scale,
      ratio = scale / Math.max(0.001, oldScale),
      hadRendered = s.rendered;
    s.wrap.style.setProperty('--total-scale-factor', scale);
    s.wrap.style.width = width + 'px';
    s.wrap.style.height = height + 'px';
    if (hadRendered) {
      s.canvas.style.width = width + 'px';
      s.canvas.style.height = height + 'px';
      s.ann.style.transformOrigin = '0 0';
      s.ann.style.transform = 'scale(' + ratio + ')';
      s.rendered = false;
      s.load.style.display = 'none';
    }
  }
  pageNo = keep;
  updatePageLabel();
  requestAnimationFrame(async () => {
    if (token !== zoomCommitToken) return;
    restoreZoomAnchor(anchor, keep);
    const stableJobs = [];
    stableJobs.push(renderPage(keep));
    for (let i = Math.max(1, keep - 1); i < keep; i++) stableJobs.push(renderPage(i));
    await Promise.allSettled(stableJobs);
    if (token !== zoomCommitToken) return;
    restoreZoomAnchor(anchor, keep);
    for (let i = keep + 1; i <= Math.min(pdf.numPages, keep + 2); i++) renderPage(i);
    pageNo = keep;
    updatePageLabel();
    els.pages.classList.remove('zoom-committing');
    zoomSettling = false;
    updateScope();
    scheduleReadingRecord();
  });
}
function clearPinchPreview() {
  if (pinchPreviewRaf) {
    cancelAnimationFrame(pinchPreviewRaf);
    pinchPreviewRaf = 0;
  }
  els.pages.style.removeProperty('transform');
  els.pages.style.removeProperty('transform-origin');
  els.pages.style.removeProperty('will-change');
}
function beginReaderPinch(clientX, clientY) {
  const point = readerGesturePoint(clientX, clientY);
  pinchAnchor = zoomAnchor(point.x, point.y);
  const box = els.pages.getBoundingClientRect();
  pinchOriginX = Math.max(0, Math.min(box.width, point.x - box.left));
  pinchOriginY = Math.max(0, Math.min(box.height, point.y - box.top));
  pinchOriginSet = true;
}
function previewReaderZoom(next) {
  pinchTargetZoom = Math.max(0.7, Math.min(2.5, Number(next) || zoom));
  if (pinchPreviewRaf) return;
  pinchPreviewRaf = requestAnimationFrame(() => {
    pinchPreviewRaf = 0;
    if (!pdf || Math.abs(pinchTargetZoom - zoom) < 0.001) {
      clearPinchPreview();
      return;
    }
    const ratio = pinchTargetZoom / zoom;
    els.pages.style.transformOrigin = pinchOriginX + 'px ' + pinchOriginY + 'px';
    els.pages.style.willChange = 'transform';
    els.pages.style.transform = 'scale(' + ratio + ')';
  });
}
function commitReaderPinch() {
  clearTimeout(pinchTimer);
  pinchTimer = 0;
  if (!pdf) {
    clearPinchPreview();
    pinchAnchor = null;
    pinchOriginSet = false;
    return;
  }
  const value = Math.max(0.7, Math.min(2.5, Number(pinchTargetZoom) || zoom)),
    anchor = pinchAnchor;
  clearPinchPreview();
  pinchAnchor = null;
  pinchOriginSet = false;
  if (Math.abs(value - zoom) < 0.002) return;
  zoom = value;
  pinchTargetZoom = value;
  resizePages(anchor);
}
function applyReaderZoom(next, clientY) {
  if (!pdf) return;
  clearTimeout(pinchTimer);
  pinchTimer = 0;
  clearPinchPreview();
  pinchAnchor = null;
  pinchOriginSet = false;
  const value = Math.max(0.7, Math.min(2.5, Number(next) || zoom));
  if (Math.abs(value - zoom) < 0.002) return;
  const point = readerGesturePoint(NaN, clientY),
    anchor = zoomAnchor(point.x, point.y);
  zoom = value;
  pinchTargetZoom = value;
  resizePages(anchor);
}
function queueReaderZoom(next, clientX, clientY) {
  if (!pinchOriginSet) beginReaderPinch(clientX, clientY);
  previewReaderZoom(next);
  clearTimeout(pinchTimer);
  pinchTimer = setTimeout(commitReaderPinch, 240);
}
function readerPinchWheel(e) {
  if (!pdf || selecting || (!e.ctrlKey && !gestureActive)) return false;
  e.preventDefault();
  if (gestureActive) return true;
  const base = pinchTimer ? pinchTargetZoom : zoom,
    delta = Math.max(-24, Math.min(24, Number(e.deltaY) || 0));
  queueReaderZoom(base * Math.exp(-delta * 0.0026), e.clientX, e.clientY);
  return true;
}
function readerGestureStart(e) {
  if (!pdf || selecting) return;
  clearTimeout(pinchTimer);
  pinchTimer = 0;
  clearPinchPreview();
  pinchOriginSet = false;
  gestureActive = true;
  gestureBaseZoom = zoom;
  pinchTargetZoom = zoom;
  beginReaderPinch(e.clientX, e.clientY);
  e.preventDefault();
}
function readerGestureChange(e) {
  if (!pdf || selecting) return;
  e.preventDefault();
  const raw = Math.max(0.45, Math.min(2.2, Number(e.scale) || 1)),
    damped = 1 + (raw - 1) * 0.58;
  queueReaderZoom(gestureBaseZoom * damped, e.clientX, e.clientY);
}
function readerGestureEnd(e) {
  if (!gestureActive) return;
  gestureActive = false;
  e.preventDefault();
  commitReaderPinch();
}

function simpleRect(r) {
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}
function caretAtPoint(x, y) {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) {
      const r = document.createRange();
      r.setStart(p.offsetNode, p.offset);
      r.collapse(true);
      return r;
    }
  }
  return null;
}
function shiftRect(r, dx, dy) {
  r.left += dx;
  r.right += dx;
  r.top += dy;
  r.bottom += dy;
}
function columnCanvasBounds(state, segment) {
  const box = state.wrap.getBoundingClientRect(),
    gutters = segment?.gutters || state.columnGutters || [],
    margin = Math.max(10, box.width * 0.035),
    gapPad = Math.max(2, box.width * 0.005),
    column = Math.max(0, Number(segment?.column) || 0),
    defaultLeft = column === 0 ? box.left + margin : (gutters[column - 1] ?? box.left) + gapPad,
    defaultRight = column >= gutters.length ? box.right - margin : (gutters[column] ?? box.right) - gapPad,
    left = Number.isFinite(segment?.left) ? Math.max(defaultLeft, segment.left - gapPad) : defaultLeft,
    right = Number.isFinite(segment?.right) ? Math.min(defaultRight, segment.right + gapPad) : defaultRight;
  return { left: Math.max(box.left, left), right: Math.min(box.right, right) };
}
function canvasInkRect(state, line) {
  if (!state?.canvas?.width || !line?.rect) return line?.rect || null;
  const box = state.wrap.getBoundingClientRect(),
    bounds = columnCanvasBounds(state, line.segment),
    left = Number.isFinite(line.fromX) ? Math.max(bounds.left, line.fromX) : bounds.left,
    right = Number.isFinite(line.toX) ? Math.min(bounds.right, line.toX) : bounds.right,
    top = Math.max(box.top, line.rect.top - 1.5),
    bottom = Math.min(box.bottom, line.rect.bottom + 1.5);
  if (right - left < 1 || bottom - top < 1) return line.rect;
  const scaleX = state.canvas.width / Math.max(1, box.width),
    scaleY = state.canvas.height / Math.max(1, box.height),
    x0 = Math.max(0, Math.floor((left - box.left) * scaleX)),
    x1 = Math.min(state.canvas.width, Math.ceil((right - box.left) * scaleX)),
    y0 = Math.max(0, Math.floor((top - box.top) * scaleY)),
    y1 = Math.min(state.canvas.height, Math.ceil((bottom - box.top) * scaleY));
  if (x1 <= x0 || y1 <= y0) return line.rect;
  let image;
  try {
    image = state.canvas
      .getContext('2d', { willReadFrequently: true })
      .getImageData(x0, y0, x1 - x0, y1 - y0);
  } catch (_e) {
    return line.rect;
  }
  let minX = image.width,
    maxX = -1;
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4,
        a = image.data[i + 3],
        lum = (image.data[i] * 3 + image.data[i + 1] * 4 + image.data[i + 2]) / 8;
      if (a > 48 && lum < 218) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
    }
  if (maxX < minX) return line.rect;
  const inkLeft = box.left + (x0 + minX) / scaleX,
    inkRight = box.left + (x0 + maxX + 1) / scaleX;
  return {
    left: inkLeft,
    top: line.rect.top,
    right: inkRight,
    bottom: line.rect.bottom,
    width: inkRight - inkLeft,
    height: line.rect.bottom - line.rect.top,
  };
}
function pageVisualImage(no) {
  const state = pageStates.get(no);
  if (!state?.rendered || !state.canvas?.width) return '';
  try {
    const scale = Math.min(1, 1200 / state.canvas.width, 1700 / state.canvas.height),
      out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(state.canvas.width * scale));
    out.height = Math.max(1, Math.round(state.canvas.height * scale));
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(state.canvas, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.78);
  } catch (_e) {
    return '';
  }
}
function syncTextRowsPosition(state) {
  if (!state.textRows || !state.textRowsAnchor) return;
  const box = state.wrap.getBoundingClientRect(),
    dx = box.left - state.textRowsAnchor.left,
    dy = box.top - state.textRowsAnchor.top;
  if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) return;
  for (const row of state.textRows) {
    row.cy += dy;
    row.anchorTop += dy;
    row.anchorBottom += dy;
    row.top += dy;
    row.bottom += dy;
    row.left += dx;
    row.right += dx;
    for (const part of row.parts) shiftRect(part.rect, dx, dy);
    for (const segment of row.segments) {
      segment.left += dx;
      segment.right += dx;
      segment.top += dy;
      segment.bottom += dy;
      if (segment.fullSlice) shiftRect(segment.fullSlice.rect, dx, dy);
    }
  }
  state.textRowsAnchor = { left: box.left, top: box.top };
}
function detectColumnGutters(rows, pageBox, baseHeight) {
  const pageWidth = pageBox.width,
    minGap = Math.max(14, baseHeight * 0.9, pageWidth * 0.018),
    minSupport = Math.max(5, Math.ceil(rows.length * 0.055)),
    centerMin = pageBox.left + pageWidth * 0.34,
    centerMax = pageBox.right - pageWidth * 0.34,
    votes = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const sorted = rows[rowIndex].parts.slice().sort((a, b) => a.rect.left - b.rect.left);
    for (let i = 1; i < sorted.length; i++) {
      const width = sorted[i].rect.left - sorted[i - 1].rect.right,
        center = (sorted[i].rect.left + sorted[i - 1].rect.right) / 2;
      if (width >= minGap && center >= centerMin && center <= centerMax)
        votes.push({ center, rowIndex, width });
    }
  }
  const clusters = [];
  for (const vote of votes.sort((a, b) => a.center - b.center)) {
    let cluster = clusters.find(
      (c) => Math.abs(c.center - vote.center) <= Math.max(baseHeight * 1.7, pageWidth * 0.014),
    );
    if (!cluster) {
      cluster = { center: vote.center, rows: new Set(), weight: 0 };
      clusters.push(cluster);
    }
    const oldSize = cluster.rows.size;
    cluster.rows.add(vote.rowIndex);
    cluster.weight += vote.width;
    if (cluster.rows.size > oldSize)
      cluster.center = (cluster.center * oldSize + vote.center) / cluster.rows.size;
  }
  const qualified = clusters
    .filter((cluster) => {
      if (cluster.rows.size < minSupport) return false;
      const indices = [...cluster.rows].sort((a, b) => a - b),
        first = rows[indices[0]],
        last = rows[indices.at(-1)],
        verticalSpan = (last?.bottom || 0) - (first?.top || 0),
        leftRows = rows.filter((row) =>
          row.parts.some((part) => part.rect.right < cluster.center - minGap * 0.25),
        ).length,
        rightRows = rows.filter((row) =>
          row.parts.some((part) => part.rect.left > cluster.center + minGap * 0.25),
        ).length,
        minSide = Math.max(6, Math.ceil(rows.length * 0.09));
      return (
        leftRows >= minSide &&
        rightRows >= minSide &&
        (verticalSpan >= pageBox.height * 0.16 ||
          cluster.rows.size >= Math.max(11, Math.ceil(rows.length * 0.1)))
      );
    })
    .sort((a, b) => b.rows.size - a.rows.size || b.weight - a.weight);
  if (qualified.length) {
    const cluster = qualified[0],
      indices = [...cluster.rows].sort((a, b) => a - b),
      orderBodyRows = [];
    // A real two-column body can begin above the first row whose reported
    // rectangles expose a whitespace gutter.  Recover that earlier boundary
    // from PDF source order so a cross-column selection cannot skip the first
    // right-column lines.  Require repeated evidence to keep headers/tables
    // outside the body.
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const ordered = rows[rowIndex].parts.slice().sort((a, b) => a.order - b.order),
        threshold = Math.max(10, Math.ceil(ordered.length * 1.6));
      for (let i = 1; i < ordered.length; i++) {
        if (ordered[i].order - ordered[i - 1].order < threshold) continue;
        const before = ordered.slice(0, i),
          after = ordered.slice(i),
          leftStart = Math.min(...before.map((part) => part.rect.left)),
          rightStart = Math.min(...after.map((part) => part.rect.left));
        if (
          leftStart <= pageBox.left + pageWidth * 0.28 &&
          rightStart >= cluster.center - pageWidth * 0.035 &&
          rightStart <= cluster.center + pageWidth * 0.16
        ) {
          orderBodyRows.push(rowIndex);
          break;
        }
      }
    }
    const supportedBodyRows = orderBodyRows.filter((rowIndex, _index, all) =>
        all.some(
          (other) =>
            other !== rowIndex &&
            Math.abs((rows[other]?.top || 0) - (rows[rowIndex]?.top || 0)) <= pageBox.height * 0.085,
        ),
      ),
      bodyStart = supportedBodyRows.length >= 2 ? Math.min(indices[0], ...supportedBodyRows) : indices[0],
      result = [cluster.center];
    result.bodyTop = (rows[bodyStart]?.top || pageBox.top) - baseHeight * 1.5;
    result.bodyBottom = (rows[indices.at(-1)]?.bottom || pageBox.bottom) + baseHeight * 1.5;
    return result;
  }
  // Some publisher PDFs report word boxes almost twice as wide as their
  // actual advances.  Their two columns therefore overlap geometrically and
  // have no visible whitespace vote.  PDF.js still preserves source order:
  // a large order jump inside one visual row marks the transition from the
  // left column to the right column.  Use that as a conservative fallback.
  const orderVotes = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const ordered = rows[rowIndex].parts.slice().sort((a, b) => a.order - b.order),
      threshold = Math.max(10, Math.ceil(ordered.length * 1.6));
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].order - ordered[i - 1].order < threshold) continue;
      const before = ordered.slice(0, i),
        after = ordered.slice(i),
        leftStart = Math.min(...before.map((part) => part.rect.left)),
        rightStart = Math.min(...after.map((part) => part.rect.left));
      if (
        leftStart > pageBox.left + pageWidth * 0.28 ||
        rightStart < pageBox.left + pageWidth * 0.48 ||
        rightStart > pageBox.left + pageWidth * 0.66
      )
        continue;
      orderVotes.push({ center: rightStart, rowIndex });
    }
  }
  if (orderVotes.length < Math.max(4, Math.ceil(rows.length * 0.035))) return [];
  orderVotes.sort((a, b) => a.center - b.center);
  const center = orderVotes[Math.floor(orderVotes.length / 2)].center,
    supported = orderVotes.filter(
      (vote) => Math.abs(vote.center - center) <= Math.max(baseHeight * 2.2, pageWidth * 0.035),
    );
  if (supported.length < Math.max(4, Math.ceil(rows.length * 0.035))) return [];
  const indices = supported.map((vote) => vote.rowIndex).sort((a, b) => a - b),
    verticalSpan = (rows[indices.at(-1)]?.bottom || 0) - (rows[indices[0]]?.top || 0);
  if (verticalSpan < pageBox.height * 0.14) return [];
  const result = [supported[Math.floor(supported.length / 2)].center];
  result.bodyTop = (rows[indices[0]]?.top || pageBox.top) - baseHeight * 1.5;
  result.bodyBottom = (rows[indices.at(-1)]?.bottom || pageBox.bottom) + baseHeight * 1.5;
  return result;
}
function detectLocalColumnRegions(rows, pageBox, baseHeight) {
  const width = pageBox.width,
    minGap = Math.max(baseHeight * 2, width * 0.065),
    clusters = [];
  for (let index = 0; index < rows.length; index++) {
    const parts = rows[index].parts.slice().sort((a, b) => a.rect.left - b.rect.left);
    for (let i = 1; i < parts.length; i++) {
      const left = parts.slice(0, i),
        right = parts.slice(i),
        leftEdge = Math.min(...left.map((p) => p.rect.left)),
        leftEnd = Math.max(...left.map((p) => p.rect.right)),
        rightStart = right[0].rect.left,
        rightEnd = Math.max(...right.map((p) => p.rect.right)),
        offset = (rightStart - pageBox.left) / width,
        words =
          right
            .map((p) => p.text)
            .join(' ')
            .match(/[A-Za-z]{3,}/g) || [];
      if (
        offset < 0.25 ||
        offset > 0.43 ||
        leftEdge > pageBox.left + width * 0.18 ||
        rightStart - leftEnd < minGap ||
        rightEnd - rightStart < width * 0.42 ||
        words.length < 5
      )
        continue;
      let cluster = clusters.find(
        (c) => Math.abs(c.rightStart - rightStart) <= Math.max(baseHeight * 0.8, width * 0.012),
      );
      if (!cluster) {
        cluster = { rightStart, indices: [] };
        clusters.push(cluster);
      }
      cluster.indices.push(index);
    }
  }
  const regions = [];
  for (const cluster of clusters) {
    const indices = [...new Set(cluster.indices)].sort((a, b) => a - b);
    let run = [];
    const flush = () => {
      if (run.length < 3) {
        run = [];
        return;
      }
      const first = run[0];
      let last = run.at(-1);
      while (last + 1 < rows.length) {
        const row = rows[last + 1],
          alignedRight = row.parts.some(
            (part) => Math.abs(part.rect.left - cluster.rightStart) <= baseHeight * 0.8,
          );
        if (row.top - rows[last].bottom > baseHeight * 2 || !alignedRight) break;
        last++;
      }
      regions.push({
        top: rows[first].top - baseHeight * 0.4,
        bottom: rows[last].bottom + baseHeight * 0.4,
        gutter: cluster.rightStart - baseHeight * 0.4,
      });
      run = [];
    };
    for (const index of indices) {
      if (run.length && rows[index].top - rows[run.at(-1)].bottom > baseHeight * 3.2) flush();
      run.push(index);
    }
    flush();
  }
  return regions
    .sort((a, b) => a.top - b.top)
    .filter((region, index, all) => !all.slice(0, index).some((previous) => region.top <= previous.bottom));
}
function isPageFolioRow(row, pageBox) {
  const text = row.parts
    .map((part) => part.text)
    .join(' ')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/^(?:(?:page|p\.)\s*)?(?:[-–—]\s*)?\d{1,4}(?:\s*[-–—])?$/i.test(text)) return false;
  const cy = (row.top + row.bottom) / 2;
  return cy <= pageBox.top + pageBox.height * 0.12 || cy >= pageBox.bottom - pageBox.height * 0.12;
}
function buildTextRows(state) {
  if (state.textRows) {
    syncTextRowsPosition(state);
    return state.textRows;
  }
  let parts = [];
  const walker = document.createTreeWalker(state.layer, NodeFilter.SHOW_TEXT);
  let node,
    order = 0;
  while ((node = walker.nextNode())) {
    const text = node.data || '';
    if (!text.trim()) {
      order++;
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const rs = [...range.getClientRects()].filter((r) => r.width >= 0.5 && r.height >= 2);
    for (const r of rs) parts.push({ node, text, rect: simpleRect(r), order });
    order++;
  }
  if (!parts.length) return (state.textRows = []);
  const heights = parts.map((p) => p.rect.height).sort((a, b) => a - b),
    baseHeight = heights[Math.floor(heights.length / 2)] || 12;
  parts = parts.filter((p) => p.rect.height <= Math.max(48, baseHeight * 3.2));
  const rows = [];
  for (const part of parts.sort(
    (a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left || a.order - b.order,
  )) {
    const cy = (part.rect.top + part.rect.bottom) / 2,
      tolerance = Math.max(2.5, Math.min(baseHeight, part.rect.height) * 0.3);
    let row = rows.find((x) => {
      const overlap = Math.min(x.bottom, part.rect.bottom) - Math.max(x.top, part.rect.top),
        overlapRatio = overlap / Math.max(1, Math.min(x.bottom - x.top, part.rect.bottom - part.rect.top));
      return (
        overlapRatio >= 0.45 ||
        Math.abs(x.anchorTop - part.rect.top) <= tolerance ||
        (Math.abs(x.anchorBottom - part.rect.bottom) <= tolerance && Math.abs(x.cy - cy) <= tolerance * 1.35)
      );
    });
    if (!row) {
      row = {
        cy,
        anchorTop: part.rect.top,
        anchorBottom: part.rect.bottom,
        top: part.rect.top,
        bottom: part.rect.bottom,
        parts: [],
        segments: [],
      };
      rows.push(row);
    }
    row.parts.push(part);
    row.top = Math.min(row.top, part.rect.top);
    row.bottom = Math.max(row.bottom, part.rect.bottom);
  }
  rows.sort((a, b) => a.top - b.top);
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i],
      chars = row.parts
        .map((p) => p.text)
        .join('')
        .replace(/\s/g, '').length,
      width =
        Math.max(...row.parts.map((p) => p.rect.right)) - Math.min(...row.parts.map((p) => p.rect.left));
    if (chars <= 2 && width < baseHeight * 2.2) rows.splice(i, 1);
  }
  const pageBox = state.wrap.getBoundingClientRect(),
    gutters = detectColumnGutters(rows, pageBox, baseHeight),
    pageWidth = pageBox.width,
    localGap = Math.max(14, baseHeight * 0.9, pageWidth * 0.018);
  state.asymmetricLayout = false;
  const localRegions = detectLocalColumnRegions(rows, pageBox, baseHeight);
  state.localColumnRegions = localRegions;
  for (const row of rows) {
    const sorted = row.parts.slice().sort((a, b) => a.rect.left - b.rect.left),
      rawGroups = [];
    for (const part of sorted) {
      const previous = rawGroups.at(-1);
      if (!previous || part.rect.left - previous.right >= localGap)
        rawGroups.push({
          parts: [part],
          left: part.rect.left,
          right: part.rect.right,
          top: part.rect.top,
          bottom: part.rect.bottom,
        });
      else {
        previous.parts.push(part);
        previous.right = Math.max(previous.right, part.rect.right);
        previous.top = Math.min(previous.top, part.rect.top);
        previous.bottom = Math.max(previous.bottom, part.rect.bottom);
      }
    }
    let layoutGroups = rawGroups;
    const rowLeft = sorted[0].rect.left,
      rowRight = Math.max(...sorted.map((part) => part.rect.right));
    if (!gutters.length)
      layoutGroups = [
        { parts: sorted, left: rowLeft, right: rowRight, top: row.top, bottom: row.bottom, column: 0 },
      ];
    else if (gutters.length === 1) {
      const gutter = gutters[0];
      if (Number.isFinite(gutters.bodyTop) && row.bottom < gutters.bodyTop)
        layoutGroups = [
          { parts: sorted, left: rowLeft, right: rowRight, top: row.top, bottom: row.bottom, column: 0 },
        ];
      else {
        const ordered = row.parts.slice().sort((a, b) => a.order - b.order),
          orderThreshold = Math.max(10, Math.ceil(ordered.length * 1.6)),
          orderedGroups = [];
        for (const part of ordered) {
          const previous = orderedGroups.at(-1),
            last = previous?.parts.at(-1);
          if (!previous || part.order - last.order >= orderThreshold)
            orderedGroups.push({
              parts: [part],
              left: part.rect.left,
              right: part.rect.right,
              top: part.rect.top,
              bottom: part.rect.bottom,
            });
          else {
            previous.parts.push(part);
            previous.left = Math.min(previous.left, part.rect.left);
            previous.right = Math.max(previous.right, part.rect.right);
            previous.top = Math.min(previous.top, part.rect.top);
            previous.bottom = Math.max(previous.bottom, part.rect.bottom);
          }
        }
        const separated =
          orderedGroups.length > 1 &&
          orderedGroups.some((group) => group.left < gutter - pageWidth * 0.16) &&
          orderedGroups.some((group) => group.left >= gutter - pageWidth * 0.035);
        if (separated) layoutGroups = orderedGroups;
        else if (rowLeft < pageBox.left + pageWidth * 0.25 && rowRight > pageBox.right - pageWidth * 0.25)
          layoutGroups = [
            { parts: sorted, left: rowLeft, right: rowRight, top: row.top, bottom: row.bottom, column: 0 },
          ];
        const rightOnly = rowLeft > pageBox.left + pageWidth * 0.25 && rowRight > gutter,
          leftOnly = rowRight < gutter;
        if (rightOnly && rowLeft < gutter - localGap * 0.25) state.asymmetricLayout = true;
        if (!separated && (rightOnly || leftOnly))
          layoutGroups = [
            {
              parts: sorted,
              left: rowLeft,
              right: rowRight,
              top: row.top,
              bottom: row.bottom,
              column: rightOnly ? 1 : 0,
            },
          ];
      }
    }
    const regionIndex = localRegions.findIndex(
        (region) => row.top >= region.top && row.bottom <= region.bottom,
      ),
      localRegion = localRegions[regionIndex],
      flowBand = localRegion
        ? regionIndex * 2 + 1
        : localRegions.filter((region) => row.top > region.bottom).length * 2;
    if (localRegion) {
      layoutGroups = rawGroups.map((group) => ({
        ...group,
        column: group.left >= localRegion.gutter ? 1 : 0,
      }));
    }
    const groups = new Map();
    for (const raw of layoutGroups) {
      let column = Number.isInteger(raw.column) ? raw.column : 0,
        center = (raw.left + raw.right) / 2;
      if (!Number.isInteger(raw.column)) for (const gutter of gutters) if (center >= gutter) column++;
      if (!groups.has(column))
        groups.set(column, {
          parts: [],
          left: raw.left,
          right: raw.right,
          top: raw.top,
          bottom: raw.bottom,
          column,
          flowBand,
          gutters: localRegion ? [localRegion.gutter] : gutters,
        });
      const segment = groups.get(column);
      segment.parts.push(...raw.parts);
      segment.left = Math.min(segment.left, raw.left);
      segment.right = Math.max(segment.right, raw.right);
      segment.top = Math.min(segment.top, raw.top);
      segment.bottom = Math.max(segment.bottom, raw.bottom);
    }
    row.segments = [...groups.values()].sort((a, b) => a.left - b.left);
    row.left = Math.min(...row.segments.map((s) => s.left));
    row.right = Math.max(...row.segments.map((s) => s.right));
  }
  for (let i = rows.length - 1; i >= 0; i--) if (isPageFolioRow(rows[i], pageBox)) rows.splice(i, 1);
  state.columnGutters = gutters;
  state.textRows = rows;
  state.textRowsAnchor = { left: pageBox.left, top: pageBox.top };
  return rows;
}
function normalizedVisualBox(state, rect) {
  const page = state?.wrap?.getBoundingClientRect();
  if (!page || !rect) return null;
  const x = Math.max(0, Math.min(1, (rect.left - page.left) / Math.max(1, page.width))),
    y = Math.max(0, Math.min(1, (rect.top - page.top) / Math.max(1, page.height))),
    right = Math.max(x, Math.min(1, (rect.right - page.left) / Math.max(1, page.width))),
    bottom = Math.max(y, Math.min(1, (rect.bottom - page.top) / Math.max(1, page.height)));
  return right - x > 0.002 && bottom - y > 0.002 ? { x, y, w: right - x, h: bottom - y } : null;
}
function chartLabelFromRow(row) {
  const text = compactText((row?.parts || []).map((part) => part.text).join(' ')),
    match = text.match(/\b(fig(?:ure)?|table)\s*\.?\s*(\d+(?:\s*\([a-z]\))?)/i);
  if (!match) return null;
  const kind = /^table/i.test(match[1]) ? 'table' : 'figure',
    number = match[2].replace(/\s+/g, '');
  return { kind, number, label: (kind === 'table' ? 'Table ' : 'Fig. ') + number, text };
}
function currentPageVisualObjects(no = pageNo) {
  const state = pageStates.get(no);
  if (!state?.rendered) return [];
  const rows = buildTextRows(state),
    byReference = new Map();
  for (const row of rows) {
    const label = chartLabelFromRow(row),
      rect = normalizedVisualBox(state, {
        left: row.left,
        top: row.top,
        right: row.right,
        bottom: row.bottom,
      });
    if (!label || !rect) continue;
    const key = label.kind + '|' + label.number,
      existing = byReference.get(key);
    if (!existing) {
      byReference.set(key, { ...label, labelBox: rect });
      continue;
    }
    if (String(label.text || '').length > String(existing.text || '').length) existing.text = label.text;
  }
  const labels = [...byReference.values()],
    known = new Set(byReference.keys());
  for (const match of String(pageTexts[no] || '').matchAll(
    /\b(fig(?:ure)?|table)\s*\.?\s*(\d+(?:\s*\([a-z]\))?)/gi,
  )) {
    const kind = /^table/i.test(match[1]) ? 'table' : 'figure',
      number = match[2].replace(/\s+/g, ''),
      key = kind + '|' + number;
    if (known.has(key)) continue;
    known.add(key);
    labels.push({
      kind,
      number,
      label: (kind === 'table' ? 'Table ' : 'Fig. ') + number,
      text: match[0],
      implicit: true,
      labelBox: { x: 0.07, y: kind === 'figure' ? 0.88 : 0.12, w: 0.86, h: 0.045 },
    });
  }
  labels.sort((a, b) => a.labelBox.y - b.labelBox.y);
  return labels.map((item, index) => {
    const previous = labels[index - 1],
      next = labels[index + 1],
      start = item.labelBox.y;
    if (item.kind === 'figure') {
      const gap = Math.max(0.18, start - (previous?.labelBox.y || 0)),
        top = Math.max(0.015, start - Math.min(0.6, gap * 0.78)),
        bottom = Math.min(0.99, start + item.labelBox.h + 0.035);
      return { ...item, page: no, box: { x: 0.035, y: top, w: 0.93, h: Math.max(0.12, bottom - top) } };
    }
    const nextStart = next?.labelBox.y ?? 0.96,
      top = Math.max(0.01, start - 0.025),
      bottom = Math.min(0.92, Math.max(top + 0.15, top + Math.min(0.54, (nextStart - top) * 0.58)));
    return { ...item, page: no, box: { x: 0.025, y: top, w: 0.95, h: Math.max(0.12, bottom - top) } };
  });
}
function targetFocusRect(target, page) {
  const part = (target?.pages || []).find((item) => item.page === page) || target;
  if (!part) return null;
  const rects = (part.rects || []).filter((rect) => rect && rect.w > 0.002 && rect.h > 0.002);
  if (!rects.length) return null;
  const left = Math.max(0, Math.min(...rects.map((rect) => rect.x))),
    top = Math.max(0, Math.min(...rects.map((rect) => rect.y))),
    right = Math.min(1, Math.max(...rects.map((rect) => rect.x + rect.w))),
    bottom = Math.min(1, Math.max(...rects.map((rect) => rect.y + rect.h)));
  return right - left > 0.002 && bottom - top > 0.002
    ? { x: left, y: top, w: right - left, h: bottom - top }
    : null;
}
function boxesOverlap(a, b) {
  if (!a || !b) return false;
  return (
    Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y)
  );
}
function boxesGap(a, b) {
  if (!a || !b) return Infinity;
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)),
    dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
}
function chartQuestionIntent(question, target) {
  const text = compactText(String(question || '') + ' ' + String(target?.rawText || target?.text || ''));
  return /(?:\bfig(?:ure)?\b|\btable\b|图\s*\d|表\s*\d|图表|(?:这个|这张|本页|当前页)图|panel|图例|坐标轴|横轴|纵轴|红线|蓝线|绿线|虚线|实线|曲线|颜色|第\s*\d+\s*行|第\s*\d+\s*列|行\s*列|legend|axis|\b(?:red|blue|green)\s+(?:line|curve)\b)/i.test(
    text,
  );
}
function chartFollowupIntent(question) {
  const text = compactText(String(question || ''));
  return /(?:刚才那张|回到.{0,12}(?:图|表)|这(?:张|条|个数|个值|一行|一列)|那(?:张|条|个数|个值)|红线|蓝线|绿线|均值|平均线|最大值|最小值|第\s*\d+\s*[行列]|\b\d{2,}(?:\.\d+)?\b)/i.test(
    text,
  );
}
function chartReferenceMatches(question, target, objects) {
  const text = compactText(String(question || '') + ' ' + String(target?.rawText || target?.text || ''));
  const match = text.match(/(?:\b(fig(?:ure)?|table)\b|图|表)\s*\.?\s*(\d+(?:\s*\([a-z]\))?)/i);
  if (!match) return [];
  const kind = /^(?:table|表)$/i.test(match[1]) ? 'table' : 'figure',
    number = match[2].replace(/\s+/g, '').toLowerCase();
  return objects.filter((item) => item.kind === kind && item.number.toLowerCase() === number);
}
function implicitFigureObject(question, target, page) {
  const text = compactText(String(question || '') + ' ' + String(target?.rawText || target?.text || '')),
    match = text.match(/(?:\bfig(?:ure)?\b|图)\s*\.?\s*(\d+(?:\s*\([a-z]\))?)/i);
  if (!match) return null;
  const number = match[2].replace(/\s+/g, '');
  return {
    page,
    kind: 'figure',
    number,
    label: 'Fig. ' + number,
    labelBox: { x: 0.08, y: 0.82, w: 0.84, h: 0.06 },
    box: { x: 0.055, y: 0.4, w: 0.89, h: 0.5 },
    implicit: true,
  };
}
function chartTargetFromObject(object, focusText, focusRect) {
  if (!object) return null;
  const safeFocus = compactText(focusText) || object.label;
  return {
    page: object.page,
    endPage: object.page,
    text: safeFocus,
    rawText: safeFocus,
    pages: [
      {
        page: object.page,
        text: safeFocus,
        rawText: safeFocus,
        rects: [{ ...object.box }],
        quads: [],
        omittedFootnotes: 0,
      },
    ],
    omittedFootnotes: 0,
    previewHidden: true,
    boxVisual: true,
    chartAutoFocus: true,
    chartObjectLabel: object.label,
    chartObjectKind: object.kind,
    focusRect: focusRect ? { ...focusRect } : { ...object.labelBox },
  };
}
function chartTargetFromAnchor(anchor) {
  if (!anchor || anchor.documentKey !== docKey || !anchor.target) return null;
  return {
    ...anchor.target,
    pages: anchor.target.pages.map((part) => ({ ...part, rects: part.rects.map((r) => ({ ...r })) })),
  };
}
function resolveCurrentPageChart(question, target) {
  const selectedPage = target?.page || pageNo;
  if (target && target.endPage && target.endPage !== target.page)
    return { chartTarget: null, ambiguous: false };
  const objects = currentPageVisualObjects(selectedPage),
    intent = chartQuestionIntent(question, target),
    focusRect = targetFocusRect(target, selectedPage),
    focusText = String(target?.rawText || target?.text || '').trim(),
    questionText = compactText(String(question || ''));
  const explicit = chartReferenceMatches(question, target, objects),
    implicitFigure = explicit.length ? null : implicitFigureObject(question, target, selectedPage);
  if (explicit.length === 1)
    return {
      chartTarget: chartTargetFromObject(
        explicit[0],
        focusText || explicit[0].label,
        focusRect || explicit[0].labelBox,
      ),
      ambiguous: false,
    };
  if (implicitFigure)
    return {
      chartTarget: chartTargetFromObject(
        implicitFigure,
        focusText || implicitFigure.label,
        focusRect || implicitFigure.labelBox,
      ),
      ambiguous: false,
    };
  const genericVisual = !target && /(?:图表|(?:这个|这张|本页|当前页)图)/.test(String(question || '')),
    sourceText = compactText(String(pageTexts[selectedPage] || '')),
    sourceReferenceKeys = new Set(
      (String(pageTexts[selectedPage] || '').match(/\b(?:fig(?:ure)?|table)\s*\.?\s*\d+/gi) || []).map(
        (value) =>
          value
            .toLowerCase()
            .replace(/^figure/, 'fig')
            .replace(/\s+|\./g, ''),
      ),
    );
  if (genericVisual && (objects.length > 1 || sourceReferenceKeys.size > 1))
    return { chartTarget: null, ambiguous: true };
  if (!target && visualFocusAnchor) {
    const anchored = chartTargetFromAnchor(visualFocusAnchor);
    if (anchored) return { chartTarget: anchored, ambiguous: false, fromAnchor: true };
  }
  const unselectableNumber = (questionText.match(/\b\d{2,}(?:\.\d+)?\b/) || [])[0],
    figures = objects.filter((item) => item.kind === 'figure');
  if (!target && unselectableNumber && !sourceText.includes(unselectableNumber) && figures.length === 1)
    return {
      chartTarget: chartTargetFromObject(figures[0], figures[0].label, figures[0].labelBox),
      ambiguous: false,
      unselectableFigureNumber: unselectableNumber,
    };
  const selectedObjects = focusRect ? objects.filter((item) => boxesOverlap(item.box, focusRect)) : [],
    numericFocus = /\d/.test(focusText);
  if (selectedObjects.length === 1 && (intent || numericFocus))
    return {
      chartTarget: chartTargetFromObject(
        selectedObjects[0],
        focusText || selectedObjects[0].label,
        focusRect,
      ),
      ambiguous: false,
    };
  const tableHint = /(?:panel|第\s*\d+\s*[行列]|行\s*列|单元格|表头|mean\b|median\b|row|column|cell)/i.test(
      String(question || ''),
    ),
    figureHint =
      /(?:线|曲线|颜色|图例|坐标轴|横轴|纵轴|散点|虚线|实线|legend|axis|curve|\b(?:red|blue|green)\b)/i.test(
        String(question || ''),
      ),
    typed = objects.filter((item) =>
      tableHint ? item.kind === 'table' : figureHint ? item.kind === 'figure' : false,
    );
  if (typed.length === 1 && intent)
    return {
      chartTarget: chartTargetFromObject(
        typed[0],
        focusText || typed[0].label,
        focusRect || typed[0].labelBox,
      ),
      ambiguous: false,
    };
  if (intent && objects.length === 1)
    return {
      chartTarget: chartTargetFromObject(
        objects[0],
        focusText || objects[0].label,
        focusRect || objects[0].labelBox,
      ),
      ambiguous: false,
    };
  return { chartTarget: null, ambiguous: intent && objects.length > 1 };
}
function rememberVisualFocus(target) {
  if (!target?.boxVisual) return;
  visualFocusAnchor = {
    documentKey: docKey,
    target: {
      ...annotationTargetSnapshot(target),
      boxVisual: true,
      manualVisualBox: !!target.manualVisualBox,
      chartAutoFocus: !!target.chartAutoFocus,
      chartObjectLabel: target.chartObjectLabel,
      chartObjectKind: target.chartObjectKind,
      focusRect: target.focusRect ? { ...target.focusRect } : null,
    },
  };
}
function rectDistance(r, x, y) {
  const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0,
    dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
  return dx * dx + dy * dy;
}
function nearestEndpoint(rows, point) {
  let rowIndex = 0,
    row = rows[0],
    segment = row?.segments?.[0],
    best = Infinity;
  for (let i = 0; i < rows.length; i++)
    for (const candidate of rows[i].segments) {
      const d = rectDistance(candidate, point.x, point.y);
      if (d < best) {
        best = d;
        rowIndex = i;
        row = rows[i];
        segment = candidate;
      }
    }
  if (!segment) return null;
  let part = segment.parts[0],
    pd = Infinity;
  for (const p of segment.parts) {
    const d = rectDistance(p.rect, point.x, point.y);
    if (d < pd) {
      pd = d;
      part = p;
    }
  }
  return { rowIndex, row, segment, part, x: point.x, y: point.y };
}
function charOffsetAtX(part, x) {
  const node = part.node,
    n = node.data.length;
  if (x <= part.rect.left) return 0;
  if (x >= part.rect.right) return n;
  const caret = caretAtPoint(x, (part.rect.top + part.rect.bottom) / 2);
  if (caret && caret.startContainer === node) return Math.max(0, Math.min(n, caret.startOffset));
  let lo = 0,
    hi = n;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2),
      r = document.createRange();
    r.setStart(node, 0);
    r.setEnd(node, Math.min(n, mid + 1));
    if (r.getBoundingClientRect().right < x) lo = mid + 1;
    else hi = mid;
  }
  const one = document.createRange();
  one.setStart(node, lo);
  one.setEnd(node, Math.min(n, lo + 1));
  const b = one.getBoundingClientRect();
  return x < (b.left + b.right) / 2 ? lo : Math.min(n, lo + 1);
}
function endpointPartAtX(segment, x) {
  const parts = segment.parts.slice().sort((a, b) => a.rect.left - b.rect.left || a.order - b.order);
  let chosen = parts[0];
  for (const part of parts) {
    if (part.rect.left > x + 0.75) break;
    chosen = part;
  }
  return chosen;
}
function visualPartRight(segment, part) {
  const next = segment.parts
    .filter((candidate) => candidate !== part && candidate.rect.left > part.rect.left + 0.75)
    .sort((a, b) => a.rect.left - b.rect.left)[0];
  return next ? Math.min(part.rect.right, next.rect.left) : part.rect.right;
}
function visualCharOffset(part, x, right) {
  const text = part.node.data,
    n = text.length,
    width = Math.max(1, right - part.rect.left),
    ratio = Math.max(0, Math.min(1, (x - part.rect.left) / width));
  return Math.max(0, Math.min(n, Math.round(ratio * n)));
}
function utf16StartBoundary(text, offset) {
  let at = Math.max(0, Math.min(text.length, offset));
  if (
    at > 0 &&
    at < text.length &&
    text.charCodeAt(at - 1) >= 0xd800 &&
    text.charCodeAt(at - 1) <= 0xdbff &&
    text.charCodeAt(at) >= 0xdc00 &&
    text.charCodeAt(at) <= 0xdfff
  )
    at--;
  return at;
}
function utf16EndBoundary(text, offset) {
  let at = Math.max(0, Math.min(text.length, offset));
  if (
    at > 0 &&
    at < text.length &&
    text.charCodeAt(at - 1) >= 0xd800 &&
    text.charCodeAt(at - 1) <= 0xdbff &&
    text.charCodeAt(at) >= 0xdc00 &&
    text.charCodeAt(at) <= 0xdfff
  )
    at++;
  return at;
}
function segmentForRow(row, reference, boundary, lockedColumn = null) {
  if (boundary && (lockedColumn === null || boundary.column === lockedColumn)) return boundary;
  if (lockedColumn !== null) return row.segments.find((s) => s.column === lockedColumn) || null;
  let best = null,
    score = Infinity;
  for (const s of row.segments) {
    const overlap = Math.max(0, Math.min(s.right, reference.right) - Math.max(s.left, reference.left));
    if (overlap <= 0) continue;
    const center = Math.abs((s.left + s.right) / 2 - reference.center),
      value = center - overlap * 2;
    if (value < score) {
      score = value;
      best = s;
    }
  }
  return best;
}
function rowSlice(segment, fromX, toX) {
  const full = !Number.isFinite(fromX) && !Number.isFinite(toX);
  if (full && segment.fullSlice) return segment.fullSlice;
  const ordered = segment.parts.slice().sort((a, b) => a.order - b.order),
    fromPart = Number.isFinite(fromX) ? endpointPartAtX(segment, fromX) : null,
    toPart = Number.isFinite(toX) ? endpointPartAtX(segment, toX) : null,
    fromOrder = fromPart?.order ?? -Infinity,
    toOrder = toPart?.order ?? Infinity,
    pieces = [],
    rangeRects = [];
  for (const part of ordered) {
    if (part.order < fromOrder || part.order > toOrder) continue;
    let from = part === fromPart ? visualCharOffset(part, fromX, visualPartRight(segment, part)) : 0,
      to =
        part === toPart ? visualCharOffset(part, toX, visualPartRight(segment, part)) : part.node.data.length;
    from = utf16StartBoundary(part.node.data, from);
    to = utf16EndBoundary(part.node.data, to);
    if (to <= from) continue;
    let rs;
    if (from === 0 && to === part.node.data.length) {
      rs = [part.rect];
    } else {
      const range = document.createRange();
      range.setStart(part.node, from);
      range.setEnd(part.node, to);
      rs = [...range.getClientRects()].filter((r) => r.width >= 0.5 && r.height >= 2);
    }
    if (!rs.length) continue;
    pieces.push({ text: part.node.data.slice(from, to), rect: simpleRect(rs[0]), order: part.order });
    rangeRects.push(...rs.map(simpleRect));
  }
  if (!pieces.length) return null;
  pieces.sort((a, b) => a.order - b.order);
  let text = '',
    previous = null;
  for (const piece of pieces) {
    const current = piece.text,
      previousText = previous?.text || '',
      larger = Math.max(previous?.rect.height || 0, piece.rect.height),
      script =
        !!previous &&
        Math.min(previous.rect.height, piece.rect.height) < larger * 0.8 &&
        Math.abs(previous.rect.top + previous.rect.bottom - (piece.rect.top + piece.rect.bottom)) >
          larger * 0.18,
      attach = script && piece.rect.height < previous.rect.height;
    if (
      text &&
      !/\s$/.test(text) &&
      !/^\s|^[,.;:!?%)\]}]/.test(current) &&
      !/[([{\/]$/.test(previousText) &&
      !attach
    )
      text += ' ';
    text += current;
    previous = piece;
  }
  const slice = {
    text: text.replace(/\s+/g, ' ').trim(),
    rect: {
      left: Math.min(...rangeRects.map((r) => r.left)),
      top: Math.min(...rangeRects.map((r) => r.top)),
      right: Math.max(...rangeRects.map((r) => r.right)),
      bottom: Math.max(...rangeRects.map((r) => r.bottom)),
    },
    segment,
    fromX,
    toX,
  };
  if (full) segment.fullSlice = slice;
  return slice;
}
function columnReadingEntries(rows, columns) {
  const entries = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++)
    for (const segment of rows[rowIndex].segments)
      if (columns.includes(segment.column)) entries.push({ row: rows[rowIndex], rowIndex, segment });
  return entries.sort(
    (a, b) =>
      (a.segment.flowBand || 0) - (b.segment.flowBand || 0) ||
      a.segment.column - b.segment.column ||
      a.rowIndex - b.rowIndex,
  );
}
function crossColumnSelection(rows, origin, end) {
  const columns = [...new Set(rows.flatMap((row) => row.segments.map((segment) => segment.column)))].sort(
      (a, b) => a - b,
    ),
    entries = columnReadingEntries(rows, columns);
  let from = entries.findIndex(
      (entry) => entry.rowIndex === origin.rowIndex && entry.segment === origin.segment,
    ),
    to = entries.findIndex((entry) => entry.rowIndex === end.rowIndex && entry.segment === end.segment);
  if (from < 0 || to < 0 || from === to) return null;
  let a = origin,
    b = end;
  if (from > to) {
    const index = from;
    from = to;
    to = index;
    const endpoint = a;
    a = b;
    b = endpoint;
  }
  const lines = [];
  for (let i = from; i <= to; i++) {
    const entry = entries[i],
      fromX = i === from ? a.x : -Infinity,
      toX = i === to ? b.x : Infinity,
      slice = rowSlice(entry.segment, fromX, toX);
    if (slice && slice.text) lines.push(slice);
  }
  if (!lines.length) return null;
  return {
    text: joinLineText(lines),
    lines,
    clientRects: lines.map((x) => ({
      ...x.rect,
      width: x.rect.right - x.rect.left,
      height: x.rect.bottom - x.rect.top,
    })),
  };
}
function isDeliberateCrossColumnSelection(state, origin, end) {
  return (
    !!(state.columnGutters?.length || state.localColumnRegions?.length) &&
    (origin.segment.column !== end.segment.column ||
      (origin.segment.flowBand || 0) !== (end.segment.flowBand || 0))
  );
}
function coordinateSelection(state, startPoint, endPoint) {
  const rows = buildTextRows(state);
  if (!rows.length) return null;
  const origin = nearestEndpoint(rows, startPoint),
    end = nearestEndpoint(rows, endPoint),
    lockedColumn = state.columnGutters?.length ? origin.segment.column : null;
  if (lockedColumn !== null && isDeliberateCrossColumnSelection(state, origin, end, startPoint, endPoint)) {
    const crossed = crossColumnSelection(rows, origin, end);
    if (crossed) return crossed;
  }
  let a = origin,
    b = end;
  if (a.rowIndex > b.rowIndex || (a.rowIndex === b.rowIndex && a.x > b.x)) {
    const t = a;
    a = b;
    b = t;
  }
  const referenceSegment =
      lockedColumn === null
        ? a.segment
        : rows[a.rowIndex].segments.find((s) => s.column === lockedColumn) || origin.segment,
    reference = {
      left: referenceSegment.left,
      right: referenceSegment.right,
      center: (referenceSegment.left + referenceSegment.right) / 2,
    },
    lines = [];
  for (let i = a.rowIndex; i <= b.rowIndex; i++) {
    const row = rows[i],
      boundary = i === a.rowIndex ? a.segment : i === b.rowIndex ? b.segment : null,
      segment = segmentForRow(row, reference, boundary, lockedColumn);
    if (!segment) continue;
    const aMatches = lockedColumn === null || a.segment.column === lockedColumn,
      bMatches = lockedColumn === null || b.segment.column === lockedColumn;
    let fromX = i === a.rowIndex && aMatches ? a.x : -Infinity,
      toX = i === b.rowIndex && bMatches ? b.x : Infinity;
    if (a.rowIndex === b.rowIndex && aMatches && bMatches) {
      fromX = Math.min(a.x, b.x);
      toX = Math.max(a.x, b.x);
    }
    const slice = rowSlice(segment, fromX, toX);
    if (slice && slice.text) lines.push(slice);
  }
  if (!lines.length) return null;
  return {
    text: joinLineText(lines),
    lines,
    clientRects: lines.map((x) => ({
      ...x.rect,
      width: x.rect.right - x.rect.left,
      height: x.rect.bottom - x.rect.top,
    })),
  };
}
function joinLineText(lines) {
  const ordered = lines.filter((line) => String(line?.text || '').trim()),
    advances = [];
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1],
      line = ordered[i];
    if (previous.segment?.column === line.segment?.column) {
      const advance = line.rect.top - previous.rect.top;
      if (advance > 1) advances.push(advance);
    }
  }
  advances.sort((a, b) => a - b);
  const typicalAdvance = advances.length ? advances[Math.floor(advances.length / 2)] : 0;
  let out = '',
    previous = null;
  for (const line of ordered) {
    const text = String(line.text || '').trim();
    if (!previous) {
      out = text;
      previous = line;
      continue;
    }
    const previousHeight = Math.max(1, previous.rect.bottom - previous.rect.top),
      lineHeight = Math.max(1, line.rect.bottom - line.rect.top),
      bodyHeight = Math.max(previousHeight, lineHeight),
      advance = line.rect.top - previous.rect.top,
      gap = line.rect.top - previous.rect.bottom,
      columnChanged = previous.segment?.column !== line.segment?.column,
      indented = line.rect.left - previous.rect.left > bodyHeight * 0.72,
      wideGap = typicalAdvance > 0 ? advance > typicalAdvance * 1.22 : gap > bodyHeight * 0.5,
      paragraph =
        columnChanged ||
        (wideGap && gap > bodyHeight * 0.2) ||
        (indented && /[.!?。！？:]\s*$/.test(previous.text) && /^[A-Z0-9(]/.test(text));
    if (!paragraph && /[-\u2010\u00ad]$/.test(out) && /^[a-z]/.test(text)) out = out.slice(0, -1) + text;
    else out += (paragraph ? '\n\n' : ' ') + text;
    previous = line;
  }
  return out.replace(/[ \t]+([,.;:!?%])/g, '$1').trim();
}
function joinSelectionPageTexts(parts, field = 'rawText') {
  let out = '';
  for (const part of parts) {
    const text = String(part?.[field] || '').trim();
    if (!text) continue;
    if (!out) {
      out = text;
      continue;
    }
    if (/[-\u2010\u00ad]$/.test(out) && /^[a-z]/.test(text)) out = out.slice(0, -1) + text;
    else if (/[.!?。！？:]$/.test(out) && /^[A-Z0-9(㐀-鿿]/.test(text)) out += '\n\n' + text;
    else out += ' ' + text;
  }
  return out.trim();
}
function pageReadingText(state) {
  const rows = buildTextRows(state);
  if (!rows.length || state.asymmetricLayout) return '';
  const columns = [...new Set(rows.flatMap((row) => row.segments.map((segment) => segment.column)))].sort(
      (a, b) => a - b,
    ),
    lines = [];
  for (const entry of columnReadingEntries(rows, columns)) {
    const slice = rowSlice(entry.segment, -Infinity, Infinity);
    if (slice?.text) lines.push(slice);
  }
  return joinLineText(lines);
}
function crossPageBoilerplate(line, box) {
  const text = compactText(line?.text || ''),
    relative = (line.rect.top - box.top) / Math.max(1, box.height),
    top = relative < 0.14,
    bottom = relative > 0.7,
    pageNumber = /^(?:page\s*)?\d{1,4}(?:\s*(?:\/|of)\s*\d{1,4})?$/i.test(text),
    header = /^(?:\d{1,4}\s+)?(?:[A-Z][A-Z .&'-]{2,}|[A-Z]\.?\s+[A-Z][A-Z .'-]+\s+ET\s+AL\.?)$/i.test(text),
    footer =
      /(?:^CONTACT\b|@|©|copyright|all rights reserved|informa|taylor\s*&\s*francis|downloaded from|https?:\/\/|doi\b)/i.test(
        text,
      );
  return (top && (pageNumber || header)) || (bottom && (pageNumber || footer));
}
function cleanLinesForAI(state, lines) {
  const rows = buildTextRows(state),
    box = state.wrap.getBoundingClientRect(),
    heights = rows.flatMap((r) => r.parts.map((p) => p.rect.height)).sort((a, b) => a - b),
    bodyHeight = heights[Math.floor(heights.length * 0.68)] || 12,
    cut = box.top + box.height * 0.48,
    kept = [],
    omitted = [];
  let inFootnote = false,
    lastColumn = null;
  for (const line of lines) {
    const column = String(line.segment?.flowBand || 0) + ':' + String(line.segment?.column ?? '');
    if (column !== lastColumn) inFootnote = false;
    lastColumn = column;
    const h = line.rect.bottom - line.rect.top,
      isBottom = line.rect.top >= cut,
      isSmall = h < bodyHeight * 0.94,
      isFooter = line.rect.top > box.top + box.height * 0.9 && h < bodyHeight * 0.99,
      footnoteMarker = /^\s*\d{1,3}\s*[A-Z]/.test(line.text),
      startsFootnote = isBottom && isSmall && footnoteMarker,
      boilerplate = crossPageBoilerplate(line, box);
    if (startsFootnote) inFootnote = true;
    (inFootnote || isFooter || boilerplate ? omitted : kept).push(line);
  }
  return { text: joinLineText(kept), lines: kept, omitted: omitted.length };
}
function boundarySelection(state, point, mode, final) {
  const rows = buildTextRows(state);
  if (!rows.length) return null;
  const end = nearestEndpoint(rows, point);
  if (!end) return null;
  const columns = [...new Set(rows.flatMap((row) => row.segments.map((segment) => segment.column)))].sort(
      (a, b) => a - b,
    ),
    entries = columnReadingEntries(rows, columns),
    at = entries.findIndex((entry) => entry.rowIndex === end.rowIndex && entry.segment === end.segment);
  if (at < 0) return null;
  const lines = [],
    from = mode === 'toEnd' ? at : 0,
    to = mode === 'fromStart' ? at : entries.length - 1;
  for (let i = from; i <= to; i++) {
    const entry = entries[i],
      slice = rowSlice(
        entry.segment,
        mode === 'toEnd' && i === at ? end.x : -Infinity,
        mode === 'fromStart' && i === at ? end.x : Infinity,
      );
    if (slice && slice.text) lines.push(slice);
  }
  if (!lines.length) return null;
  const clean = final ? cleanLinesForAI(state, lines) : { text: '', lines: [], omitted: 0 };
  return {
    text: final ? joinLineText(lines) : '',
    cleanText: clean.text,
    cleanLines: clean.lines,
    lines,
    omittedFootnotes: clean.omitted,
    clientRects: lines.map((x) => ({
      ...x.rect,
      width: x.rect.right - x.rect.left,
      height: x.rect.bottom - x.rect.top,
    })),
  };
}
function fullPageSelection(state, referencePoint, final) {
  const rows = buildTextRows(state);
  if (!rows.length) return null;
  const columns = [...new Set(rows.flatMap((row) => row.segments.map((segment) => segment.column)))].sort(
      (a, b) => a - b,
    ),
    lines = [];
  for (const entry of columnReadingEntries(rows, columns)) {
    const slice = rowSlice(entry.segment, -Infinity, Infinity);
    if (slice && slice.text) lines.push(slice);
  }
  if (!lines.length) return null;
  const clean = final ? cleanLinesForAI(state, lines) : { text: '', lines: [], omitted: 0 };
  return {
    text: final ? joinLineText(lines) : '',
    cleanText: clean.text,
    cleanLines: clean.lines,
    lines,
    omittedFootnotes: clean.omitted,
    clientRects: lines.map((x) => ({
      ...x.rect,
      width: x.rect.right - x.rect.left,
      height: x.rect.bottom - x.rect.top,
    })),
  };
}
function selectionGeometry(state, lines, final) {
  const box = state.wrap.getBoundingClientRect(),
    rects = [],
    quads = [],
    clientRects = (lines || []).map((line) => line.rect || line).filter(Boolean);
  for (const r of clientRects) {
    const l = Math.max(0, r.left - box.left),
      t = Math.max(0, r.top - box.top),
      rr = Math.min(box.width, r.right - box.left),
      bb = Math.min(box.height, r.bottom - box.top);
    if (rr <= l || bb <= t) continue;
    rects.push({ x: l / box.width, y: t / box.height, w: (rr - l) / box.width, h: (bb - t) / box.height });
    if (final) {
      const tl = state.viewport.convertToPdfPoint(l, t),
        tr = state.viewport.convertToPdfPoint(rr, t),
        bl = state.viewport.convertToPdfPoint(l, bb),
        br = state.viewport.convertToPdfPoint(rr, bb);
      quads.push([tl[0], tl[1], tr[0], tr[1], bl[0], bl[1], br[0], br[1]]);
    }
  }
  return { rects, quads, clientRects };
}
function selectionPart(state, result, final) {
  const full = selectionGeometry(state, final ? result.lines : result.clientRects, final),
    cleanLines = final && result.cleanLines?.length ? result.cleanLines : result.lines,
    clean = selectionGeometry(state, final ? cleanLines : result.clientRects, final),
    rawText = final ? result.text : '',
    text = final ? result.cleanText || rawText : '';
  return {
    page: Number(state.wrap.dataset.page),
    rawText,
    text,
    omittedFootnotes: Number(result.omittedFootnotes) || 0,
    rects: full.rects,
    quads: full.quads,
    aiRects: clean.rects,
    aiQuads: clean.quads,
    clientRects: full.clientRects,
  };
}
function pageAtPoint(y, fallback) {
  let best = null,
    dist = Infinity;
  for (const [no, s] of pageStates) {
    if (!s.rendered || !s.viewport) continue;
    const b = s.wrap.getBoundingClientRect(),
      d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    if (d < dist) {
      dist = d;
      best = no;
    }
  }
  return best || fallback;
}
function clampToPage(state, p) {
  const b = state.wrap.getBoundingClientRect();
  return { x: Math.max(b.left, Math.min(b.right, p.x)), y: Math.max(b.top, Math.min(b.bottom, p.y)) };
}
function pointOnPage(state, p) {
  const b = state.wrap.getBoundingClientRect();
  return p.localX === undefined
    ? clampToPage(state, p)
    : {
        x: Math.max(b.left, Math.min(b.right, b.left + p.localX)),
        y: Math.max(b.top, Math.min(b.bottom, b.top + p.localY)),
      };
}
function referencePointOnPage(state, p) {
  const source = pageStates.get(p.page),
    sourceBox = source?.wrap.getBoundingClientRect(),
    localX = p.localX === undefined ? (sourceBox ? p.x - sourceBox.left : p.x) : p.localX,
    box = state.wrap.getBoundingClientRect();
  return { x: box.left + Math.max(0, Math.min(box.width, localX)), y: box.top + box.height / 2 };
}
function applyCoordinateSelection(start, end, final) {
  end = { ...end, page: end.page || pageAtPoint(end.y, start.page) };
  let first = start,
    last = end;
  if (
    first.page > last.page ||
    (first.page === last.page && (first.y > last.y || (first.y === last.y && first.x > last.x)))
  ) {
    const t = first;
    first = last;
    last = t;
  }
  const parts = [],
    allRects = [],
    oldMap = new Map((selected?.pages || []).map((p) => [p.page, p])),
    crossed = first.page !== last.page,
    liveCache = final ? null : dragStart?.liveParts;
  for (let no = first.page; no <= last.page; no++) {
    const state = pageStates.get(no);
    if (!state || !state.rendered || !state.viewport) {
      if (final && crossed) {
        clearSelection();
        if (state) renderPage(no);
        showError(
          trUI(
            'Wait for all pages in the selection to load, then select again.',
            '跨页中有页面尚未加载完整，请稍等页面显示后重新划选。',
          ),
          'error',
        );
        return;
      }
      continue;
    }
    const fixed = crossed && no < last.page,
      cacheKey =
        no === first.page ? 'tail:' + no : 'full:' + no + ':' + Math.round((first.localX ?? first.x) / 40);
    let part = fixed && liveCache?.get(cacheKey),
      result = null;
    if (!part) {
      if (!crossed) result = coordinateSelection(state, pointOnPage(state, first), pointOnPage(state, last));
      else if (no === first.page)
        result = boundarySelection(state, pointOnPage(state, first), 'toEnd', final);
      else if (no === last.page)
        result = boundarySelection(state, pointOnPage(state, last), 'fromStart', final);
      else result = fullPageSelection(state, referencePointOnPage(state, first), final);
      if (!result) {
        if (final && crossed) {
          clearSelection();
          showError(
            trUI(
              'Some pages have no selectable text. Select a smaller passage.',
              '跨页中有页面没有可划选文字，请缩小范围或分段选择。',
            ),
            'error',
          );
          return;
        }
        continue;
      }
      if (final && crossed) result = removeRunningLines(result, state, no, first.page, last.page);
      part = selectionPart(state, result, final);
      if (fixed && liveCache) liveCache.set(cacheKey, part);
    }
    if (part.rects.length) {
      parts.push(part);
      if (final) allRects.push(...part.clientRects);
    }
  }
  if (!parts.length) return;
  const rawText = final ? joinSelectionPageTexts(parts, 'rawText') : '',
    aiText = final ? joinSelectionPageTexts(parts, 'text') || rawText : '',
    omittedFootnotes = parts.reduce((sum, part) => sum + (Number(part.omittedFootnotes) || 0), 0);
  selected = {
    page: parts[0].page,
    endPage: parts.at(-1).page,
    text: aiText,
    rawText,
    pages: parts,
    omittedFootnotes,
    characterCount: rawText.length,
    tooLong: aiText.length > MAX_SELECTION_CHARACTERS,
  };
  const newMap = new Map(parts.map((p) => [p.page, p]));
  for (const no of new Set([...oldMap.keys(), ...newMap.keys()]))
    if (final || oldMap.get(no) !== newMap.get(no)) paintSelectionPreview(no, final);
  if (final) {
    updatePageLabel();
    updateScope();
    const visible = allRects.filter((r) => r.bottom > 0 && r.top < innerHeight),
      pool = visible.length ? visible : allRects,
      b = pool.reduce(
        (o, r) => ({
          left: Math.min(o.left, r.left),
          top: Math.min(o.top, r.top),
          right: Math.max(o.right, r.right),
          bottom: Math.max(o.bottom, r.bottom),
        }),
        { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
      );
    b.width = b.right - b.left;
    b.height = b.bottom - b.top;
    showTools(b);
    if (selected.tooLong)
      showError(
        trUI('Selected ', '已完整选中 ') +
          selected.characterCount.toLocaleString() +
          trUI(
            '  characters. Copy keeps all text. For AI, select at most ',
            ' 个字符；复制不会截断。AI 提问请缩小到 ',
          ) +
          MAX_SELECTION_CHARACTERS.toLocaleString() +
          trUI('  characters.', ' 个字符以内。'),
        'error',
      );
  }
}
function beginTextDrag(e) {
  if (e.button !== 0 || !e.target.closest('.textLayer')) {
    dragStart = null;
    selecting = false;
    return;
  }
  els.viewer.tabIndex = -1;
  els.viewer.focus({ preventScroll: true });
  const wrap = e.target.closest('.pagewrap'),
    state = pageStates.get(Number(wrap.dataset.page));
  if (!state || !state.rendered) return;
  e.preventDefault();
  clearSelection();
  buildTextRows(state);
  selecting = true;
  const no = Number(wrap.dataset.page),
    box = wrap.getBoundingClientRect();
  dragStart = {
    page: no,
    x: e.clientX,
    y: e.clientY,
    localX: e.clientX - box.left,
    localY: e.clientY - box.top,
    current: { x: e.clientX, y: e.clientY },
    pointerId: e.pointerId,
    lastPreview: 0,
    lastSync: 0,
    lastFrame: performance.now(),
    lastWheel: 0,
    lastMouseWheelAt: 0,
    edgeSince: 0,
    edgeDirection: 0,
    liveParts: new Map(),
  };
  els.pages.setPointerCapture?.(e.pointerId);
}
function dragSelectionFrame(now) {
  moveTextDrag.raf = 0;
  if (!dragStart) return;
  const p = dragStart.current,
    edge = 120,
    top = els.viewer.getBoundingClientRect().top,
    bottom = els.viewer.getBoundingClientRect().bottom,
    wheelActive = now - dragStart.lastWheel < 90,
    rawPressure = wheelActive
      ? 0
      : p.y > bottom - edge
        ? (p.y - (bottom - edge)) / edge
        : p.y < top + edge
          ? -(top + edge - p.y) / edge
          : 0,
    pressure = Math.sign(rawPressure) * Math.max(0, (Math.abs(rawPressure) - 0.12) / 0.88),
    direction = Math.sign(pressure),
    dt = Math.min(64, Math.max(8, now - dragStart.lastFrame));
  dragStart.lastFrame = now;
  let delta = 0;
  if (direction) {
    if (dragStart.edgeDirection !== direction) {
      dragStart.edgeDirection = direction;
      dragStart.edgeSince = now;
    }
    const depth = Math.min(1.2, Math.abs(pressure)),
      held = Math.max(0, (now - dragStart.edgeSince) / 1000),
      speed = Math.min(1800, 160 + 900 * Math.pow(depth, 1.8) + Math.min(600, held * 240));
    delta = direction * Math.min(96, (speed * dt) / 1000);
  } else if (!wheelActive) {
    dragStart.edgeDirection = 0;
    dragStart.edgeSince = 0;
  }
  if (delta) {
    els.viewer.scrollTop += delta;
    if (now - dragStart.lastSync >= 110) {
      dragStart.lastSync = now;
      scheduleSync();
    }
  }
  const previewEvery = delta ? 120 : 46,
    due = now - dragStart.lastPreview >= previewEvery;
  if (due) {
    dragStart.lastPreview = now;
    applyCoordinateSelection(dragStart, { ...p, page: pageAtPoint(p.y, dragStart.page) }, false);
  }
  if ((delta || !due) && dragStart) moveTextDrag.raf = requestAnimationFrame(dragSelectionFrame);
}
function moveTextDrag(e) {
  if (!selecting || !dragStart || e.pointerId !== dragStart.pointerId) return;
  e.preventDefault();
  dragStart.current = { x: e.clientX, y: e.clientY };
  if (!moveTextDrag.raf) moveTextDrag.raf = requestAnimationFrame(dragSelectionFrame);
}
function selectionWheel(e) {
  if (readerPinchWheel(e)) return;
  if (!e.deltaY) return;
  const legacy = Math.abs(Number(e.wheelDeltaY) || 0),
    notchUnits = legacy / 120,
    notchedWheel = legacy >= 100 && Math.abs(notchUnits - Math.round(notchUnits)) < 0.06,
    certainMouse = e.deltaMode !== 0 || notchedWheel,
    now = performance.now();
  if (!selecting || !dragStart) {
    if (!certainMouse) return;
    const direction = Math.sign(e.deltaY),
      sameDirection = direction === (selectionWheel.readerMouseDirection || 0),
      tooSoon = sameDirection && now - (selectionWheel.readerMouseAt || -Infinity) < 44;
    e.preventDefault();
    if (tooSoon) return;
    selectionWheel.readerMouseAt = now;
    selectionWheel.readerMouseDirection = direction;
    const notches = notchedWheel
        ? Math.max(1, Math.round(notchUnits))
        : Math.max(1, Math.abs(e.deltaY) / (e.deltaMode === 1 ? 3 : 100)),
      step = direction * Math.min(64, Math.max(24, notches * 28));
    els.viewer.scrollTop += step;
    return;
  }
  const mouseWheel = certainMouse || Math.abs(e.deltaY) >= 80;
  if (mouseWheel && now - (dragStart.lastMouseWheelAt || 0) < 55) {
    e.preventDefault();
    dragStart.lastWheel = now;
    return;
  }
  if (mouseWheel) dragStart.lastMouseWheelAt = now;
  let step;
  if (!mouseWheel) {
    const raw = e.deltaY,
      factor = Math.min(8, 4.2 + Math.abs(e.deltaY) / 18);
    step = Math.sign(raw) * Math.min(960, Math.max(12, Math.abs(raw) * factor));
  } else {
    const notches = notchedWheel
      ? Math.max(1, Math.round(notchUnits))
      : Math.max(1, Math.abs(e.deltaY) / (e.deltaMode === 1 ? 3 : 100));
    step = Math.sign(e.deltaY) * Math.min(96, Math.max(12, notches * 14));
  }
  e.preventDefault();
  els.viewer.scrollTop += step;
  const direction = Math.sign(step);
  dragStart.lastWheel = now;
  dragStart.edgeDirection = direction;
  if (!dragStart.edgeSince) dragStart.edgeSince = now;
  if (now - dragStart.lastSync >= 90) {
    dragStart.lastSync = now;
    scheduleSync();
  }
  if (!moveTextDrag.raf) moveTextDrag.raf = requestAnimationFrame(dragSelectionFrame);
}
function finishTextDrag(e) {
  if (!selecting || !dragStart || e.pointerId !== dragStart.pointerId) return;
  e.preventDefault();
  const start = dragStart,
    end = { x: e.clientX, y: e.clientY, page: pageAtPoint(e.clientY, dragStart.page) };
  dragStart = null;
  selecting = false;
  try {
    els.pages.releasePointerCapture?.(e.pointerId);
  } catch (_e) {}
  if (end.page === start.page && Math.hypot(end.x - start.x, end.y - start.y) < 3) {
    clearSelection();
    return;
  }
  applyCoordinateSelection(start, end, true);
  if (liveTranslateEnabled && selected && !selected.tooLong) startLiveTranslation(selected);
  scheduleSync();
}
function cancelTextDrag(e) {
  if (!dragStart || e.pointerId !== dragStart.pointerId) return;
  dragStart = null;
  selecting = false;
  clearSelection();
}
function setFormulaBoxMode(active, message = true) {
  if (active && !apiReady('formula')) return;
  if (active && visualBoxMode) setVisualBoxMode(false, false);
  formulaBoxMode = !!active;
  els.formulaBox.classList.toggle('active', formulaBoxMode);
  els.formulaBox.setAttribute('aria-pressed', formulaBoxMode ? 'true' : 'false');
  els.formulaBox.innerHTML = formulaBoxMode
    ? trUI(
        '<strong>Selecting</strong><span>Draw a box around the entire equation</span>',
        '<strong>框选中</strong><span>拖动框住完整公式</span>',
      )
    : trUI(
        '<strong>Extract equation</strong><span>Draw a box to extract an equation</span>',
        '<strong>提取公式</strong><span>点击开启；框中即提取</span>',
      );
  els.formulaBox.title = formulaBoxMode
    ? trUI(
        'Draw a box around one equation or a vertical group.',
        '框选已启用：拖动框住完整公式或纵向公式组即可提取',
      )
    : trUI(
        'Draw a box around one equation or a vertical group of equations',
        '点击开启后，框住完整公式或纵向公式组即可提取',
      );
  if (els.formulaContinue) {
    els.formulaContinue.setAttribute('aria-pressed', formulaBoxMode ? 'true' : 'false');
    els.formulaContinue.textContent = formulaBoxMode
      ? trUI('Cancel selection', '取消框选')
      : trUI('Extract another', '继续提取公式');
  }
  els.pages.classList.toggle('formula-box-mode', formulaBoxMode);
  if (!formulaBoxMode && formulaBoxDrag) {
    formulaBoxDrag.draft?.remove();
    formulaBoxDrag = null;
  }
  syncFlowBoxMode();
  if (!formulaBoxMode) cancelFlowBox('formula');
  if (formulaBoxMode) hideStatus();
  else if (message) showError(trUI('Equation selection off.', '已退出公式提取。'), 'info');
}
function setVisualBoxMode(active, message = true) {
  if (active && !apiReady('chart')) return;
  if (active && formulaBoxMode) setFormulaBoxMode(false, false);
  visualBoxMode = !!active;
  els.visualBox.classList.toggle('active', visualBoxMode);
  els.visualBox.setAttribute('aria-pressed', visualBoxMode ? 'true' : 'false');
  els.visualBox.innerHTML = visualBoxMode
    ? trUI(
        '<strong>Selecting</strong><span>Draw a box around the figure</span>',
        '<strong>框选中</strong><span>拖动框住整幅图表</span>',
      )
    : trUI(
        '<strong>Select a figure</strong><span>Select all or part of it</span>',
        '<strong>框选图表提问</strong><span>整图、局部都可框</span>',
      );
  els.visualBox.title = visualBoxMode
    ? trUI(
        'Select a chart, label, legend, axis, table heading or individual value',
        '框选已启用：可框整幅图表，也可只框标题、图例、坐标轴、表头或某个数值',
      )
    : trUI(
        'Select all or part of a figure, then ask below',
        '点击开启后，框住图或表的整幅或局部，再在下方自由提问',
      );
  els.pages.classList.toggle('visual-box-mode', visualBoxMode);
  if (!visualBoxMode && visualBoxDrag) {
    visualBoxDrag.draft?.remove();
    visualBoxDrag = null;
  }
  syncFlowBoxMode();
  if (!visualBoxMode) cancelFlowBox('visual');
  if (visualBoxMode) hideStatus();
  else if (message) showError(trUI('Figure selection off.', '已退出图表框选。'), 'info');
}
function formulaBoxRect(drag, clientX, clientY) {
  const box = drag.state.wrap.getBoundingClientRect(),
    x1 = Math.max(box.left, Math.min(box.right, drag.startX)),
    x2 = Math.max(box.left, Math.min(box.right, clientX)),
    y1 = Math.max(box.top, Math.min(box.bottom, drag.startY)),
    y2 = Math.max(box.top, Math.min(box.bottom, clientY)),
    left = Math.min(x1, x2) - box.left,
    top = Math.min(y1, y2) - box.top;
  return {
    x: left / box.width,
    y: top / box.height,
    w: Math.abs(x2 - x1) / box.width,
    h: Math.abs(y2 - y1) / box.height,
  };
}
function paintFormulaBoxDraft(drag, rect) {
  const d = drag.draft;
  d.style.left = rect.x * 100 + '%';
  d.style.top = rect.y * 100 + '%';
  d.style.width = rect.w * 100 + '%';
  d.style.height = rect.h * 100 + '%';
}
function mixedBoxClippingRisk(rows, left, right) {
  let clipped = 0;
  for (const row of rows) {
    const items = (row.items || []).slice().sort((a, b) => a.left - b.left),
      segments = [];
    for (const item of items) {
      const last = segments.at(-1),
        height = Math.max(1, Number(item.height) || 12),
        gap = last ? item.left - last.right : 0;
      if (!last || gap > Math.max(24, height * 4)) segments.push({ items: [item], right: item.right });
      else {
        last.items.push(item);
        last.right = Math.max(last.right, item.right);
      }
    }
    for (const segment of segments) {
      const chosen = segment.items.filter(
        (item) => (item.left + item.right) / 2 >= left && (item.left + item.right) / 2 <= right,
      );
      if (!chosen.length) continue;
      const text = chosen.map((item) => item.text).join(' '),
        words = text.match(/[A-Za-z]{2,}/g) || [],
        symbols = (text.match(/[=<>≤≥∑∫παλβγδεζηθικμνξοπρσεττυφχψω\^_{}]/g) || []).length;
      if (words.length < 4 || symbols > Math.max(1, words.length * 0.35)) continue;
      const segmentLeft = Math.min(...segment.items.map((item) => item.left)),
        segmentRight = Math.max(...segment.items.map((item) => item.right)),
        chosenOutside = chosen.some((item) => item.left < left - 3 || item.right > right + 3);
      if (chosenOutside || segmentLeft < left - 3 || segmentRight > right + 3) clipped++;
    }
  }
  return clipped;
}
function formulaBoxTextDetails(state, rect) {
  const box = state.wrap.getBoundingClientRect(),
    left = box.left + rect.x * box.width,
    top = box.top + rect.y * box.height,
    right = left + rect.w * box.width,
    bottom = top + rect.h * box.height,
    rows = [];
  for (const span of state.layer.querySelectorAll('span')) {
    const r = span.getBoundingClientRect(),
      cx = (r.left + r.right) / 2,
      cy = (r.top + r.bottom) / 2,
      text = String(span.textContent || '').trim();
    if (!text || cy < top || cy > bottom) continue;
    let row = null;
    for (let i = rows.length - 1; i >= 0; i--)
      if (Math.abs(rows[i].top - r.top) <= 3) {
        row = rows[i];
        break;
      }
    if (!row) {
      row = { top: r.top, items: [] };
      rows.push(row);
    }
    row.items.push({
      text,
      left: r.left,
      right: r.right,
      top: r.top,
      height: r.height || r.bottom - r.top,
      cx,
    });
  }
  const parts = [];
  for (const row of rows)
    for (const item of row.items) if (item.cx >= left && item.cx <= right) parts.push(item);
  return {
    text: parts
      .sort((a, b) => (Math.abs(a.top - b.top) > 3 ? a.top - b.top : a.left - b.left))
      .map((item) => item.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
    clippedProseRows: mixedBoxClippingRisk(rows, left, right),
  };
}
function formulaBoxText(state, rect) {
  return formulaBoxTextDetails(state, rect).text;
}
function beginFormulaBox(e) {
  if (!formulaBoxMode || e.button !== 0) return false;
  const wrap = e.target.closest('.pagewrap'),
    state = wrap && pageStates.get(Number(wrap.dataset.page));
  if (!state?.rendered || !state.viewport) return true;
  e.preventDefault();
  e.stopPropagation();
  clearSelection();
  const draft = document.createElement('div');
  draft.className = 'formula-box-draft';
  state.ann.appendChild(draft);
  formulaBoxDrag = {
    state,
    page: Number(wrap.dataset.page),
    startX: e.clientX,
    startY: e.clientY,
    pointerId: e.pointerId,
    draft,
  };
  paintFormulaBoxDraft(formulaBoxDrag, { x: 0, y: 0, w: 0, h: 0 });
  try {
    els.pages.setPointerCapture?.(e.pointerId);
  } catch (_e) {}
  return true;
}
function moveFormulaBox(e) {
  if (!formulaBoxDrag || e.pointerId !== formulaBoxDrag.pointerId) return false;
  e.preventDefault();
  paintFormulaBoxDraft(formulaBoxDrag, formulaBoxRect(formulaBoxDrag, e.clientX, e.clientY));
  return true;
}
async function finishFormulaBox(e) {
  if (!formulaBoxDrag || e.pointerId !== formulaBoxDrag.pointerId) return false;
  e.preventDefault();
  const drag = formulaBoxDrag,
    rect = formulaBoxRect(drag, e.clientX, e.clientY),
    box = drag.state.wrap.getBoundingClientRect();
  formulaBoxDrag = null;
  drag.draft.remove();
  try {
    els.pages.releasePointerCapture?.(e.pointerId);
  } catch (_e) {}
  setFormulaBoxMode(false, false);
  if (rect.w * box.width < 36 || rect.h * box.height < 24) {
    showError(
      trUI('The area is too small. Select the entire equation.', '框选范围太小，请重新框住完整公式。'),
    );
    return true;
  }
  const details = formulaBoxTextDetails(drag.state, rect),
    raw = details.text;
  if (details.clippedProseRows && mixedFormulaBoxSelection({ boxFormula: true, rawText: raw, text: raw })) {
    showError(
      trUI(
        'Include both ends of each line when extracting text with equations. Nothing was sent.',
        '正文＋公式提取需要把所选正文每一行的左右两端都框完整；本次未发送，请调整选区。',
      ),
      'error',
    );
    return true;
  }
  const label = trUI('Equation crop (p. ', '公式截图选区（第 ') + drag.page + trUI(' )', ' 页）'),
    part = {
      page: drag.page,
      text: raw || label,
      rawText: raw || label,
      rects: [rect],
      quads: [],
      omittedFootnotes: 0,
    };
  selected = {
    page: drag.page,
    endPage: drag.page,
    text: part.text,
    rawText: part.rawText,
    pages: [part],
    omittedFootnotes: 0,
    boxFormula: true,
  };
  paintSelectionPreview(drag.page, true);
  updatePageLabel();
  updateScope();
  await extractFormula(selected);
  return true;
}
function cancelFormulaBox(e) {
  if (!formulaBoxDrag || e.pointerId !== formulaBoxDrag.pointerId) return false;
  formulaBoxDrag.draft?.remove();
  formulaBoxDrag = null;
  setFormulaBoxMode(false, false);
  return true;
}
function beginVisualBox(e) {
  if (!visualBoxMode || e.button !== 0) return false;
  const wrap = e.target.closest('.pagewrap'),
    state = wrap && pageStates.get(Number(wrap.dataset.page));
  if (!state?.rendered || !state.viewport) return true;
  e.preventDefault();
  e.stopPropagation();
  clearSelection();
  const draft = document.createElement('div');
  draft.className = 'formula-box-draft visual-box-draft';
  state.ann.appendChild(draft);
  visualBoxDrag = {
    state,
    page: Number(wrap.dataset.page),
    startX: e.clientX,
    startY: e.clientY,
    pointerId: e.pointerId,
    draft,
  };
  paintFormulaBoxDraft(visualBoxDrag, { x: 0, y: 0, w: 0, h: 0 });
  els.pages.setPointerCapture?.(e.pointerId);
  return true;
}
function moveVisualBox(e) {
  if (!visualBoxDrag || e.pointerId !== visualBoxDrag.pointerId) return false;
  e.preventDefault();
  paintFormulaBoxDraft(visualBoxDrag, formulaBoxRect(visualBoxDrag, e.clientX, e.clientY));
  return true;
}
function visualBoxQuads(state, rect) {
  const v = state.viewport,
    l = rect.x * v.width,
    t = rect.y * v.height,
    r = (rect.x + rect.w) * v.width,
    b = (rect.y + rect.h) * v.height;
  return [
    [
      ...v.convertToPdfPoint(l, t),
      ...v.convertToPdfPoint(r, t),
      ...v.convertToPdfPoint(l, b),
      ...v.convertToPdfPoint(r, b),
    ],
  ];
}
function finishVisualBox(e) {
  if (!visualBoxDrag || e.pointerId !== visualBoxDrag.pointerId) return false;
  e.preventDefault();
  const drag = visualBoxDrag,
    rect = formulaBoxRect(drag, e.clientX, e.clientY),
    box = drag.state.wrap.getBoundingClientRect();
  visualBoxDrag = null;
  drag.draft.remove();
  try {
    els.pages.releasePointerCapture?.(e.pointerId);
  } catch (_e) {}
  if (rect.w * box.width < 36 || rect.h * box.height < 24) {
    showError(
      trUI(
        'Drag to select a larger area. Selection mode is still on.',
        '请按住鼠标拖出足够大的范围，框选模式仍保持开启。',
      ),
      'info',
    );
    return true;
  }
  const raw = formulaBoxText(drag.state, rect),
    text = raw || trUI('Figure crop (p. ', '图表截图选区（第 ') + drag.page + trUI(' )', ' 页）'),
    part = {
      page: drag.page,
      text,
      rawText: text,
      rects: [{ ...rect }],
      quads: visualBoxQuads(drag.state, rect),
      omittedFootnotes: 0,
    };
  setVisualBoxMode(false, false);
  selected = {
    page: drag.page,
    endPage: drag.page,
    text,
    rawText: text,
    pages: [part],
    omittedFootnotes: 0,
    characterCount: text.length,
    boxVisual: true,
    manualVisualBox: true,
  };
  rememberVisualFocus(selected);
  paintSelectionPreview(drag.page, true);
  updatePageLabel();
  updateScope();
  switchPanel('chat');
  showError(
    trUI('Selection ready. Ask a question on the right.', '已保留框选范围，可在右侧提问或继续追问。'),
    'success',
  );
  els.q.focus();
  return true;
}
function cancelVisualBox(e) {
  if (!visualBoxDrag || e.pointerId !== visualBoxDrag.pointerId) return false;
  visualBoxDrag.draft?.remove();
  visualBoxDrag = null;
  return true;
}
function showTools(box) {
  const h = 44;
  for (const act of ['highlight'])
    els.tools.querySelector('[data-act="' + act + '"]').hidden = !!selected?.bilingualSelection;
  els.tools.querySelector('[data-act="pair"]').hidden =
    !!selected?.bilingualSelection ||
    !translationPairPending ||
    translationPairPending.documentKey !== docKey;
  els.tools.classList.add('show');
  const w = Math.min(els.tools.scrollWidth || 390, innerWidth - 16);
  els.tools.style.left = Math.max(8, Math.min(innerWidth - w - 8, box.left + box.width / 2 - w / 2)) + 'px';
  els.tools.style.top = Math.max(8, box.top - h - 8) + 'px';
}
function reopenSelectionTools(e) {
  if (!selected || selected.previewHidden) return;
  e.preventDefault();
  e.stopPropagation();
  showTools({ left: e.clientX - 1, top: e.clientY - 1, width: 2, height: 2 });
}
function paintSelectionPreview(no, force = false) {
  readerNavigation?.decorateOriginal(no);
  const s = pageStates.get(no);
  if (!s) return;
  const part = selected && !selected.previewHidden ? selected.pages?.find((p) => p.page === no) : null,
    signature = part
      ? part.rects.map((r) => [r.x, r.y, r.w, r.h].map((v) => v.toFixed(4)).join(',')).join(';')
      : '';
  if (!force && previewSignatures.get(no) === signature) return;
  previewSignatures.set(no, signature);
  s.ann.querySelectorAll('.selection-preview').forEach((x) => x.remove());
  if (!part) return;
  const kind = selected?.boxVisual
      ? ' visual-selection-preview'
      : selected?.boxFormula
        ? ' formula-selection-preview'
        : '',
    title = selected?.boxVisual
      ? trUI('Figure selection. Ask about it on the right.', '图表框选范围：可直接在右侧提问')
      : selected?.boxFormula
        ? trUI('Equation selection. Extracting, or select again.', '公式框选范围：正在提取或可重新框选')
        : trUI('Double-click or right-click to reopen the toolbar.', '右键或双击可再次打开操作栏'),
    fragment = document.createDocumentFragment();
  for (const r of part.rects) {
    const d = document.createElement('div');
    d.className = 'selection-preview' + kind;
    d.title = title;
    d.style.left = r.x * 100 + '%';
    d.style.top = r.y * 100 + '%';
    d.style.width = r.w * 100 + '%';
    d.style.height = r.h * 100 + '%';
    d.addEventListener('contextmenu', reopenSelectionTools);
    d.addEventListener('dblclick', reopenSelectionTools);
    fragment.appendChild(d);
  }
  s.ann.appendChild(fragment);
}
function hideSelectionPreview() {
  if (!selected) return;
  selected.previewHidden = true;
  const native = window.getSelection();
  if (native) native.removeAllRanges();
  els.tools.classList.remove('show');
  for (const part of selected.pages || []) paintSelectionPreview(part.page, true);
  updateScope();
}
async function finishFormulaBoxSafely(event) {
  if (!formulaBoxDrag) return;
  try {
    await finishFormulaBox(event);
  } catch (_error) {
    const requestId = formulaPending?.requestId;
    formulaBoxDrag?.draft?.remove();
    formulaBoxDrag = null;
    setFormulaBoxMode(false, false);
    clearFormulaPending();
    asking = false;
    setControls(!!pdf);
    showError(
      trUI(
        'Selection failed. Draw a box around the entire equation again.',
        '这次框选未能完成，请重新框住完整公式后松开鼠标。',
      ),
      'error',
    );
  }
}
// Finish even when the pointer leaves the PDF, or Safari does not deliver capture events.
document.addEventListener(
  'pointermove',
  (event) => {
    if (formulaBoxDrag) moveFormulaBox(event);
  },
  true,
);
document.addEventListener(
  'pointerup',
  (event) => {
    if (formulaBoxDrag) void finishFormulaBoxSafely(event);
  },
  true,
);
document.addEventListener(
  'mouseup',
  (event) => {
    if (formulaBoxDrag)
      void finishFormulaBoxSafely({
        pointerId: formulaBoxDrag.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        preventDefault: () => event.preventDefault(),
      });
  },
  true,
);
function clearSelection() {
  flowBoxVersion++;
  cancelFlowBox();
  clearFlowBoxPreview();
  const old = selected?.pages?.map((p) => p.page) || [];
  selected = null;
  const s = window.getSelection();
  if (s) s.removeAllRanges();
  els.tools.classList.remove('show');
  for (const no of old) paintSelectionPreview(no, true);
  updateScope();
}
function selectionPageLabel(target) {
  return target.endPage && target.endPage !== target.page
    ? trUI('p. ', '第 ') + target.page + '-' + target.endPage + trUI('', ' 页')
    : trUI('p. ', '第 ') + target.page + trUI('', ' 页');
}
function syncScopeToggle() {
  requestAnimationFrame(() =>
    els.scopeToggle.classList.toggle(
      'available',
      els.scope.classList.contains('expanded') || els.scope.scrollHeight > els.scope.clientHeight + 2,
    ),
  );
}
function setScopeExpanded(expanded) {
  els.scope.classList.toggle('expanded', !!expanded);
  els.scopeToggle.textContent = expanded ? trUI('Collapse', '收起') : trUI('Show full text', '展开完整内容');
  els.scopeToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  syncScopeToggle();
}
function switchPanel(panel) {
  const translations = panel === 'translations',
    formulas = panel === 'formulas',
    notes = panel === 'notes',
    search = panel === 'search',
    guide = panel === 'guide' && !!pdf,
    chat = !translations && !formulas && !notes && !search && !guide;
  els.chatSide.dataset.panel = guide
    ? 'guide'
    : translations
      ? 'translations'
      : formulas
        ? 'formulas'
        : notes
          ? 'notes'
          : search
            ? 'search'
            : 'chat';
  els.chatPanel.hidden = !chat;
  els.guidePanel.hidden = !guide;
  els.translationsPanel.hidden = !translations;
  els.formulasPanel.hidden = !formulas;
  els.notesPanel.hidden = !notes;
  els.fullTextSearchPanel.hidden = !search;
  els.chatTab.classList.toggle('active', chat);
  els.guideTab.classList.toggle('active', guide);
  els.translationsTab.classList.toggle('active', translations);
  els.formulasTab.classList.toggle('active', formulas);
  els.notesTab.classList.toggle('active', notes);
  for (const [tab, on] of [
    [els.chatTab, chat],
    [els.guideTab, guide],
    [els.translationsTab, translations],
    [els.formulasTab, formulas],
    [els.notesTab, notes],
  ])
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
}
function updateScope() {
  setScopeExpanded(false);
  if (selected) {
    const crossed = selected.endPage && selected.endPage !== selected.page,
      count = Number(selected.characterCount) || String(selected.rawText || '').length,
      kind = selected.boxVisual
        ? trUI('Figure', '图表框选')
        : selected.bilingualQuote
          ? trUI('Linked translation', '划选译文 · 已关联原文')
          : trUI('Selected text', '圈中部分');
    els.label.textContent =
      selectionPageLabel(selected) +
      ' · ' +
      kind +
      ' · ' +
      count.toLocaleString() +
      trUI(' characters', ' 字') +
      (selected.tooLong ? trUI('  · Too long to send', ' · 选区过长，AI 暂不发送') : '');
    els.scope.textContent = selected.bilingualQuote
      ? trUI('Translation:', '划选译文：') +
        selected.bilingualQuote +
        trUI('\n\nSource:', '\n\n对应原文：') +
        selected.rawText
      : selected.rawText;
    els.scope.title =
      (selected.boxVisual
        ? trUI('Readable text in figure: ', '框选图表内可读取文字共 ')
        : trUI('Selection length: ', '完整选区共 ')) +
      count.toLocaleString() +
      trUI('  characters. This is a shortened preview.', ' 个字符；右侧当前仅为折叠预览。');
    els.scope.classList.add('selected');
    els.clear.classList.add('show');
    els.q.placeholder = selected.tooLong
      ? trUI('Select less text to ask…', '请缩小选区后再提问……')
      : selected.boxVisual
        ? trUI('Ask about a panel, row, column or value…', '询问整幅图表、panel、行列或某个数字……')
        : crossed
          ? trUI('Ask about the selected pages…', '针对跨页选区自由提问……')
          : trUI('Ask about the selection…', '针对圈中部分自由提问……');
  } else if (pdf) {
    els.label.textContent = trUI('p. ', '第 ') + pageNo + trUI(' · Current page', ' 页 · 当前页');
    els.scope.textContent = pageTexts[pageNo] || trUI('Reading page text…', '正在读取当前页文字……');
    els.scope.removeAttribute('title');
    els.scope.classList.remove('selected');
    els.clear.classList.remove('show');
    els.q.placeholder = trUI('Ask about this page or select a passage…', '询问当前页，或先划中一段文字……');
  } else {
    els.scope.removeAttribute('title');
    els.scope.classList.remove('selected');
    els.clear.classList.remove('show');
  }
}
function searchText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}
function clearPageSearchHits(state) {
  if (!state?.layer) return;
  for (const mark of [...state.layer.querySelectorAll('mark.reader-search-hit')])
    mark.replaceWith(document.createTextNode(mark.textContent || ''));
  state.layer.normalize();
}
function clearSearchHits() {
  for (const state of pageStates.values()) clearPageSearchHits(state);
  fullTextSearchPages.clear();
}
function markSearchText(span, needle) {
  const hits = [],
    walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT),
    nodes = [];
  let current;
  while ((current = walker.nextNode())) nodes.push(current);
  for (const node of nodes) {
    const raw = node.data || '',
      lower = raw.toLocaleLowerCase(),
      rawNeedle = String(needle).toLocaleLowerCase();
    if (!raw || !lower.includes(rawNeedle)) continue;
    const ranges = [];
    let at = 0;
    while ((at = lower.indexOf(rawNeedle, at)) >= 0) {
      ranges.push([at, at + rawNeedle.length]);
      at += Math.max(1, rawNeedle.length);
    }
    if (!ranges.length) continue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start > cursor) fragment.append(document.createTextNode(raw.slice(cursor, start)));
      const mark = document.createElement('mark');
      mark.className = 'reader-search-hit';
      mark.textContent = raw.slice(start, end);
      fragment.append(mark);
      hits.push(mark);
      cursor = end;
    }
    if (cursor < raw.length) fragment.append(document.createTextNode(raw.slice(cursor)));
    node.replaceWith(fragment);
  }
  return hits;
}
function paintSearchHits(no) {
  const state = pageStates.get(no),
    needle = searchText(fullTextSearchQuery);
  if (!state?.rendered || !needle) return [];
  clearPageSearchHits(state);
  const hits = [];
  for (const span of state.layer.querySelectorAll('span'))
    if (!span.querySelector('span')) hits.push(...markSearchText(span, needle));
  fullTextSearchPages.add(no);
  return hits;
}
function appendSearchSnippet(node, text, query) {
  const lower = String(text).toLocaleLowerCase(),
    rawNeedle = String(query).toLocaleLowerCase(),
    at = lower.indexOf(rawNeedle);
  if (at < 0) {
    node.textContent = text;
    return;
  }
  node.append(document.createTextNode(text.slice(0, at)));
  const mark = document.createElement('mark');
  mark.className = 'fulltext-search-snippet-hit';
  mark.textContent = text.slice(at, at + rawNeedle.length);
  node.append(mark, document.createTextNode(text.slice(at + rawNeedle.length)));
}
function renderFullTextSearch() {
  const query = searchText(els.fullTextSearchInput.value);
  fullTextSearchQuery = query;
  clearSearchHits();
  els.fullTextSearchResults.replaceChildren();
  if (!query) {
    els.fullTextSearchMeta.textContent = trUI(
      'Search the text and footnotes.',
      '输入词句后，在正文和脚注中查找。',
    );
    return;
  }
  const matches = [];
  for (let no = 1; no <= pdf.numPages; no++) {
    const source = String(pageTexts[no] || ''),
      lower = searchText(source),
      at = lower.indexOf(query);
    if (at < 0) continue;
    matches.push({ page: no, text: source, at });
  }
  els.fullTextSearchMeta.textContent = matches.length
    ? trUI('Found ', '找到 ') +
      matches.length +
      trUI('  matching pages, including footnotes.', ' 页匹配；正文和脚注都会列出。')
    : trUI('No matches.', '未找到匹配内容。');
  if (pdf && Object.keys(pageTexts).length < pdf.numPages)
    els.fullTextSearchMeta.textContent +=
      trUI(' · Searched ', ' · 已检索 ') +
      Object.keys(pageTexts).length +
      '/' +
      pdf.numPages +
      trUI('  pages. Indexing the rest…', ' 页，继续准备其余页');
  for (const hit of matches.slice(0, 60)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'fulltext-search-result';
    const begin = Math.max(0, hit.at - 72),
      end = Math.min(hit.text.length, hit.at + query.length + 130),
      snippet = (begin ? '…' : '') + hit.text.slice(begin, end) + (end < hit.text.length ? '…' : '');
    const page = document.createElement('b'),
      preview = document.createElement('span');
    page.textContent = trUI('p. ', '第 ') + hit.page + trUI('', ' 页');
    appendSearchSnippet(preview, snippet, query);
    card.append(page, preview);
    card.addEventListener('click', () => goToSearchHit(hit.page, card));
    els.fullTextSearchResults.appendChild(card);
  }
  for (const [no, state] of pageStates) if (state.rendered) paintSearchHits(no);
}
async function goToSearchHit(no, card = null) {
  pageNo = no;
  updatePageLabel();
  const state = pageStates.get(no);
  if (!state) return;
  await renderPage(no);
  const hits = paintSearchHits(no),
    first = hits[0];
  els.fullTextSearchResults.querySelectorAll('.active').forEach((node) => node.classList.remove('active'));
  card?.classList.add('active');
  const box = first?.getBoundingClientRect(),
    pageBox = state.wrap.getBoundingClientRect(),
    ratio = box ? Math.max(0, Math.min(1, (box.top - pageBox.top) / Math.max(1, pageBox.height))) : 0.3;
  scrollReaderPage(no, { behavior: 'smooth', ratio });
  scheduleReadingRecord();
  showError(
    trUI('Jumped to page ', '已跳到第 ') + no + trUI('  and highlighted the match.', ' 页，并标出匹配词。'),
    'info',
  );
}
function openFullTextSearch() {
  if (!pdf) return;
  switchPanel('search');
  els.fullTextSearchInput.focus();
  renderFullTextSearch();
}
function closeFullTextSearch() {
  switchPanel('chat');
  fullTextSearchQuery = '';
  clearSearchHits();
}

function newId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : 'note-' + Date.now() + '-' + Math.random().toString(16).slice(2);
}
function annotationSnapshot() {
  return annotations.map((a) => ({
    ...a,
    rects: a.rects.map((r) => ({ ...r })),
    quads: a.quads.map((q) => q.slice()),
    translationHighlights: Array.isArray(a.translationHighlights)
      ? a.translationHighlights
          .filter((item) => item && typeof item === 'object')
          .map((item) => ({
            ...item,
            sourcePages: (Array.isArray(item.sourcePages) ? item.sourcePages : []).map((part) => ({
              page: part.page,
              rects: (Array.isArray(part.rects) ? part.rects : []).map((rect) => ({ ...rect })),
              quads: (Array.isArray(part.quads) ? part.quads : [])
                .filter(Array.isArray)
                .map((quad) => quad.slice()),
            })),
          }))
      : a.translationHighlights,
  }));
}
function refreshAnnotations() {
  saveNotes();
  for (const [no, s] of pageStates) if (s.rendered) paintNotes(no);
  renderTranslationList();
  renderNoteList();
  guideActiveActions?.sync();
  setControls(!!pdf);
}
function commitAnnotations(next) {
  annotationUndo.push(annotationSnapshot());
  if (annotationUndo.length > 60) annotationUndo.shift();
  annotations = next;
  annotationRedo = [];
  refreshAnnotations();
}
function undoAnnotations() {
  if (!annotationUndo.length) return;
  annotationRedo.push(annotationSnapshot());
  annotations = annotationUndo.pop();
  pinnedNote = '';
  hidePopover();
  refreshAnnotations();
  showError(trUI('Undid the last highlight or note.', '已撤销上一步高亮或批注。'));
}
function redoAnnotations() {
  if (!annotationRedo.length) return;
  annotationUndo.push(annotationSnapshot());
  annotations = annotationRedo.pop();
  pinnedNote = '';
  hidePopover();
  refreshAnnotations();
  showError(trUI('Restored the last highlight or note.', '已恢复上一步高亮或批注。'));
}
function mergeHighlightRects(input) {
  const rects = (input || [])
      .map((r) => ({ x: +r.x, y: +r.y, w: +r.w, h: +r.h }))
      .filter((r) => [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0)
      .sort((a, b) => a.y - b.y || a.x - b.x),
    out = [];
  for (const r of rects) {
    let merged = false;
    for (let i = out.length - 1; i >= Math.max(0, out.length - 5); i--) {
      const a = out[i],
        overlap = Math.min(a.y + a.h, r.y + r.h) - Math.max(a.y, r.y),
        sameLine = overlap >= Math.min(a.h, r.h) * 0.46,
        gap = r.x - (a.x + a.w);
      if (!sameLine || gap > Math.max(0.012, Math.min(a.h, r.h) * 0.8) || r.x > a.x + a.w + 0.02) continue;
      const x = Math.min(a.x, r.x),
        y = Math.min(a.y, r.y),
        right = Math.max(a.x + a.w, r.x + r.w),
        bottom = Math.max(a.y + a.h, r.y + r.h);
      out[i] = { x, y, w: right - x, h: bottom - y };
      merged = true;
      break;
    }
    if (!merged) out.push(r);
  }
  return out;
}
function noteKindLabel(a) {
  if (a.kind === 'translation') return trUI('AI translation', 'AI 翻译');
  if (a.kind === 'user_note' || a.userEdited) return trUI('My note', '我的批注');
  if (a.kind === 'commentary')
    return a.origin === 'saved_answer' ? trUI('AI response', 'AI 回答') : trUI('AI explanation', 'AI 解读');
  return trUI('Highlight', '高亮');
}
function annotationTargetSnapshot(target) {
  const parts = target?.pages || [target];
  return {
    bilingualSelection: !!target.bilingualSelection,
    bilingualQuote: String(target.bilingualQuote || ''),
    boxVisual: !!target.boxVisual,
    manualVisualBox: !!target.manualVisualBox,
    page: target.page,
    endPage: target.endPage || target.page,
    text: String(target.text || target.rawText || ''),
    rawText: String(target.rawText || target.text || ''),
    pages: parts.map((part) => ({
      page: part.page,
      text: String(part.text || target.text || ''),
      rawText: String(part.rawText || part.text || target.rawText || target.text || ''),
      rects: (part.rects || []).map((rect) => ({ ...rect })),
      quads: (part.quads || []).map((quad) => quad.slice()),
      aiRects: (part.aiRects || part.rects || []).map((rect) => ({ ...rect })),
      aiQuads: (part.aiQuads || part.quads || []).map((quad) => quad.slice()),
      omittedFootnotes: Number(part.omittedFootnotes) || 0,
    })),
    omittedFootnotes: Number(target.omittedFootnotes) || 0,
    previewHidden: false,
  };
}
function addAnnotation(target, note, kind = 'commentary', options = {}) {
  if (!target) return null;
  const groupId = options.groupId || newId(),
    createdAt = new Date().toISOString(),
    cleanNote = options.preserveAuthorText
      ? String(note || '').trim()
      : kind === 'translation'
        ? cleanTranslationDisplayText(note)
        : cleanAiDisplayText(note),
    parts = target.pages || [target],
    annotationKind = cleanNote ? kind : 'highlight',
    added = parts.map((part, i) => {
      const translation = annotationKind === 'translation',
        hasAiGeometry = translation && Array.isArray(part.aiRects),
        rects = hasAiGeometry ? part.aiRects : part.rects,
        quads = hasAiGeometry ? part.aiQuads || [] : part.quads;
      return {
        id: newId(),
        groupId,
        boxVisual: !!target.boxVisual,
        manualVisualBox: !!target.manualVisualBox,
        page: part.page,
        endPage: parts.at(-1).page,
        text: String(part.text || target.text || ''),
        rawText: String(part.rawText || part.text || target.rawText || target.text || ''),
        sourceText: String(target.text || target.rawText || ''),
        rawSourceText: String(target.rawText || target.text || ''),
        rects: mergeHighlightRects(rects),
        quads: (quads || []).map((q) => q.slice()),
        note: cleanNote,
        kind: annotationKind,
        origin:
          options.origin ||
          (annotationKind === 'user_note'
            ? 'user'
            : annotationKind === 'commentary'
              ? 'ai_commentary'
              : annotationKind),
        question: String(options.question || ''),
        sourceKey: String(options.sourceKey || ''),
        userEdited: !!options.userEdited,
        createdAt,
        updatedAt: createdAt,
        groupStart: i === 0,
      };
    });
  commitAnnotations([...annotations, ...added]);
  if (!options.preserveSelection) clearSelection();
  return groupId;
}
function annotationGroup(a) {
  const key = a?.groupId || a?.id;
  return annotations.filter((item) => (item.groupId || item.id) === key);
}
function closeNoteEditor() {
  noteEditorState = null;
  els.noteEditor.hidden = true;
  els.noteEditorInput.value = '';
}
function focusInlineCardEditor(list, key, prefill = '') {
  requestAnimationFrame(() => {
    const card = list?.querySelector('[data-group="' + CSS.escape(key) + '"]'),
      input = card?.querySelector('.inline-card-editor textarea');
    if (!input) return;
    if (prefill) input.value = prefill;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
}
function openNoteEditor(target, annotation = null) {
  if (!target) return;
  const group = annotation ? annotationGroup(annotation) : [],
    root = group.find((item) => item.groupStart) || group[0] || annotation,
    note = root?.note || '';
  if (root) {
    const key = root.groupId || root.id;
    noteEditorState = { inline: true, mode: 'note', target: annotationTargetSnapshot(target), groupId: key };
    els.noteEditor.hidden = true;
    switchPanel('notes');
    renderNoteList();
    focusInlineCardEditor(els.noteList, key);
    return;
  }
  noteEditorState = { target: annotationTargetSnapshot(target), groupId: '' };
  els.noteEditorTitle.textContent = trUI('New note', '新建批注');
  els.noteEditorInput.value = note;
  switchPanel('notes');
  els.noteEditor.hidden = false;
  requestAnimationFrame(() => {
    els.noteEditor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    els.noteEditorInput.focus();
    els.noteEditorInput.setSelectionRange(note.length, note.length);
  });
}
function openTranslationEditor(annotation) {
  if (!annotation) return;
  const group = annotationGroup(annotation),
    root = group.find((item) => item.groupStart) || group[0] || annotation,
    key = root.groupId || root.id,
    aligned = translationTextWithSourceParagraphs(
      root.rawSourceText || root.sourceText || root.rawText || root.text,
      root.note,
      group,
    );
  noteEditorState = {
    inline: true,
    mode: 'translation',
    target: annotationTargetSnapshot(targetFromAnnotation(root)),
    groupId: key,
  };
  els.noteEditor.hidden = true;
  renderTranslationList();
  focusInlineCardEditor(els.translationList, key, aligned);
}
function cancelInlineCardEditor(mode) {
  noteEditorState = null;
  if (mode === 'translation') renderTranslationList();
  else renderNoteList();
}
function saveInlineCardEditor(groupId, mode, input) {
  const note = String(input?.value || '').trim();
  if (!note) {
    showError(
      mode === 'translation'
        ? trUI('Enter a translation before saving.', '译文不能为空。')
        : trUI('Write a note first.', '请先写下批注内容。'),
      'error',
    );
    input?.focus();
    return;
  }
  const now = new Date().toISOString();
  noteEditorState = null;
  if (mode === 'translation') {
    const root = translationGroups().find((item) => (item.groupId || item.id) === groupId),
      before = translationHighlights(root),
      kept = reconciledTranslationHighlights(root, note);
    commitAnnotations(
      annotations.map((item) =>
        (item.groupId || item.id) === groupId
          ? {
              ...item,
              note,
              userEdited: true,
              updatedAt: now,
              ...(item === root ? { translationHighlights: kept } : {}),
            }
          : item,
      ),
    );
    switchPanel('translations');
    showError(
      before.length === kept.length
        ? trUI('Translation updated.', '译文修改已保存。')
        : trUI('Translation updated. Removed', '译文修改已保存；') +
            (before.length - kept.length) +
            trUI('  highlights where the wording changed.', ' 处原文字句已变化的高亮已移除。'),
      'success',
    );
    return;
  }
  commitAnnotations(
    annotations.map((item) =>
      (item.groupId || item.id) === groupId
        ? {
            ...item,
            note,
            kind: 'user_note',
            origin: item.origin === 'saved_answer' ? 'user_edited_answer' : 'user',
            userEdited: true,
            updatedAt: now,
          }
        : item,
    ),
  );
  switchPanel('notes');
  showError(trUI('Note updated.', '批注修改已保存。'), 'success');
}
function appendInlineCardEditor(card, annotation, mode) {
  const key = annotation.groupId || annotation.id;
  if (!noteEditorState?.inline || noteEditorState.groupId !== key || noteEditorState.mode !== mode)
    return false;
  card.classList.add('inline-editing', 'expanded');
  const target = targetFromAnnotation(annotation),
    wrap = document.createElement('div'),
    source = document.createElement('div'),
    input = document.createElement('textarea'),
    actions = document.createElement('div'),
    cancel = document.createElement('button'),
    save = document.createElement('button');
  wrap.className = 'inline-card-editor';
  source.className = 'inline-card-editor-source';
  source.textContent =
    trUI('Original:', '原文：') +
    String(annotation.rawSourceText || annotation.sourceText || target.rawText || target.text || '').trim();
  input.value = String(annotation.note || '');
  input.setAttribute(
    'aria-label',
    mode === 'translation'
      ? trUI('Edit full translation', '编辑完整译文')
      : trUI('Edit full note', '编辑完整批注'),
  );
  actions.className = 'inline-card-editor-actions';
  cancel.type = 'button';
  cancel.textContent = trUI('Cancel', '取消');
  save.type = 'button';
  save.className = 'primary';
  save.textContent =
    mode === 'translation' ? trUI('Save translation', '保存译文') : trUI('Save note', '保存批注');
  for (const node of [wrap, source, input, actions, cancel, save])
    node.addEventListener('click', (e) => e.stopPropagation());
  cancel.addEventListener('click', () => cancelInlineCardEditor(mode));
  save.addEventListener('click', () => saveInlineCardEditor(key, mode, input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelInlineCardEditor(mode);
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      saveInlineCardEditor(key, mode, input);
    }
  });
  const bookmark = document.createElement('button');
  bookmark.type = 'button';
  bookmark.textContent = trUI('Bookmark', '插入书签');
  bookmark.addEventListener('click', () => readerNavigation?.addBookmark(target, input.value));
  actions.append(cancel, bookmark, save);
  if (mode === 'translation') wrap.appendChild(source);
  wrap.append(input, actions);
  card.appendChild(wrap);
  return true;
}
function saveNoteEditor() {
  if (!noteEditorState) return;
  const note = String(els.noteEditorInput.value || '').trim();
  if (!note) {
    showError(
      noteEditorState.mode === 'translation'
        ? trUI('Enter a translation before saving.', '译文不能为空。')
        : trUI('Write a note first.', '请先写下批注内容。'),
      'error',
    );
    els.noteEditorInput.focus();
    return;
  }
  const now = new Date().toISOString(),
    groupId = noteEditorState.groupId;
  if (noteEditorState.mode === 'translation') {
    const root = translationGroups().find((item) => (item.groupId || item.id) === groupId),
      before = translationHighlights(root),
      kept = reconciledTranslationHighlights(root, note);
    commitAnnotations(
      annotations.map((item) =>
        (item.groupId || item.id) === groupId
          ? {
              ...item,
              note,
              userEdited: true,
              updatedAt: now,
              ...(item === root ? { translationHighlights: kept } : {}),
            }
          : item,
      ),
    );
    closeNoteEditor();
    switchPanel('translations');
    renderTranslationList();
    showError(
      before.length === kept.length
        ? trUI('Translation updated.', '译文修改已保存。')
        : trUI('Translation updated. Removed', '译文修改已保存；') +
            (before.length - kept.length) +
            trUI('  highlights where the wording changed.', ' 处原文字句已变化的高亮已移除。'),
      'success',
    );
    return;
  }
  let savedKey = groupId;
  if (groupId) {
    commitAnnotations(
      annotations.map((item) =>
        (item.groupId || item.id) === groupId
          ? {
              ...item,
              note,
              kind: 'user_note',
              origin: item.origin === 'saved_answer' ? 'user_edited_answer' : 'user',
              userEdited: true,
              updatedAt: now,
            }
          : item,
      ),
    );
  } else
    savedKey = addAnnotation(noteEditorState.target, note, 'user_note', {
      preserveSelection: true,
      preserveAuthorText: true,
      origin: 'user',
    });
  closeNoteEditor();
  switchPanel('notes');
  renderNoteList();
  requestAnimationFrame(() => {
    const card = savedKey && els.noteList.querySelector('[data-group="' + CSS.escape(savedKey) + '"]');
    if (!card) return;
    card.classList.add('flash');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => card.classList.remove('flash'), 1400);
  });
  showError(
    groupId ? trUI('Note updated.', '批注修改已保存。') : trUI('Note saved.', '批注已保存。'),
    'success',
  );
}
function answerNoteKey(target, question, answer) {
  return [
    target.page,
    target.endPage || target.page,
    compactText(target.rawText || target.text).slice(0, 600),
    compactText(question).slice(0, 300),
    compactText(answer).slice(0, 1200),
  ].join('|');
}
function savedAnswerAnnotation(sourceKey) {
  return annotations.find((item) => item.sourceKey === sourceKey && item.kind !== 'translation') || null;
}
function appendAnswerNoteAction(bubble, target, question, answer) {
  if (!bubble || !target || !answer) return;
  const snapshot = annotationTargetSnapshot(target),
    sourceKey = answerNoteKey(snapshot, question, answer),
    actions = document.createElement('div'),
    button = document.createElement('button');
  actions.className = 'answer-note-actions';
  button.type = 'button';
  const sync = () => {
    const existing = savedAnswerAnnotation(sourceKey);
    button.textContent = existing
      ? trUI('Saved · Edit', '已保存 · 编辑')
      : trUI('Save as note', '保存到批注');
    button.classList.toggle('saved', !!existing);
    button.dataset.saved = existing ? '1' : '0';
  };
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    const existing = savedAnswerAnnotation(sourceKey);
    if (existing) {
      openNoteEditor(targetFromAnnotation(existing), existing);
      return;
    }
    addAnnotation(snapshot, answer, 'commentary', {
      preserveSelection: true,
      preserveAuthorText: true,
      origin: 'saved_answer',
      question,
      sourceKey,
    });
    sync();
    showError(trUI('Saved to Notes. You can edit it there.', '回答已保存到批注，可继续编辑。'), 'success');
  });
  actions.appendChild(button);
  bubble.appendChild(actions);
  sync();
}
function translationMarker(a, s) {
  const rects = mergeHighlightRects(a.rects);
  if (!rects.length) return null;
  const left = Math.max(0.004, Math.min(...rects.map((r) => r.x)) - 0.012),
    top = Math.min(...rects.map((r) => r.y)),
    bottom = Math.max(...rects.map((r) => r.y + r.h)),
    marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'translation-marker';
  marker.dataset.group = a.groupId || a.id;
  marker.title = trUI('View full translation', '查看完整中文译文');
  marker.setAttribute('aria-label', trUI('View full translation', '查看完整中文译文'));
  marker.style.left = left * 100 + '%';
  marker.style.top = top * 100 + '%';
  marker.style.height = Math.max(0.018, bottom - top) * 100 + '%';
  marker.addEventListener('click', (e) => {
    e.stopPropagation();
    focusTranslationInSidebar(a, { expand: true });
  });
  s.ann.appendChild(marker);
  return marker;
}
function paintNotes(no) {
  const s = pageStates.get(no);
  if (!s || !s.rendered) return;
  s.wrap.style.marginBottom = '18px';
  s.ann.replaceChildren();
  const pageNotes = annotations.filter((x) => x.page === no);
  for (const a of pageNotes) {
    if (a.kind === 'translation') continue;
    for (const r of mergeHighlightRects(a.rects)) {
      const d = document.createElement('div');
      d.className = 'mark ' + (a.note ? 'annotation-mark' : 'plain');
      d.dataset.note = a.id;
      d.style.left = r.x * 100 + '%';
      d.style.width = r.w * 100 + '%';
      if (a.note) {
        const lineHeight = Math.max(0.0035, Math.min(0.007, r.h * 0.22));
        d.style.top = Math.max(0, r.y + r.h - lineHeight) * 100 + '%';
        d.style.height = lineHeight * 100 + '%';
      } else {
        d.style.top = r.y * 100 + '%';
        d.style.height = r.h * 100 + '%';
      }
      if (a.note) {
        d.addEventListener('pointerenter', () => showPopover(a, d, false));
        d.addEventListener('pointerleave', () => {
          if (pinnedNote !== a.id) queueHidePopover();
        });
        d.addEventListener('click', (e) => {
          e.stopPropagation();
          pinnedNote = pinnedNote === a.id ? '' : a.id;
          if (pinnedNote) {
            showPopover(a, d, true);
            focusNoteInSidebar(a);
          } else hidePopover();
        });
      }
      s.ann.appendChild(d);
    }
  }
  const seenTranslations = new Set();
  for (const a of pageNotes.filter(
    (x) => x.kind === 'translation' && x.note && mergeHighlightRects(x.rects).length,
  )) {
    const key = a.groupId || a.id;
    if (seenTranslations.has(key)) continue;
    seenTranslations.add(key);
    translationMarker(a, s);
  }
  for (const a of translationGroups())
    for (const item of translationHighlights(a))
      for (const part of item.sourcePages || []) {
        if (part.page !== no) continue;
        for (const rect of mergeHighlightRects(part.rects)) {
          const mark = document.createElement('div');
          mark.className = 'bilingual-source-mark' + (item.sourceScope === 'range' ? ' scope-range' : '');
          mark.dataset.highlight = item.id;
          mark.title =
            (item.sourceScope === 'range'
              ? trUI('Source passage · ', '对应原文范围 · ')
              : trUI('Translation:', '对应译文：')) + item.quote.slice(0, 80);
          mark.style.left = rect.x * 100 + '%';
          mark.style.top = rect.y * 100 + '%';
          mark.style.width = rect.w * 100 + '%';
          mark.style.height = rect.h * 100 + '%';
          mark.addEventListener('mouseenter', () =>
            document
              .querySelectorAll('.translation-card [data-highlight=\"' + CSS.escape(item.id) + '\"]')
              .forEach((node) => node.classList.add('preview')),
          );
          mark.addEventListener('mouseleave', () =>
            document
              .querySelectorAll('.translation-card [data-highlight=\"' + CSS.escape(item.id) + '\"]')
              .forEach((node) => node.classList.remove('preview')),
          );
          mark.addEventListener('click', (event) => {
            if (selecting) return;
            event.stopPropagation();
            focusTranslationHighlight(a.groupId || a.id, item.id);
          });
          s.ann.appendChild(mark);
        }
      }
  paintSelectionPreview(no, true);
}
function cancelPopoverHide() {
  clearTimeout(hidePopover.t);
  hidePopover.t = 0;
}
function queueHidePopover(delay = 260) {
  cancelPopoverHide();
  hidePopover.t = setTimeout(() => {
    if (!pinnedNote && !els.popover.matches(':hover')) hidePopover();
  }, delay);
}
function showPopover(a, mark, pin) {
  if (!a.note) return;
  cancelPopoverHide();
  const b = mark.getBoundingClientRect();
  els.popover.dataset.note = a.id;
  els.popover.dataset.group = a.groupId || a.id;
  els.poplabel.textContent =
    (a.endPage && a.endPage !== a.page
      ? trUI('p. ', '第 ') + a.page + '-' + a.endPage + trUI('', ' 页')
      : trUI('p. ', '第 ') + a.page + trUI('', ' 页')) +
    ' · ' +
    noteKindLabel(a);
  if (a.origin === 'saved_answer') renderAiAnswer(els.poptext, a.note);
  else
    renderRichText(
      els.poptext,
      a.kind === 'translation'
        ? cleanTranslationDisplayText(a.note)
        : a.boxVisual
          ? a.note
          : cleanAiDisplayText(a.note),
    );
  els.popover.classList.add('show');
  const width = Math.min(360, innerWidth - 28),
    left = Math.max(12, Math.min(innerWidth - width - 12, b.right + 10));
  els.popover.style.left = left + 'px';
  els.popover.style.top = '12px';
  const height = Math.min(els.popover.offsetHeight, innerHeight - 24),
    top = Math.max(12, Math.min(innerHeight - height - 12, b.top));
  els.popover.style.top = top + 'px';
  if (pin) pinnedNote = a.id;
}
function hidePopover() {
  cancelPopoverHide();
  els.popover.classList.remove('show');
  els.popover.removeAttribute('data-note');
  els.popover.removeAttribute('data-group');
}
function isListedAiNote(a) {
  return !!a?.note && ['commentary', 'user_note'].includes(a.kind);
}
function setNoteCardExpanded(card, expanded) {
  card.classList.toggle('expanded', expanded);
  const toggle = card.querySelector('.note-toggle');
  if (toggle) toggle.textContent = expanded ? trUI('Collapse', '收起') : trUI('Show all', '展开全文');
}
function noteCardNeedsToggle(body, note) {
  return compactText(note).length > 88 || body.scrollHeight > body.clientHeight + 2;
}
function syncNoteCardToggle(body, toggle, note) {
  const sync = () => {
    toggle.hidden = !noteCardNeedsToggle(body, note);
  };
  requestAnimationFrame(() => requestAnimationFrame(sync));
  if (document.fonts?.ready) document.fonts.ready.then(sync).catch(() => {});
}
function renderNoteList() {
  els.noteList.replaceChildren();
  const seen = new Set(),
    groups = [];
  for (const a of annotations.filter(isListedAiNote)) {
    const key = a.groupId || a.id;
    if (!seen.has(key)) {
      seen.add(key);
      groups.push(a);
    }
  }
  els.noteCount.textContent = String(groups.length);
  if (!groups.length) {
    const empty = document.createElement('div');
    empty.className = 'notes-empty';
    empty.textContent = trUI(
      'No notes yet.\nSelect a passage to add a note or save an AI answer here. You can edit either later.',
      '还没有批注。\n划中原文后可写批注，也可把完整 AI 回答保存到这里。\n所有批注都能继续编辑和二次创作。',
    );
    els.noteList.appendChild(empty);
  }
  for (const a of groups.slice().reverse()) {
    const key = a.groupId || a.id,
      label =
        a.endPage && a.endPage !== a.page
          ? trUI('p. ', '第 ') + a.page + '-' + a.endPage + trUI('', ' 页')
          : trUI('p. ', '第 ') + a.page + trUI('', ' 页'),
      card = document.createElement('div');
    card.className = 'note-card';
    card.dataset.group = key;
    card.innerHTML = trUI(
      '<small></small><div class="note-card-question" hidden></div><div class="note-card-body"></div><button class="note-toggle" type="button" hidden>Show all</button><button class="note-del" type="button" aria-label="Delete note" title="Delete note">×</button><div class="note-card-actions"><button class="note-edit" type="button">Edit</button></div>',
      '<small></small><div class="note-card-question" hidden></div><div class="note-card-body"></div><button class="note-toggle" type="button" hidden>展开全文</button><button class="note-del" type="button" aria-label="删除批注" title="删除批注">×</button><div class="note-card-actions"><button class="note-edit" type="button">编辑</button></div>',
    );
    card.querySelector('small').textContent = label + ' · ' + noteKindLabel(a);
    const question = card.querySelector('.note-card-question');
    if (a.question) {
      question.hidden = false;
      question.textContent = trUI('Question:', '原问题：') + a.question;
    }
    const body = card.querySelector('.note-card-body'),
      toggle = card.querySelector('.note-toggle');
    if (a.origin === 'saved_answer') renderAiAnswer(body, a.note);
    else
      renderRichText(
        body,
        a.kind === 'translation'
          ? cleanTranslationDisplayText(a.note)
          : a.boxVisual
            ? a.note
            : cleanAiDisplayText(a.note),
      );
    card.addEventListener('click', () => goToNote(a));
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setNoteCardExpanded(card, !card.classList.contains('expanded'));
    });
    card.querySelector('.note-edit').addEventListener('click', (e) => {
      e.stopPropagation();
      openNoteEditor(targetFromAnnotation(a), a);
    });
    card.querySelector('.note-del').addEventListener('click', (e) => {
      e.stopPropagation();
      commitAnnotations(annotations.filter((x) => (x.groupId || x.id) !== key));
      showError(trUI('Note deleted.', '批注已删除。'), 'info');
    });
    const editing = appendInlineCardEditor(card, a, 'note');
    els.noteList.appendChild(card);
    if (!editing) syncNoteCardToggle(body, toggle, a.note);
  }
  els.exp.disabled = !pdf || !annotations.length;
}
function translationGroups() {
  const seen = new Set(),
    groups = [];
  for (const a of annotations.filter((x) => x?.note && x.kind === 'translation')) {
    const key = a.groupId || a.id;
    if (!seen.has(key)) {
      seen.add(key);
      groups.push(a);
    }
  }
  return groups;
}
function translationRoot(a) {
  const group = annotationGroup(a);
  return group.find((item) => item.groupStart) || group[0] || a;
}
function translationHighlights(a) {
  const root = translationRoot(a);
  return (Array.isArray(root?.translationHighlights) ? root.translationHighlights : [])
    .filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.quote === 'string' &&
        item.quote.length >= 2 &&
        item.quote.length <= 800,
    )
    .slice(0, 40)
    .map((item) => {
      const trusted = item.alignmentVersion === 3 && ['sentence', 'manual'].includes(item.sourceScope);
      const pages = trusted
        ? (Array.isArray(item.sourcePages) ? item.sourcePages : [])
            .filter(
              (part) =>
                Number.isInteger(part?.page) && Array.isArray(part.rects) && Array.isArray(part.quads),
            )
            .slice(0, 2)
        : [];
      return {
        ...item,
        sourcePages: pages,
        sourceQuote: trusted ? String(item.sourceQuote || '') : '',
        sourceScope: pages.length ? item.sourceScope : 'none',
      };
    });
}
function translationSourcePages(target) {
  return (target?.pages || [target])
    .filter((part) => Number.isInteger(part?.page) && part.page >= 1)
    .slice(0, 2)
    .map((part) => ({
      page: part.page,
      rects: mergeHighlightRects(part.rects).slice(0, 80),
      quads: (part.quads || [])
        .filter((q) => Array.isArray(q) && q.length === 8 && q.every(Number.isFinite))
        .slice(0, 80)
        .map((q) => q.slice()),
    }))
    .filter((part) => part.rects.length && part.quads.length);
}
function singleSentenceTranslationSource(a) {
  const value = compactText(a.rawSourceText || a.sourceText || a.rawText || a.text);
  return (
    value.length >= 5 &&
    value.length <= 600 &&
    /[.!?。！？]$/.test(value) &&
    (value.match(/[.!?。！？](?=\s|$)/g) || []).length === 1
  );
}
function translationSentenceSpans(value, hardBreaks = []) {
  const text = String(value || ''),
    out = [],
    breaks = new Set(hardBreaks);
  let start = 0,
    mathEnd = '';
  const push = (end) => {
    let from = start;
    while (from < end && /\s/.test(text[from])) from++;
    let last = end;
    while (last > from && /\s/.test(text[last - 1])) last--;
    if (last - from >= 4) out.push({ start: from, end: last, text: text.slice(from, last) });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    if (breaks.has(i) && i > start) push(i);
    if (!mathEnd && text[i] === '\\' && '(['.includes(text[i + 1] || '')) {
      mathEnd = text[i + 1] === '(' ? ')' : ']';
      i++;
      continue;
    }
    if (mathEnd) {
      if (text[i] === '\\' && text[i + 1] === mathEnd) {
        mathEnd = '';
        i++;
      }
      continue;
    }
    const end =
      text[i] === '。' ||
      text[i] === '！' ||
      text[i] === '？' ||
      text[i] === '!' ||
      text[i] === '?' ||
      (text[i] === '.' && (i + 1 === text.length || /\s/.test(text[i + 1])));
    if (end) push(i + 1);
  }
  push(text.length);
  return out;
}
function automaticTranslationSource(a, selection) {
  const root = translationRoot(a),
    source = String(root.rawSourceText || root.sourceText || root.rawText || root.text || ''),
    whole = translationSourcePages(targetFromAnnotation(root));
  const translated = translationSentenceSpans(selection.fullText, selection.hardBreaks);
  if (
    translated.length === 1 &&
    selection.start === translated[0].start &&
    selection.end === translated[0].end &&
    !/^\s*\d+(?:\.\d+)+\s/.test(source) &&
    singleSentenceTranslationSource(root)
  )
    return { sourcePages: whole, sourceQuote: source, sourceScope: 'sentence', alignmentVersion: 3 };
  return { sourcePages: [], sourceQuote: '', sourceScope: 'none', alignmentVersion: 3 };
}
function translationVisibleText(body) {
  const parts = [],
    hardBreaks = [];
  let text = '',
    pendingBreaks = 0;
  const beforePart = () => {
      if (pendingBreaks >= 2 && !hardBreaks.includes(text.length)) hardBreaks.push(text.length);
      pendingBreaks = 0;
    },
    visit = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.data) {
          beforePart();
          parts.push({
            node,
            kind: 'text',
            start: text.length,
            end: text.length + node.data.length,
            value: node.data,
          });
          text += node.data;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === 'BR') {
        pendingBreaks++;
        return;
      }
      if (node.classList.contains('math-render-note')) return;
      if (node.classList.contains('math-inline') || node.classList.contains('math-display')) {
        beforePart();
        const raw = node.dataset.translationMath || '',
          value = node.classList.contains('math-display') ? '\\[' + raw + '\\]' : '\\(' + raw + '\\)';
        parts.push({ node, kind: 'math', start: text.length, end: text.length + value.length, value });
        text += value;
        return;
      }
      for (const child of node.childNodes) visit(child);
    };
  for (const child of body.childNodes) visit(child);
  return { parts, text, hardBreaks };
}
function selectedTranslationText(body) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
  const range = selection.getRangeAt(0);
  if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) return null;
  const view = translationVisibleText(body),
    hits = [];
  for (const part of view.parts) {
    if (!range.intersectsNode(part.node)) continue;
    let from = 0,
      to = part.value.length;
    if (part.kind === 'text') {
      if (range.startContainer === part.node) from = range.startOffset;
      if (range.endContainer === part.node) to = range.endOffset;
    }
    if (to > from) hits.push({ start: part.start + from, end: part.start + to });
  }
  if (!hits.length) return null;
  let start = hits[0].start,
    end = hits.at(-1).end;
  if (end <= start) return null;
  const raw = view.text.slice(start, end),
    leading = raw.length - raw.trimStart().length,
    trailing = raw.length - raw.trimEnd().length;
  start += leading;
  end -= trailing;
  const quote = view.text.slice(start, end);
  if (quote.length < 2 || quote.length > 800) return null;
  return { quote, start, end, fullText: view.text, hardBreaks: view.hardBreaks };
}
function completeTranslationSentences(selection) {
  const sentences = translationSentenceSpans(selection.fullText, selection.hardBreaks).filter(
    (sentence) => selection.start < sentence.end && selection.end > sentence.start,
  );
  if (!sentences.length) return null;
  const start = sentences[0].start,
    end = sentences.at(-1).end,
    quote = selection.fullText.slice(start, end);
  if (quote.length < 2 || quote.length > 800) return null;
  return { ...selection, start, end, quote, sentenceCount: sentences.length };
}
function clearPendingTranslationHighlight(clearSelection = false) {
  pendingTranslationHighlight = null;
  els.translationHighlightTools.classList.remove('show');
  if (clearSelection) window.getSelection()?.removeAllRanges();
}
function offerTranslationHighlight(a, body) {
  const selectedText = selectedTranslationText(body);
  if (!selectedText) {
    clearPendingTranslationHighlight();
    return;
  }
  const complete = completeTranslationSentences(selectedText);
  pendingTranslationHighlight = {
    documentKey: docKey,
    groupId: a.groupId || a.id,
    sentenceSelection: complete,
    partialSelection: selectedText,
  };
  const native = window.getSelection()?.getRangeAt(0),
    box = native?.getBoundingClientRect();
  if (!box) return;
  const tools = els.translationHighlightTools,
    button = tools.querySelector('[data-act="sentence"]');
  button.hidden = !complete;
  if (complete)
    button.textContent =
      complete.sentenceCount === 1
        ? trUI('Highlight sentence', '高亮整句')
        : trUI('Highlight ', '高亮 ') + complete.sentenceCount + trUI('  sentences', ' 句');
  tools.classList.add('show');
  const width = tools.offsetWidth || 170;
  tools.style.left =
    Math.max(8, Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2)) + 'px';
  tools.style.top = Math.max(8, box.top - 48) + 'px';
  suppressTranslationCardClickUntil = performance.now() + 500;
}
function clearTranslationSentencePreview() {
  hoverTranslationSentence = null;
  if (globalThis.CSS?.highlights) CSS.highlights.delete('translation-sentence-preview');
  document
    .querySelectorAll(
      '.bilingual-source-mark.preview,.translation-highlight.preview,.translation-highlight-math.preview',
    )
    .forEach((node) => node.classList.remove('preview'));
}
function visibleTextRange(view, start, end) {
  const first = view.parts.find((part) => part.end > start),
    last = view.parts.findLast((part) => part.start < end);
  if (!first || !last) return null;
  const range = document.createRange();
  if (first.kind === 'text') range.setStart(first.node, Math.max(0, start - first.start));
  else range.setStartBefore(first.node);
  if (last.kind === 'text') range.setEnd(last.node, Math.min(last.value.length, end - last.start));
  else range.setEndAfter(last.node);
  return range;
}
function hoverTranslationAt(a, body, event) {
  if (window.getSelection()?.toString().trim()) {
    clearTranslationSentencePreview();
    return;
  }
  const caret =
      document.caretRangeFromPoint?.(event.clientX, event.clientY) ||
      (() => {
        const position = document.caretPositionFromPoint?.(event.clientX, event.clientY);
        return position && { startContainer: position.offsetNode, startOffset: position.offset };
      })(),
    node = caret?.startContainer;
  if (!node) {
    clearTranslationSentencePreview();
    return;
  }
  const view = translationVisibleText(body),
    part = view.parts.find(
      (item) => item.node === node || (item.kind === 'math' && item.node.contains(node)),
    );
  if (!part) {
    clearTranslationSentencePreview();
    return;
  }
  const offset = part.start + (part.kind === 'text' ? caret.startOffset : Math.floor(part.value.length / 2));
  const sentence = translationSentenceSpans(view.text, view.hardBreaks).find(
    (item) => offset >= item.start && offset < item.end,
  );
  if (!sentence) {
    clearTranslationSentencePreview();
    return;
  }
  const key = (a.groupId || a.id) + ':' + sentence.start + ':' + sentence.end;
  if (hoverTranslationSentence === key) return;
  clearTranslationSentencePreview();
  hoverTranslationSentence = key;
  const range = visibleTextRange(view, sentence.start, sentence.end);
  if (range && globalThis.CSS?.highlights && globalThis.Highlight)
    CSS.highlights.set('translation-sentence-preview', new Highlight(range));
  const linked = translationHighlights(a).find(
    (item) => item.quote === sentence.text && item.sourcePages.length,
  );
  if (linked)
    document
      .querySelectorAll('.bilingual-source-mark[data-highlight="' + CSS.escape(linked.id) + '"]')
      .forEach((mark) => mark.classList.add('preview'));
}
function commitTranslationHighlights(a, items) {
  const root = translationRoot(a),
    key = docKey;
  if (!root || !key || currentRecordRemoved) return false;
  const next = annotations.map((item) => (item === root ? { ...item, translationHighlights: items } : item));
  annotationUndo.push(annotationSnapshot());
  if (annotationUndo.length > 60) annotationUndo.shift();
  annotations = next;
  annotationRedo = [];
  refreshAnnotations();
  return true;
}
function translationHighlightSpan(item, text) {
  const start = Number.isInteger(item.start) ? item.start : -1,
    end = Number.isInteger(item.end) ? item.end : -1;
  if (start >= 0 && end > start && text.slice(start, end) === item.quote) return { start, end };
  const found = text.indexOf(item.quote);
  return found >= 0 && text.indexOf(item.quote, found + 1) < 0
    ? { start: found, end: found + item.quote.length }
    : null;
}
function paintTranslationHighlights(body, a) {
  const items = translationHighlights(a),
    occupied = [];
  for (const item of items) {
    const view = translationVisibleText(body),
      span = translationHighlightSpan(item, view.text);
    if (!span) continue;
    const { start, end } = span;
    if (occupied.some((pair) => start < pair[1] && end > pair[0])) continue;
    occupied.push([start, end]);
    for (let i = view.parts.length - 1; i >= 0; i--) {
      const part = view.parts[i],
        from = Math.max(0, start - part.start),
        to = Math.min(part.value.length, end - part.start);
      if (to <= from) continue;
      if (part.kind === 'math') {
        if (start <= part.start && end >= part.end) {
          part.node.classList.add('translation-highlight-math');
          part.node.dataset.highlight = item.id;
          part.node.title = item.sourcePages?.length
            ? trUI('View source sentence', '查看对应原文句')
            : trUI('Source not linked', '原文尚未配对');
        }
        continue;
      }
      const node = part.node,
        text = node.data,
        frag = document.createDocumentFragment();
      if (from) frag.append(document.createTextNode(text.slice(0, from)));
      const mark = document.createElement('mark');
      mark.className = 'translation-highlight';
      mark.dataset.highlight = item.id;
      mark.textContent = text.slice(from, to);
      mark.title = item.sourcePages?.length
        ? trUI('View source sentence', '查看对应原文句')
        : trUI('Source not linked', '原文尚未配对');
      frag.appendChild(mark);
      if (to < text.length) frag.append(document.createTextNode(text.slice(to)));
      node.replaceWith(frag);
    }
  }
  body.addEventListener('click', (event) => {
    const mark = event.target.closest('mark.translation-highlight,.translation-highlight-math');
    if (!mark || window.getSelection()?.toString().trim()) return;
    event.stopPropagation();
    const item = translationHighlights(a).find((value) => value.id === mark.dataset.highlight);
    if (item?.sourcePages?.length) goToTranslationSource(item);
    else
      showError(
        trUI('Already highlighted. Link the source under Manage.', '这处译文已高亮；可在“管理”中配对原文。'),
        'info',
      );
  });
}
async function goToTranslationSource(item) {
  const parts = item.sourcePages || [],
    first = parts[0];
  if (!first) return;
  selected = {
    page: first.page,
    endPage: parts.at(-1).page,
    text: item.sourceQuote || '',
    rawText: item.sourceQuote || '',
    pages: parts.map((part) => ({ ...part, text: item.sourceQuote || '', rawText: item.sourceQuote || '' })),
    previewHidden: false,
  };
  updateScope();
  pageNo = first.page;
  updatePageLabel();
  await renderPage(first.page);
  for (const part of parts) paintSelectionPreview(part.page, true);
  scrollReaderPage(first.page, { behavior: 'smooth', ratio: first.rects?.[0]?.y });
  scheduleReadingRecord();
}
function focusTranslationHighlight(groupId, highlightId) {
  const a = translationGroups().find((item) => (item.groupId || item.id) === groupId);
  if (!a) return;
  switchPanel('translations');
  renderTranslationList();
  requestAnimationFrame(() => {
    const card = els.translationList.querySelector('[data-group="' + CSS.escape(groupId) + '"]');
    if (!card) return;
    setNoteCardExpanded(card, true);
    const mark = card.querySelector('[data-highlight="' + CSS.escape(highlightId) + '"]');
    (mark || card).scrollIntoView({ behavior: 'smooth', block: 'center' });
    (mark || card).classList.add('flash');
    setTimeout(() => (mark || card).classList.remove('flash'), 1400);
  });
}
function addTranslationHighlight(a, selection, kind = 'sentence') {
  const root = translationRoot(a),
    items = translationHighlights(root),
    total = translationGroups().reduce((sum, record) => sum + translationHighlights(record).length, 0);
  if (!root || items.length >= 40 || total >= 300) {
    showError(
      trUI(
        'Highlight limit reached. Remove a highlight first.',
        '这篇文献的高亮已满，请先删除不需要的高亮。',
      ),
      'error',
    );
    return;
  }
  if (
    items.some((item) => {
      const span = translationHighlightSpan(item, selection.fullText);
      return span && selection.start < span.end && selection.end > span.start;
    })
  ) {
    showError(
      trUI(
        'Already highlighted. Remove the highlight before selecting again.',
        '这段已有高亮；请先撤销或取消原高亮再重新选择。',
      ),
      'info',
    );
    return;
  }
  const anchor = automaticTranslationSource(root, selection),
    item = { id: newId(), quote: selection.quote, start: selection.start, end: selection.end, ...anchor };
  suppressTranslationCardClickUntil = performance.now() + 500;
  if (!commitTranslationHighlights(root, [...items, item])) return;
  window.getSelection()?.removeAllRanges();
  const label = kind === 'selection' ? trUI('Selected passage', '选中部分') : trUI('Sentence', '整句');
  showError(
    anchor.sourcePages.length
      ? label + trUI('Highlighted and linked to the source.', '已高亮并定位原文。')
      : label + trUI('Highlighted. Link the source under Manage.', '已高亮；可在“管理”中配对原文。'),
    anchor.sourcePages.length ? 'success' : 'info',
  );
}
function removeTranslationHighlight(a, id) {
  const root = translationRoot(a),
    items = translationHighlights(root).filter((item) => item.id !== id);
  if (commitTranslationHighlights(root, items))
    showError(trUI('Linked highlight deleted.', '这处双语高亮已删除。'), 'success');
}
function undoLatestTranslationHighlight(a) {
  const last = translationHighlights(a).at(-1);
  if (last) removeTranslationHighlight(a, last.id);
}
function beginTranslationPair(a, id) {
  const root = translationRoot(a),
    item = translationHighlights(root).find((value) => value.id === id);
  if (!item) return;
  translationPairPending = { documentKey: docKey, groupId: root.groupId || root.id, highlightId: id };
  clearPendingTranslationHighlight(true);
  showError(
    trUI(
      'Select the full sentence on the left, then click Link translation. Press Esc to cancel.',
      '请在左侧划选这句对应的完整原文，然后点“确认配对译文”。按 Esc 可取消。',
    ),
    'info',
  );
  void goToTranslation(a).then(() => {
    clearSelection();
  });
}
function selectedSourceWithinTranslation(root, target) {
  const group = new Map(annotationGroup(root).map((part) => [part.page, part]));
  return (
    !!target?.pages?.length &&
    target.pages.every((part) => {
      const source = group.get(part.page);
      if (!source || !part.rects?.length) return false;
      return part.rects.every((rect) =>
        source.rects.some((allowed) => {
          const width = Math.max(
            0,
            Math.min(rect.x + rect.w, allowed.x + allowed.w) - Math.max(rect.x, allowed.x),
          );
          const height = Math.max(
            0,
            Math.min(rect.y + rect.h, allowed.y + allowed.h) - Math.max(rect.y, allowed.y),
          );
          return width * height >= rect.w * rect.h * 0.55;
        }),
      );
    })
  );
}
function confirmTranslationPair() {
  const pending = translationPairPending,
    a = translationGroups().find((value) => (value.groupId || value.id) === pending?.groupId),
    root = a && translationRoot(a);
  if (
    !pending ||
    pending.documentKey !== docKey ||
    !root ||
    !selected ||
    !selectedSourceWithinTranslation(root, selected)
  ) {
    showError(
      trUI(
        'Select a full sentence within the source passage.',
        '请在这条译文所对应的原文范围内划选完整句子。',
      ),
      'error',
    );
    return;
  }
  const quote = String(selected.rawText || selected.text || '').trim(),
    pages = translationSourcePages(selected);
  if (quote.length < 2 || quote.length > 800 || !pages.length) {
    showError(
      trUI('Select up to 800 characters at a time.', '请缩小原文选区，每次配对不超过 800 字。'),
      'error',
    );
    return;
  }
  const items = translationHighlights(root),
    index = items.findIndex((item) => item.id === pending.highlightId);
  if (index < 0) return;
  items[index] = {
    ...items[index],
    sourcePages: pages,
    sourceQuote: quote,
    sourceScope: 'manual',
    alignmentVersion: 3,
  };
  if (!commitTranslationHighlights(root, items)) return;
  translationPairPending = null;
  els.tools.classList.remove('show');
  clearSelection();
  showError(
    trUI(
      'Source linked. Click either highlight to locate its match.',
      '原文已配对；点击任一侧高亮可定位另一侧。',
    ),
    'success',
  );
}
function reconciledTranslationHighlights(a, nextNote) {
  const root = translationRoot(a),
    scratch = document.createElement('div'),
    shown = cleanTranslationDisplayText(
      translationTextWithSourceParagraphs(
        root.rawSourceText || root.sourceText || root.rawText || root.text,
        nextNote,
        annotationGroup(root),
      ),
    );
  renderRichText(scratch, shown);
  const flat = translationVisibleText(scratch).text;
  return translationHighlights(root).flatMap((item) => {
    const span = translationHighlightSpan(item, flat);
    return span ? [{ ...item, ...span }] : [];
  });
}
function translationRecordTop(record) {
  const group = annotationGroup(record),
    rects = group.flatMap((item) => item.rects || []);
  return rects.length ? Math.min(...rects.map((rect) => Number(rect.y) || 0)) : 0;
}
function translationWordRecord(record, { onlyChinese = false } = {}) {
  const target = targetFromAnnotation(record),
    page = Number(target.page) || 0,
    endPage = Number(target.endPage) || page,
    title =
      endPage !== page
        ? trUI('p. ', '第 ') + page + '-' + endPage + trUI('  · Translation', ' 页 · 翻译')
        : trUI('p. ', '第 ') + page + trUI('  · Translation', ' 页 · 翻译'),
    blocks = [],
    translation = translationTextWithSourceParagraphs(
      record.rawSourceText || record.sourceText || target.rawText || target.text,
      record.note,
      annotationGroup(record),
    );
  if (!onlyChinese && String(target.text || target.rawText || '').trim())
    blocks.push({ type: 'source', text: String(target.text || target.rawText).trim() });
  const shown = cleanTranslationDisplayText(translation);
  if (mathSegments(shown, false).some((part) => part.type !== 'text')) {
    blocks.push({ type: 'prose', text: trUI('Translation', '中文译文') });
    appendRichProseSource(blocks, shown);
  } else blocks.push({ type: 'translation', text: shown });
  for (const item of translationHighlights(record)) {
    const pages = [...new Set((item.sourcePages || []).map((part) => part.page))],
      position = pages.length
        ? trUI('  · Source p. ', ' · 对应原文第 ') + pages.join('、') + trUI('', ' 页')
        : trUI('  · No source linked', ' · 原文未配对');
    if (mathSegments(item.quote, false).some((token) => token.type !== 'text')) {
      blocks.push({ type: 'prose', text: trUI('Translation highlight', '译文高亮') + position });
      appendRichProseSource(blocks, item.quote);
    } else
      blocks.push({
        type: 'prose',
        text: trUI('Translation highlight:', '译文高亮：') + item.quote + position,
      });
  }
  return { page, top: translationRecordTop(record), title, blocks };
}
function selectedTranslationGroups() {
  const selectedIds = new Set(translationBatchSelection);
  return translationGroups().filter((record) => selectedIds.has(record.groupId || record.id));
}
function selectedTranslationWordRecords(options = {}) {
  return selectedTranslationGroups()
    .map((record) => translationWordRecord(record, options))
    .sort((a, b) => a.page - b.page || a.top - b.top);
}
function updateTranslationBatchBar() {
  const available = translationGroups(),
    keys = new Set(available.map((record) => record.groupId || record.id));
  for (const id of [...translationBatchSelection]) if (!keys.has(id)) translationBatchSelection.delete(id);
  const count = selectedTranslationGroups().length;
  els.translationBatchBar.hidden = !translationBatchMode;
  els.translationBatchToggle.setAttribute('aria-pressed', String(translationBatchMode));
  els.translationBatchToggle.textContent = translationBatchMode
    ? trUI('Done', '退出导出')
    : trUI('Export to Word', '导出 Word');
  els.translationBatchCount.textContent =
    trUI('Selected ', '已选 ') + count + trUI('  translations', ' 条翻译');
  els.translationBatchWord.disabled = !count || count > 30 || recordWordExporting;
  els.translationBatchAll.textContent =
    available.length &&
    available.every((record) => translationBatchSelection.has(record.groupId || record.id))
      ? trUI('Deselect all', '取消全选')
      : trUI('Select all', '全选');
  if (count > 30) els.translationBatchCount.textContent += trUI('  · Export in batches', ' · 请分批导出');
}
function setTranslationBatchMode(enabled) {
  translationBatchMode = !!enabled && translationGroups().length > 0;
  if (!translationBatchMode) translationBatchSelection.clear();
  renderTranslationList();
}
function targetFromAnnotation(a) {
  const key = a.groupId || a.id,
    parts = annotations.filter((x) => (x.groupId || x.id) === key).sort((x, y) => x.page - y.page),
    first = parts[0] || a,
    last = parts.at(-1) || a,
    root = parts.find((item) => item.groupStart) || first,
    text =
      root.sourceText ||
      parts
        .map((item) => item.text || '')
        .filter(Boolean)
        .join(' '),
    rawText =
      root.rawSourceText ||
      parts
        .map((item) => item.rawText || item.text || '')
        .filter(Boolean)
        .join(' ');
  return {
    boxVisual: !!root.boxVisual,
    manualVisualBox: !!root.manualVisualBox,
    page: first.page,
    endPage: last.page,
    text,
    rawText,
    pages: parts.map((p) => ({
      page: p.page,
      text: p.text || '',
      rawText: p.rawText || p.text || '',
      rects: p.rects.map((r) => ({ ...r })),
      quads: p.quads.map((q) => q.slice()),
      aiRects: p.rects.map((r) => ({ ...r })),
      aiQuads: p.quads.map((q) => q.slice()),
      omittedFootnotes: 0,
    })),
    omittedFootnotes: 0,
    previewHidden: false,
    translationFocusKey: key,
  };
}
async function goToTranslation(a) {
  selected = targetFromAnnotation(a);
  updateScope();
  pageNo = a.endPage || a.page;
  updatePageLabel();
  const s = pageStates.get(pageNo);
  if (!s) return;
  await renderPage(pageNo);
  paintNotes(pageNo);
  for (const part of selected.pages || []) paintSelectionPreview(part.page, true);
  scrollReaderPage(pageNo, { behavior: 'smooth', ratio: a.rects?.[0]?.y });
  scheduleReadingRecord();
  focusTranslationInSidebar(a, { expand: true });
}
function renderTranslationList() {
  clearTranslationSentencePreview();
  const expanded = new Set(
      [...els.translationList.querySelectorAll('.translation-card.expanded')].map(
        (card) => card.dataset.group,
      ),
    ),
    managed = new Set(
      [...els.translationList.querySelectorAll('.translation-card details[open]')].map(
        (node) => node.closest('.translation-card')?.dataset.group,
      ),
    ),
    scrollTop = els.translationsPanel.scrollTop;
  els.translationList.replaceChildren();
  const groups = translationGroups();
  els.translationCount.textContent = String(groups.length);
  els.translationBatchToggle.disabled = asking || recordWordExporting || !groups.length;
  if (!groups.length) {
    translationBatchMode = false;
    translationBatchSelection.clear();
    updateTranslationBatchBar();
    const empty = document.createElement('div');
    empty.className = 'notes-empty';
    empty.textContent = trUI(
      'No saved translations yet.\nClick Save translation on a live translation to keep it here.',
      '还没有保存的翻译。\n实时划译默认不留记录；点击“保存到翻译”后会出现在这里。',
    );
    els.translationList.appendChild(empty);
    return;
  }
  for (const a of groups.slice().reverse()) {
    const key = a.groupId || a.id,
      label =
        a.endPage && a.endPage !== a.page
          ? trUI('p. ', '第 ') + a.page + '-' + a.endPage + trUI('', ' 页')
          : trUI('p. ', '第 ') + a.page + trUI('', ' 页'),
      card = document.createElement('div');
    card.className = 'note-card translation-card';
    card.dataset.group = key;
    card.innerHTML = trUI(
      '<small></small><div class="translation-card-source"></div><div class="note-card-body" title="Select a sentence or part of it to highlight"></div><button class="note-toggle" type="button">Show all</button><button class="translation-delete note-del" type="button" aria-label="Delete translation" title="Delete translation">×</button><div class="note-card-actions"><button class="translation-highlight-entry" type="button">Select and highlight</button><button class="translation-edit" type="button">Edit translation</button></div><div class="translation-highlight-inline-help" hidden>Select text above, then choose Highlight sentence or Highlight selection.</div>',
      '<small></small><div class="translation-card-source"></div><div class="note-card-body" title="划选后可高亮整句或选中部分"></div><button class="note-toggle" type="button">展开全文</button><button class="translation-delete note-del" type="button" aria-label="删除翻译" title="删除翻译">×</button><div class="note-card-actions"><button class="translation-highlight-entry" type="button">划选高亮译文</button><button class="translation-edit" type="button">编辑译文</button></div><div class="translation-highlight-inline-help" hidden>在上方划选译文，再选择“高亮整句”或“高亮选中部分”。</div>',
    );
    card.querySelector('small').textContent =
      label + trUI(' · Translation', ' · 中文译文') + (a.userEdited ? trUI(' · Edited', ' · 已修改') : '');
    const source = card.querySelector('.translation-card-source'),
      body = card.querySelector('.note-card-body'),
      toggle = card.querySelector('.note-toggle'),
      translation = translationTextWithSourceParagraphs(
        a.rawSourceText || a.sourceText || a.rawText || a.text,
        a.note,
        annotationGroup(a),
      );
    source.textContent =
      trUI('Original:', '原文：') + compactText(a.sourceText || a.text || '').slice(0, 160);
    renderRichText(body, cleanTranslationDisplayText(translation));
    paintTranslationHighlights(body, a);
    body.addEventListener('mouseup', () => {
      if (!translationBatchMode) {
        offerTranslationHighlight(a, body);
        if (pendingTranslationHighlight?.groupId === key)
          card.querySelector('.translation-highlight-inline-help').hidden = true;
      }
    });
    body.addEventListener('keyup', (event) => {
      if (!translationBatchMode && event.shiftKey) offerTranslationHighlight(a, body);
    });
    body.addEventListener('mousemove', (event) => {
      if (!translationBatchMode) hoverTranslationAt(a, body, event);
    });
    body.addEventListener('mouseleave', clearTranslationSentencePreview);
    const highlights = translationHighlights(a);
    if (highlights.length && !translationBatchMode) {
      const undo = document.createElement('button');
      undo.type = 'button';
      undo.className = 'translation-undo';
      undo.textContent = trUI('Undo last highlight', '撤销最近高亮');
      undo.addEventListener('click', (event) => {
        event.stopPropagation();
        undoLatestTranslationHighlight(a);
      });
      card.querySelector('.translation-highlight-entry').after(undo);
      const details = document.createElement('details'),
        summary = document.createElement('summary'),
        list = document.createElement('div');
      details.className = 'translation-highlight-manage';
      summary.textContent =
        trUI('Highlights: ', '已高亮 ') + highlights.length + trUI(' · Manage', ' 处 · 管理');
      details.open = managed.has(key);
      details.addEventListener('click', (event) => event.stopPropagation());
      list.className = 'translation-highlight-list';
      for (const item of highlights) {
        const row = document.createElement('div'),
          quote = document.createElement('span'),
          link = document.createElement('button'),
          remove = document.createElement('button');
        row.className = 'translation-highlight-row';
        renderRichText(quote, item.quote);
        quote.title = item.quote;
        link.type = 'button';
        link.textContent = item.sourcePages.length
          ? trUI('Change link', '调整配对')
          : trUI('Link source', '配对原文');
        link.addEventListener('click', (event) => {
          event.stopPropagation();
          beginTranslationPair(a, item.id);
        });
        remove.type = 'button';
        remove.textContent = trUI('Remove highlight', '取消高亮');
        remove.setAttribute('aria-label', trUI('Remove highlight', '取消这处译文高亮'));
        remove.addEventListener('click', (event) => {
          event.stopPropagation();
          removeTranslationHighlight(a, item.id);
        });
        row.append(quote, link, remove);
        list.appendChild(row);
      }
      details.append(summary, list);
      card.appendChild(details);
    }
    if (translationPairPending?.documentKey === docKey && translationPairPending.groupId === key) {
      const guide = document.createElement('div');
      guide.className = 'translation-pair-guide';
      guide.textContent = trUI(
        'Select the matching sentence on the left and click Link translation. Esc cancels.',
        '配对中：在左侧划选对应原文，然后点“确认配对译文”；按 Esc 取消。',
      );
      card.appendChild(guide);
    }
    if (translationBatchMode) {
      card.classList.add('batch-mode');
      const wrap = document.createElement('label'),
        check = document.createElement('input');
      wrap.className = 'formula-select-wrap';
      check.type = 'checkbox';
      check.checked = translationBatchSelection.has(key);
      check.setAttribute('aria-label', trUI('Select', '选择') + label + trUI('Translations', '翻译'));
      check.addEventListener('click', (e) => e.stopPropagation());
      check.addEventListener('change', (e) => {
        if (e.target.checked) translationBatchSelection.add(key);
        else translationBatchSelection.delete(key);
        card.classList.toggle('batch-selected', e.target.checked);
        updateTranslationBatchBar();
      });
      wrap.appendChild(check);
      card.prepend(wrap);
      card.classList.toggle('batch-selected', check.checked);
    }
    card.addEventListener('click', () => {
      if (performance.now() < suppressTranslationCardClickUntil || window.getSelection()?.toString().trim())
        return;
      if (translationBatchMode) {
        if (translationBatchSelection.has(key)) translationBatchSelection.delete(key);
        else translationBatchSelection.add(key);
        renderTranslationList();
        return;
      }
      goToTranslation(a);
    });
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setNoteCardExpanded(card, !card.classList.contains('expanded'));
    });
    card.querySelector('.translation-highlight-entry').addEventListener('click', (e) => {
      e.stopPropagation();
      setNoteCardExpanded(card, true);
      card.querySelector('.translation-highlight-inline-help').hidden = false;
      body.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    });
    card.querySelector('.translation-edit').addEventListener('click', (e) => {
      e.stopPropagation();
      openTranslationEditor(a);
    });
    card.querySelector('.translation-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      if (translationPairPending?.groupId === key) translationPairPending = null;
      clearPendingTranslationHighlight();
      translationBatchSelection.delete(key);
      hiddenInlineTranslations.delete(key);
      clearTimeout(translationFocusTimer);
      if (selected?.translationFocusKey === key) clearSelection();
      commitAnnotations(annotations.filter((x) => (x.groupId || x.id) !== key));
      showError(trUI('Translation deleted.', '翻译记录已删除。'), 'info');
    });
    appendInlineCardEditor(card, a, 'translation');
    if (expanded.has(key)) setNoteCardExpanded(card, true);
    els.translationList.appendChild(card);
  }
  updateTranslationBatchBar();
  setControls(!!pdf);
  els.translationsPanel.scrollTop = scrollTop;
}
function focusNoteInSidebar(a, { expand = false } = {}) {
  const key = a.groupId || a.id;
  switchPanel('notes');
  renderNoteList();
  requestAnimationFrame(() => {
    const card = els.noteList.querySelector('[data-group="' + CSS.escape(key) + '"]');
    if (!card) return;
    if (expand) setNoteCardExpanded(card, true);
    card.classList.add('flash');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => card.classList.remove('flash'), 1400);
  });
}
function focusTranslationInSidebar(a, { expand = false } = {}) {
  const key = a.groupId || a.id;
  switchPanel('translations');
  renderTranslationList();
  requestAnimationFrame(() => {
    const card = els.translationList.querySelector('[data-group="' + CSS.escape(key) + '"]');
    if (!card) return;
    if (expand) setNoteCardExpanded(card, true);
    card.classList.add('flash');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => card.classList.remove('flash'), 1400);
  });
}
function expandCurrentNote() {
  const key = els.popover.dataset.group,
    a = annotations.find((x) => (x.groupId || x.id) === key && isListedAiNote(x));
  if (!a) return;
  hidePopover();
  focusNoteInSidebar(a, { expand: true });
}
async function goToNote(a) {
  pageNo = a.page;
  const s = pageStates.get(a.page);
  scrollReaderPage(a.page, { behavior: 'smooth', ratio: a.rects?.[0]?.y });
  scheduleReadingRecord();
  await renderPage(a.page);
  setTimeout(() => {
    const m = s.ann.querySelector('[data-note="' + CSS.escape(a.id) + '"]');
    if (m) {
      m.classList.add('flash');
      showPopover(a, m, true);
      setTimeout(() => m.classList.remove('flash'), 1200);
    }
  }, 320);
}

function clearChat() {
  els.log.replaceChildren();
  const w = document.createElement('div');
  w.id = 'welcome';
  w.className = 'welcome';
  w.innerHTML = readerWelcomeMarkup();
  els.log.appendChild(w);
  switchPanel('chat');
  updateGuideAccess();
}
const MATH_UNICODE_COMMANDS = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'ϕ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  times: '×',
  cdot: '·',
  mid: '∣',
  vert: '|',
  pm: '±',
  mp: '∓',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  equiv: '≡',
  infty: '∞',
  partial: '∂',
};
const MATH_UNICODE_SUBS = {
  0: '₀',
  1: '₁',
  2: '₂',
  3: '₃',
  4: '₄',
  5: '₅',
  6: '₆',
  7: '₇',
  8: '₈',
  9: '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};
const MATH_UNICODE_SUPERS = {
  0: '⁰',
  1: '¹',
  2: '²',
  3: '³',
  4: '⁴',
  5: '⁵',
  6: '⁶',
  7: '⁷',
  8: '⁸',
  9: '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  i: 'ⁱ',
  n: 'ⁿ',
};
function unicodeScript(value, map) {
  const converted = [...String(value || '')].map((char) => map[char.toLowerCase()] || map[char]);
  return converted.every(Boolean) ? converted.join('') : '';
}
function unicodeMathProse(value) {
  let text = normalizeModelMathEscapes(String(value || ''));
  text = text.replace(
    /\\(?:d?frac|tfrac)\s*\{[^{}\n]*\}\s*\{[^{}\n]*\}/g,
    trUI('[See original equation]', '〔原式请查看正文〕'),
  );
  for (let i = 0; i < 3; i++)
    text = text.replace(
      /\\sqrt\s*\{([^{}\n]{1,100})\}/g,
      (_m, inside) => '√(' + unicodeMathProse(inside) + ')',
    );
  text = text
    .replace(
      /\\([A-Za-z]+)(?![A-Za-z])/g,
      (_m, name) => MATH_UNICODE_COMMANDS[name] || trUI('[See original equation]', '〔原式请查看正文〕'),
    )
    .replace(/\\[()[\]]/g, '');
  text = text.replace(/_\s*(?:\{([^{}\n]{1,20})\}|([0-9A-Za-z+\-=]))/g, (_m, group, single) => {
    const raw = group || single || '',
      script = unicodeScript(raw, MATH_UNICODE_SUBS);
    return script || '(' + raw + ')';
  });
  text = text.replace(/\^\s*(?:\{([^{}\n]{1,30})\}|([0-9A-Za-z+\-=]))/g, (_m, group, single) => {
    const raw = group || single || '',
      script = unicodeScript(raw, MATH_UNICODE_SUPERS);
    return script || '^(' + unicodeMathProse(raw) + ')';
  });
  return text
    .replace(/[{}]/g, '')
    .replace(/(?:〔原式请查看正文〕\s*){2,}/g, trUI('[See original equation]', '〔原式请查看正文〕'))
    .replace(/\\+/g, '')
    .trim();
}
function cleanTranslationDisplayText(value, partial = false) {
  let text = normalizeModelMathEscapes(normalizeEscapedMathSpans(String(value || '')));
  // Buffer an unfinished math span during streaming; keep its source intact.
  if (partial) {
    const open = /\\\(|\\\[|(?<!\\)\$\$|(?<!\\)\$(?=[A-Za-z\\\u0370-\u03ff])/g;
    let match;
    while ((match = open.exec(text))) {
      const close = match[0] === '\\(' ? '\\)' : match[0] === '\\[' ? '\\]' : match[0];
      const end = text.indexOf(close, open.lastIndex);
      if (end < 0) {
        text = text.slice(0, match.index);
        break;
      }
      open.lastIndex = end + close.length;
    }
  }
  return normalizeReplyMath(legibleText(text)).trim();
}

function normalizeAiMathDelimiters(value) {
  return String(value || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+?)\$/g, (whole, math) =>
      /[\\_^=<>|]|^[A-Za-z\u0370-\u03ff]/.test(math.trim()) ? math : whole,
    );
}
function cleanAiDisplayText(value, preserveEmphasis = false) {
  const cleaned = String(value || '')
    .replace(
      /(?:[■□▮▯]{2,}[■□▮▯\s()0-9+\-×=≤≥,.;:]*)/g,
      trUI(
        '[See the original equation or use Extract equation.]',
        '〔复杂公式请返回原文查看，或使用“提取公式”〕',
      ),
    )
    .replace(/[\uE000-\uF8FF\uFFF0-\uFFFF]/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '');
  return unicodeMathProse(
    normalizeAiMathDelimiters(
      preserveEmphasis ? cleaned : cleaned.replace(/\*\*([^*\n]+?)\*\*/g, '$1').replace(/\*\*/g, ''),
    ),
  );
}
// Canonical delimiter compatibility shared by Formula Workspace and Reader.
// A TeX row gap such as \\[6pt] is a row break, never a display delimiter.
function isLatexRowSpacing(value, index) {
  const text = String(value || '');
  let end = index;
  while (text[end] === '\\') end++;
  const count = end - index;
  if (count < 2 || count % 2 || text[end] !== '[') return false;
  return /^\[\s*(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*(?:pt|pc|in|bp|cm|mm|dd|cc|sp|em|ex|mu|\\(?:jot|baselineskip|lineskip|arraystretch))|[+-]?\\(?:jot|baselineskip|lineskip))\s*\]/.test(
    text.slice(end, end + 160),
  );
}
function hasMathSpanDelimiter(value) {
  const text = String(value || ''),
    pattern = /\\+[()[\]]/g;
  let match;
  while ((match = pattern.exec(text))) if (!isLatexRowSpacing(text, match.index)) return true;
  return false;
}
function stripMathSpanDelimiters(value) {
  return String(value || '').replace(/\\+[()[\]]/g, (token, index, text) =>
    isLatexRowSpacing(text, index) ? token : '',
  );
}
function normalizeEscapedMathSpans(value) {
  const text = String(value || '');
  let out = '',
    at = 0,
    index = 0;
  while (index < text.length) {
    if (text[index] !== '\\') {
      index++;
      continue;
    }
    let openEnd = index;
    while (text[openEnd] === '\\') openEnd++;
    const open = text[openEnd];
    if ((open !== '[' && open !== '(') || isLatexRowSpacing(text, index)) {
      index = openEnd + 1;
      continue;
    }
    const close = open === '[' ? ']' : ')',
      openCount = openEnd - index;
    let cursor = openEnd + 1,
      found = null;
    while (cursor < text.length) {
      if (text[cursor] !== '\\') {
        cursor++;
        continue;
      }
      let closeEnd = cursor;
      while (text[closeEnd] === '\\') closeEnd++;
      if (text[closeEnd] === close) {
        found = { start: cursor, end: closeEnd + 1, count: closeEnd - cursor };
        break;
      }
      cursor = closeEnd;
    }
    if (!found) break;
    const body = text.slice(openEnd + 1, found.start),
      escaped = openCount > 1 || found.count > 1;
    // Decode an encoded body only when its commands carry the same escape layer.
    // Doubled outer delimiters alone must not halve genuine TeX row breaks.
    const encodedBody = /(^|[^\\])\\{2,}[A-Za-z]/.test(body);
    out +=
      text.slice(at, index) +
      '\\' +
      open +
      (escaped && encodedBody ? decodeBackslashLayer(body) : body) +
      '\\' +
      close;
    at = found.end;
    index = found.end;
  }
  return out + text.slice(at);
}
function normalizeModelMathEscapes(value) {
  return String(value || '').replace(/(?:\\){2,}([()[\]])/g, (token, delimiter, index, text) =>
    isLatexRowSpacing(text, index) ? token : '\\' + delimiter,
  );
}
function normalizeNestedMathSpans(value) {
  const text = String(value || ''),
    stack = [],
    remove = new Set(),
    pattern = /\\+([()[\]])/g;
  let match;
  while ((match = pattern.exec(text))) {
    if (isLatexRowSpacing(text, match.index)) continue;
    const mark = match[1];
    if (mark === '(' || mark === '[') {
      if (stack.length) remove.add(match.index);
      stack.push(mark);
    } else {
      const wanted = mark === ')' ? '(' : '[';
      if (stack.pop() !== wanted) return text;
      if (stack.length) remove.add(match.index);
    }
  }
  if (stack.length || !remove.size) return text;
  return text.replace(/\\+[()[\]]/g, (token, index) => (remove.has(index) ? '' : token));
}
function decodeBackslashLayer(value) {
  return String(value || '').replace(/\\{2,}/g, (run) =>
    run.length % 2 === 0 ? '\\'.repeat(run.length / 2) : run,
  );
}

function normalizeMathTokenEscapes(value) {
  const commands =
    'begin|end|frac|dfrac|tfrac|sum|prod|int|oint|sqrt|lim|partial|infty|cdot|times|leq|le|geq|ge|neq|approx|equiv|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|varphi|psi|omega|hat|widehat|bar|tilde|widetilde|dot|ddot|vec|overline|underline|mathbf|mathrm|mathit|mathcal|mathbb|mathsf|mathtt|operatorname|text|left|right|tag|label|exp|ln|log|sin|cos|tan|max|min|substack';
  return String(value || '').replace(new RegExp('\\\\{2,}(?=(?:' + commands + ')\\b)', 'gi'), (run) =>
    run.length % 2 === 0 ? '\\'.repeat(run.length / 2) : run,
  );
}
function wrapLooseInlineMath(value) {
  let line = String(value || '');
  const held = [],
    hold = (m) => '\uE000' + (held.push(m.trim()) - 1) + '\uE001';
  line = line.replace(
    /\\(?:widehat|hat|bar|tilde|dot|ddot)\s*(?:\{[^{}\n]+\}|[A-Za-z\u0370-\u03ff])(?:\s*_\s*(?:\{[^{}\n]+\}|[A-Za-z0-9+\-]+))?(?:\s*\^\s*(?:\{[^{}\n]+\}|[A-Za-z0-9+\-]+))?/g,
    hold,
  );
  line = line.replace(
    /(?<![\\\w])([A-Za-z\u0370-\u03ff]+_(?:\{[^{}\s]+\}|[A-Za-z0-9]+)\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})/g,
    hold,
  );
  line = line.replace(
    /(?<![\\\w])([A-Za-z\u0370-\u03ff]+_(?:\{[^{}\s]+\}|[A-Za-z0-9]+)(?:\^\{[^{}\s]+\})?)/g,
    '\\($1\\)',
  );
  return line.replace(/\uE000(\d+)\uE001/g, (_m, i) => '\\(' + held[+i] + '\\)');
}
function normalizeLegacyMath(value) {
  return String(value || '')
    .split('\n')
    .map((line) => {
      if (line.includes('\\(') || line.includes('\\[')) return line;
      const marker = line.search(/[，。]\s*(?:其中|这里|式中)/),
        head = marker > 0 ? line.slice(0, marker) : line;
      if (/(?:\\[A-Za-z]+|[_^]\s*\{)/.test(head)) {
        if (marker > 0) return '\\[' + head.trim() + '\\]' + wrapLooseInlineMath(line.slice(marker));
        if (!/[\u3400-\u9fff]/.test(line)) return '\\[' + line.trim() + '\\]';
      }
      return wrapLooseInlineMath(line);
    })
    .join('\n');
}
function appendPlainText(node, text) {
  String(text || '')
    .split('\n')
    .forEach((part, i) => {
      if (i) node.appendChild(document.createElement('br'));
      if (part) node.appendChild(document.createTextNode(part));
    });
}
function attachFormulaScrollCue(wrap) {
  if (!wrap?.isConnected || wrap.dataset.scrollCue === '1') return;
  wrap.dataset.scrollCue = '1';
  const cue = document.createElement('div'),
    track = document.createElement('div'),
    thumb = document.createElement('div');
  cue.className = 'formula-scroll-cue';
  track.className = 'formula-scroll-track';
  thumb.className = 'formula-scroll-thumb';
  track.appendChild(thumb);
  cue.appendChild(track);
  wrap.after(cue);
  let drag = null;
  const sync = () => {
    if (!wrap.isConnected || !cue.isConnected) return;
    const max = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    cue.hidden = max < 2;
    if (cue.hidden) return;
    const width = track.clientWidth,
      thumbWidth = Math.max(42, Math.min(width, (width * wrap.clientWidth) / Math.max(1, wrap.scrollWidth))),
      travel = Math.max(0, width - thumbWidth);
    thumb.style.width = thumbWidth + 'px';
    thumb.style.transform = 'translateX(' + (max ? (travel * wrap.scrollLeft) / max : 0) + 'px)';
  };
  wrap.addEventListener('scroll', sync, { passive: true });
  cue.addEventListener('pointerdown', (e) => {
    if (cue.hidden) return;
    e.preventDefault();
    const rect = track.getBoundingClientRect(),
      thumbRect = thumb.getBoundingClientRect(),
      max = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    if (e.target !== thumb) {
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      wrap.scrollLeft = ratio * max;
    }
    drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startScroll: wrap.scrollLeft,
      travel: Math.max(1, rect.width - thumbRect.width),
      max,
    };
    cue.setPointerCapture?.(e.pointerId);
    cue.classList.add('dragging');
    sync();
  });
  cue.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    wrap.scrollLeft = Math.max(
      0,
      Math.min(drag.max, drag.startScroll + ((e.clientX - drag.startX) * drag.max) / drag.travel),
    );
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag = null;
    cue.classList.remove('dragging');
    sync();
  };
  cue.addEventListener('pointerup', end);
  cue.addEventListener('pointercancel', end);
  if (window.ResizeObserver) new ResizeObserver(sync).observe(wrap);
  requestAnimationFrame(sync);
}
function clearNativeFormulaScrollCues(node) {
  if (!node) return;
  for (const cue of node.querySelectorAll('.formula-scroll-cue')) cue.remove();
  if (node.nextElementSibling?.classList.contains('formula-scroll-cue')) node.nextElementSibling.remove();
  delete node.dataset.scrollCue;
  for (const item of node.querySelectorAll('[data-scroll-cue]')) delete item.dataset.scrollCue;
}
function scheduleNativeFormulaScrollCue(node) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!node?.isConnected) return;
      const blocks = [...node.querySelectorAll('.math-block')],
        target = blocks.find((item) => item.scrollWidth > item.clientWidth + 2) || node;
      target.style.overflowX = 'auto';
      attachFormulaScrollCue(target);
    }),
  );
}
function equationReference(value) {
  const text = String(value || ''),
    patterns = [
      /\\tag\s*\{\s*([0-9]{1,3}[A-Za-z]?)\s*\}/i,
      /\\label\s*\{\s*(?:eq(?:uation)?[:._-]?)?([0-9]{1,3}[A-Za-z]?)\s*\}/i,
      /(?:模型|公式|方程|model|equation|eq\.?)\s*[（(]?\s*([0-9]{1,3}[A-Za-z]?)\s*[)）]?/i,
      /(?:^|[\s，。；：、])式\s*[（(]\s*([0-9]{1,3}[A-Za-z]?)\s*[)）]/,
    ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return trUI('Model (', '模型（') + match[1] + '）';
  }
  return '';
}
function formulaSourceLocator(value) {
  const text = String(value || ''),
    numbered = equationReference(text);
  if (numbered) return numbered;
  const pageFormula = text.match(
    /(?:论文)?第\s*[〇零一二三四五六七八九十百0-9]{1,6}\s*页(?:[^。！？；\n]{0,52})?(?:模型|公式|方程|等式)/,
  );
  return pageFormula ? compactText(pageFormula[0]).replace(/^论文/, '') : '';
}
function renderMathNode(tex, display, reference = '') {
  const wrap = document.createElement(display ? 'div' : 'span');
  wrap.className = display ? 'math-display' : 'math-inline';
  wrap.dataset.translationMath = String(tex || '');
  const target = document.createElement(display ? 'div' : 'span');
  wrap.appendChild(target);
  try {
    if (!window.katex) throw new Error('KaTeX unavailable');
    window.katex.render(tex, target, {
      displayMode: display,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      maxSize: 30,
      maxExpand: 1000,
      output: 'htmlAndMathml',
    });
  } catch (_e) {
    wrap.classList.add('math-fallback');
    wrap.dataset.formulaReference = reference || formulaSourceLocator(tex);
    wrap.textContent =
      String(tex || '')
        .replace(/\\(?:left|right)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim() || trUI('[See equation in text]', '〔公式见正文〕');
    wrap.title = wrap.dataset.formulaReference
      ? trUI('For the full equation, see', '该处排版未完成，请查看正文中的') + wrap.dataset.formulaReference
      : trUI('Check the original equation in the paper.', '该处排版未完成，请以正文原式为准');
  }
  if (display) requestAnimationFrame(() => attachFormulaScrollCue(wrap));
  return wrap;
}
function mathNeedsContinuation(tex) {
  const value = String(tex || ''),
    left = (value.match(/\\left\b/g) || []).length,
    right = (value.match(/\\right\b/g) || []).length;
  let braces = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '{' && value[i - 1] !== '\\') braces++;
    if (value[i] === '}' && value[i - 1] !== '\\') braces--;
  }
  return left > right || braces > 0 || /[=+\-*/,(]\s*$/.test(value);
}
function mathSegments(value, legacy = true, normalizeNested = false) {
  let text = normalizeModelMathEscapes(
    normalizeEscapedMathSpans(legacy ? normalizeLegacyMath(value) : String(value || '')),
  )
    .replace(/```(?:latex|tex|math)?/gi, '')
    .replace(/```/g, '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '\\[$1\\]');
  text = text.replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (all, prefix, math) =>
    /^\d[\s\S]*[A-Za-z]{2,}/.test(math) ? all : prefix + '\\(' + math.trim() + '\\)',
  );
  for (let i = 0; i < 3; i++) text = text.replace(/\\\[\s*\\\[/g, '\\[').replace(/\\\]\s*\\\]/g, '\\]');
  if (normalizeNested) text = normalizeNestedMathSpans(text);
  const pattern = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g,
    tokens = [];
  let at = 0,
    match;
  while ((match = pattern.exec(text))) {
    if (match.index > at)
      tokens.push({ type: 'text', value: text.slice(at, match.index).replace(/\\[()[\]]/g, '') });
    tokens.push({
      type: match[1] !== undefined ? 'display' : 'inline',
      value: normalizeMathTokenEscapes(
        stripMathSpanDelimiters(match[1] !== undefined ? match[1] : match[2]).trim(),
      ),
    });
    at = pattern.lastIndex;
  }
  if (at < text.length) tokens.push({ type: 'text', value: text.slice(at).replace(/\\[()[\]]/g, '') });
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type !== 'display') {
      out.push(token);
      continue;
    }
    let tex = token.value,
      j = i;
    while (j + 2 < tokens.length && tokens[j + 1].type === 'text' && tokens[j + 2].type === 'display') {
      const glue = tokens[j + 1].value,
        compact = glue.replace(/\s/g, ''),
        join = (!!compact && /^[=+\-*/,:;()]+$/.test(compact)) || (!compact && mathNeedsContinuation(tex));
      if (!join) break;
      tex += ' ' + compact + ' ' + tokens[j + 2].value;
      j += 2;
    }
    out.push({ type: 'display', value: tex.trim() });
    i = j;
  }
  return out;
}
function renderRichText(node, value) {
  node.replaceChildren();
  const tokens = mathSegments(value);
  let fallbackCount = 0;
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.type === 'text') {
      appendPlainText(node, token.value);
      continue;
    }
    if (!token.value) continue;
    const before =
        tokens
          .slice(0, index)
          .reverse()
          .find((item) => item.type === 'text')?.value || '',
      after = tokens.slice(index + 1).find((item) => item.type === 'text')?.value || '',
      reference =
        formulaSourceLocator(token.value) ||
        formulaSourceLocator(before.slice(-180)) ||
        formulaSourceLocator(after.slice(0, 180)),
      math = renderMathNode(token.value, token.type === 'display', reference);
    if (math.classList.contains('math-fallback')) fallbackCount++;
    node.appendChild(math);
  }
  if (fallbackCount) {
    const note = document.createElement('div');
    note.className = 'math-render-note';
    note.textContent = trUI(
      'Some equations appear as plain text. Check the original.',
      '部分公式已按原始字符显示，请以论文正文为准。',
    );
    node.appendChild(note);
  }
}
function normalizedMathKey(value) {
  return String(value || '')
    .replace(/\\(?:left|right)\b/g, '')
    .replace(/\\widehat\b/g, '\\hat')
    .replace(/\\widetilde\b/g, '\\tilde')
    .replace(/\\(?:mathrm|operatorname)\{(exp|ln|log|sin|cos|tan|max|min)\}/gi, '$1')
    .replace(/\\(exp|ln|log|sin|cos|tan|max|min)\b/gi, '$1')
    .replace(/\\operatorname\{([^{}]+)\}/g, '\\mathrm{$1}')
    .replace(/\\(?:,|;|!|quad\b|qquad\b)/g, '')
    .replace(/\s+/g, '')
    .replace(/[.,;\\]+$/g, '');
}
function renderFormulaContent(node, value) {
  node.replaceChildren();
  for (const token of mathSegments(value)) {
    if (token.type === 'text') {
      appendPlainText(node, token.value);
      continue;
    }
    if (!token.value) continue;
    node.appendChild(renderMathNode(token.value, token.type === 'display'));
  }
}
function renderDocumentProseContent(node, value) {
  node.replaceChildren();
  for (const token of mathSegments(value, false)) {
    if (token.type === 'text') {
      appendPlainText(node, token.value);
      continue;
    }
    if (token.value) node.appendChild(renderMathNode(token.value, token.type === 'display'));
  }
}
function compactReadingParagraphs(value) {
  const displays = [],
    paragraphs = [];
  let text = String(value || '')
    .replace(/\r/g, '')
    .replace(/\\\[[\s\S]*?\\\]/g, (m) => '\uE000' + (displays.push(m) - 1) + '\uE001');
  text = text
    .replace(/[ \t]*\n[ \t]*\n+[ \t]*/g, (m) => '\uE010' + (paragraphs.push(m) - 1) + '\uE011')
    .replace(/[ \t]*\n[ \t]*/g, ' ');
  return text
    .replace(/\uE000(\d+)\uE001/g, (_m, i) => displays[+i])
    .replace(/\uE010(\d+)\uE011/g, (_m, i) => paragraphs[+i])
    .trim();
}
function naturalTextParagraphs(value) {
  return String(value || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n+|\n+/)
    .map((part) => part.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
}
function translationParagraphWeights(source, geometry = []) {
  const sourceParts = naturalTextParagraphs(source);
  if (sourceParts.length > 1) return sourceParts.map((part) => part.length);
  const items = (Array.isArray(geometry) ? geometry : [geometry])
    .flatMap((item) =>
      (item?.rects || []).map((rect) => ({
        page: Number(item?.page) || 0,
        x: Number(rect.x) || 0,
        y: Number(rect.y) || 0,
        h: Number(rect.h) || 0,
        w: Number(rect.w) || 0,
      })),
    )
    .filter((rect) => rect.h > 0.002 && rect.w > 0.002)
    .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  if (items.length < 3) return [String(source || '').length || 1];
  const advances = [];
  for (let index = 1; index < items.length; index++)
    if (items[index].page === items[index - 1].page) {
      const advance = items[index].y - items[index - 1].y;
      if (advance > 0.002) advances.push(advance);
    }
  advances.sort((a, b) => a - b);
  const typical = advances.length ? advances[Math.floor(advances.length / 2)] : 0,
    weights = [0];
  let previous = null;
  for (const item of items) {
    if (previous) {
      const bodyHeight = Math.max(previous.h, item.h, 0.002),
        advance = item.y - previous.y,
        pageChanged = item.page !== previous.page,
        wideGap = !pageChanged && typical > 0 && advance > typical * 1.22,
        indented = !pageChanged && item.x - previous.x > bodyHeight * 0.72;
      if (pageChanged || wideGap || indented) weights.push(0);
    }
    weights[weights.length - 1] += Math.max(1, item.w);
    previous = item;
  }
  return weights.length > 1 && weights.length <= 12 ? weights : [String(source || '').length || 1];
}
function translationTextWithSourceParagraphs(source, value, geometry = []) {
  const output = String(value || '')
      .replace(/\r/g, '')
      .trim(),
    sourceWeights = translationParagraphWeights(source, geometry),
    outputParts = naturalTextParagraphs(output);
  if (
    !output ||
    sourceWeights.length <= 1 ||
    sourceWeights.length > 12 ||
    outputParts.length >= sourceWeights.length
  )
    return output;
  const sentences = (output.replace(/\s*\n+\s*/g, ' ').match(/[^。！？!?]+[。！？!?]+|[^。！？!?]+$/g) || [])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  if (sentences.length < sourceWeights.length) return output;
  const sourceTotal = sourceWeights.reduce((sum, weight) => sum + weight, 0),
    sentenceTotal = sentences.reduce((sum, sentence) => sum + sentence.length, 0),
    sentenceEnds = [];
  let running = 0;
  for (const sentence of sentences) {
    running += sentence.length;
    sentenceEnds.push(running);
  }
  const paragraphs = [];
  let from = 0,
    sourceRunning = 0;
  for (let index = 0; index < sourceWeights.length - 1; index++) {
    sourceRunning += sourceWeights[index];
    const target = sourceRunning / Math.max(1, sourceTotal),
      remaining = sourceWeights.length - index - 1,
      min = from + 1,
      max = sentences.length - remaining;
    let best = min,
      bestDistance = Infinity;
    for (let boundary = min; boundary <= max; boundary++) {
      const distance = Math.abs(sentenceEnds[boundary - 1] / Math.max(1, sentenceTotal) - target);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = boundary;
      }
    }
    paragraphs.push(sentences.slice(from, best).join(''));
    from = best;
  }
  paragraphs.push(sentences.slice(from).join(''));
  return paragraphs.filter(Boolean).join('\n\n');
}
function renderReplyBody(node, text) {
  const body = document.createElement('div');
  body.className = 'ai-section-body';
  renderReply(body, text, renderMathNode);
  node.replaceChildren(body);
}
function renderTranslationAnswer(node, text, partial = false) {
  renderReplyBody(node, cleanTranslationDisplayText(text, partial));
}
function renderAiAnswer(node, text) {
  renderReplyBody(node, normalizeModelMathEscapes(normalizeEscapedMathSpans(legibleText(text))));
}
function chatNearBottom() {
  return els.log.scrollHeight - els.log.scrollTop - els.log.clientHeight < 96;
}
function followPacedAnswer(wasFollowing) {
  if (!wasFollowing) return;
  const bottom = Math.max(0, els.log.scrollHeight - els.log.clientHeight);
  els.log.scrollTop = Math.min(bottom, els.log.scrollTop + 72);
}
// Commit at most one rich layout per interval and flush the entire reply on completion.
function createPacedAiStream(node) {
  let received = '',
    timer = 0,
    stopped = false;
  function paint(final = false) {
    clearTimeout(timer);
    timer = 0;
    if (stopped) return;
    const following = chatNearBottom();
    node.classList.remove('wait');
    node.classList.toggle('streaming', !final);
    renderAiAnswer(node, received);
    followPacedAnswer(following);
  }
  return {
    push(value) {
      if (stopped || !value) return;
      received += value;
      if (!timer) timer = setTimeout(() => paint(), 90);
    },
    reset() {
      received = '';
      clearTimeout(timer);
      timer = 0;
      node.classList.remove('streaming');
      renderAiAnswer(node, '');
    },
    finish(value) {
      received = String(value ?? received);
      paint(true);
      return Promise.resolve(received);
    },
    cancel() {
      stopped = true;
      clearTimeout(timer);
      node.classList.remove('streaming');
    },
  };
}
// Examples use the same layout and text renderer, without entering the user's history.
function createBubble(kind, text, extra) {
  const d = document.createElement('div');
  d.className = 'bubble ' + kind + (extra ? ' ' + extra : '');
  if (kind === 'ai' && extra !== 'wait') renderAiAnswer(d, text);
  else d.textContent = kind === 'ai' ? cleanAiDisplayText(text) : text;
  return d;
}
function addBubble(kind, text, extra) {
  $('sample-chat')?.remove();
  $('welcome')?.remove();
  const d = createBubble(kind, text, extra);
  els.log.appendChild(d);
  els.log.scrollTop = els.log.scrollHeight;
  return d;
}
function answerModelLabel(model) {
  return model === 'deep' ? trUI('In-depth reply', '自由问答·深度') : trUI('Quick reply', '自由问答·快速');
}
function appendAnswerModelBadge(bubble, model) {
  if (!bubble) return;
  const badge = document.createElement('div');
  badge.className = 'answer-model-badge';
  badge.dataset.model = model;
  badge.textContent = answerModelLabel(model);
  bubble.prepend(badge);
}
function appendVisualFallbackAction(bubble) {
  if (!bubble) return;
  const actions = document.createElement('div'),
    hint = document.createElement('span'),
    button = document.createElement('button');
  actions.className = 'visual-fallback-actions';
  hint.textContent = trUI('Use only if automatic location fails', '仅在自动定位失败时使用');
  button.type = 'button';
  button.className = 'visual-fallback-button';
  button.textContent = trUI('Select a figure', '手动框选图表');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    setVisualBoxMode(true, false);
    els.log.scrollTop = els.log.scrollHeight;
    showError(
      trUI(
        'Drag over the figure, title, table heading or axis.',
        '请在左侧拖动框住完整图表、图题、表头或坐标轴。',
      ),
      'info',
    );
  });
  actions.append(hint, button);
  bubble.appendChild(actions);
}
function showVisualFallback(message) {
  switchPanel('chat');
  const bubble = addBubble('ai', message);
  appendVisualFallbackAction(bubble);
  els.q.focus();
  return bubble;
}
const translationRevealTimers = new Map();
function revealTranslationRecord(groupId, text) {
  const value = String(text || ''),
    key = String(groupId || '');
  if (!value || !key) return;
  clearTimeout(translationRevealTimers.get(key));
  requestAnimationFrame(() => {
    const card = els.translationList?.querySelector('[data-group="' + CSS.escape(key) + '"]'),
      body = card?.querySelector('.note-card-body'),
      toggle = card?.querySelector('.note-toggle');
    if (!body) return;
    card.classList.add('expanded');
    if (toggle) {
      toggle.hidden = false;
      toggle.textContent = trUI('Collapse', '收起');
    }
    let shown = 0;
    const tick = () => {
      if (!body.isConnected) {
        translationRevealTimers.delete(key);
        return;
      }
      const backlog = value.length - shown,
        step = backlog > 500 ? 18 : backlog > 200 ? 12 : 8,
        end = Math.min(value.length, shown + step),
        piece = value.slice(shown, end);
      shown = end;
      renderRichText(body, cleanTranslationDisplayText(value.slice(0, shown)));
      if (shown >= value.length) {
        translationRevealTimers.delete(key);
        renderRichText(body, cleanTranslationDisplayText(value));
        syncNoteCardToggle(body, toggle, value);
        setNoteCardExpanded(card, true);
        return;
      }
      const delay = /\n\s*\n$/.test(piece) ? 130 : /[。！？!?]\s*$/.test(piece) ? 70 : 38;
      translationRevealTimers.set(key, setTimeout(tick, delay));
    };
    tick();
  });
}
function appendLiveTranslationActions(bubble, target, answer) {
  if (!bubble || !target) return;
  const aligned = translationTextWithSourceParagraphs(
      target.rawText || target.text,
      answer,
      target.pages || [target],
    ),
    actions = document.createElement('div');
  actions.className = 'live-translation-actions';
  const hint = document.createElement('span');
  hint.textContent = trUI('Live translations are not saved automatically.', '即时译文不会自动保存');
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'live-translation-save';
  save.textContent = trUI('Save translation', '保存到翻译');
  let saved = false;
  save.addEventListener('click', (e) => {
    e.stopPropagation();
    if (saved) return;
    const groupId = addAnnotation(target, aligned, 'translation', { preserveSelection: true });
    if (groupId) revealTranslationRecord(groupId, aligned);
    saved = true;
    save.disabled = true;
    save.classList.add('saved');
    save.textContent = trUI('Translation saved', '已保存到翻译');
    hint.textContent = trUI('Showing saved translations', '已进入“翻译”记录');
    showError(
      trUI(
        'Saved in Translations. Click the entry to return to the original.',
        '已保存到“翻译”，点击记录可回到原文。',
      ),
    );
  });
  actions.append(hint, save);
  bubble.appendChild(actions);
}
function wellFormedText(value) {
  const text = String(value || '');
  if (typeof text.toWellFormed === 'function') return text.toWellFormed();
  let out = '';
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text[index] + text[++index];
      } else out += '�';
    } else if (code >= 0xdc00 && code <= 0xdfff) out += '�';
    else out += text[index];
  }
  return out;
}
function boundedFollowupEvidence(value) {
  const text = wellFormedText(value).trim(),
    limit = 6000;
  if (text.length <= limit) return { text, truncated: false };
  const edge = limit / 2,
    omitted = text.length - limit;
  return {
    text:
      text.slice(0, edge) +
      trUI('\n\n[Omitted ', '\n\n〔中间省略 ') +
      omitted.toLocaleString() +
      trUI(
        '  characters. Select the missing passage to ask about it.]\n\n',
        ' 个字符；追问若涉及省略处，请重新圈选〕\n\n',
      ) +
      text.slice(-edge),
    truncated: true,
  };
}
function boundedReaderHistory() {
  let budget = 1500000;
  return history
    .slice(-6)
    .reverse()
    .map((turn) => {
      const copy = { ...turn };
      if (typeof copy.visual_image === 'string' && copy.visual_image.length <= budget) {
        budget -= copy.visual_image.length;
      } else delete copy.visual_image;
      return copy;
    })
    .reverse();
}
function readerHistoryTurn(
  question,
  answer,
  target,
  context,
  scope,
  page,
  pageEnd,
  visualKind,
  visualImage = '',
) {
  const source = target?.text || target?.rawText || context || '',
    evidence = boundedFollowupEvidence(source);
  return {
    question,
    answer,
    owner_id: readerUserId,
    document_id: docKey,
    scope,
    page,
    page_end: pageEnd,
    evidence: evidence.text,
    evidence_truncated: evidence.truncated,
    visual_kind: visualKind || '',
    visual_image: typeof visualImage === 'string' && visualImage.length <= 600000 ? visualImage : '',
  };
}
function compactText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}
function stripPageFootnotes(value) {
  const text = compactText(value);
  if (!text) return '';
  const start = Math.floor(text.length * 0.48),
    tail = text.slice(start),
    marker = tail.match(/\s\d{1,3}\s*(?=(?:By|Equation|Eq\.?|See|For|Footnote)\b)/);
  return marker ? text.slice(0, start + marker.index).trim() : text;
}
function locateExcerpt(pageText, excerpt) {
  const full = stripPageFootnotes(pageText),
    wanted = compactText(excerpt);
  if (!wanted) return { full, start: full.length, end: full.length, matched: false };
  let start = full.indexOf(wanted),
    end = -1;
  if (start >= 0) return { full, start, end: start + wanted.length, matched: true };
  const words = wanted.match(/[A-Za-z0-9_]+/g) || [],
    head = words.slice(0, 10).join(' '),
    tail = words.slice(-10).join(' ');
  start = head ? full.indexOf(head) : -1;
  if (start < 0 && words.length) start = full.indexOf(words[0]);
  const matched = start >= 0;
  if (!matched) start = Math.round(full.length / 2);
  if (tail && matched) {
    const tailAt = full.indexOf(tail, start);
    if (tailAt >= 0) end = tailAt + tail.length;
  }
  if (end < start) end = Math.min(full.length, start + wanted.length);
  return { full, start, end, matched };
}
function addAdjacentContext(text, page, direction, limit) {
  let out = compactText(text);
  for (
    let no = page + direction;
    out.length < Math.min(600, limit) && no >= 1 && no <= pdf.numPages;
    no += direction
  ) {
    const adjacent = stripPageFootnotes(pageTexts[no]);
    out =
      direction < 0
        ? compactText(adjacent.slice(-limit) + ' ' + out)
        : compactText(out + ' ' + adjacent.slice(0, limit));
  }
  return direction < 0 ? out.slice(-limit) : out.slice(0, limit);
}
function referencedEquations(text) {
  const found = [],
    value = compactText(text),
    patterns = [
      /(?:equation|eq\.?|式|代入(?:到|式)?)\s*\(?\s*(\d{1,3})\s*\)?/gi,
      /(?:substitut\w*[^.;]{0,100}(?:into|in)|NKPC\s+in)\s*\(\s*(\d{1,3})\s*\)/gi,
    ];
  for (const pattern of patterns)
    for (const match of value.matchAll(pattern)) if (!found.includes(match[1])) found.push(match[1]);
  return found.slice(0, 3);
}
function equationReferences(focus, before, after) {
  const refs = referencedEquations(focus + ' ' + before + ' ' + after);
  if (!refs.length) return '';
  const blocks = [];
  for (const ref of refs) {
    for (let no = 1; no <= pdf.numPages; no++) {
      const text = stripPageFootnotes(pageTexts[no]),
        needle = '(' + ref + ')',
        at = text.indexOf(needle);
      if (at < 0) continue;
      blocks.push(
        trUI('[Equation (', '[式（') +
          ref +
          trUI('), near page ', '），第 ') +
          no +
          trUI(' ] ', ' 页附近] ') +
          text.slice(Math.max(0, at - 360), Math.min(text.length, at + 560)),
      );
      break;
    }
  }
  return compactText(blocks.join('\n')).slice(0, 1800);
}
function boundedDocumentText(value, limit) {
  const text = compactText(value);
  if (text.length <= limit) return text;
  const head = Math.max(400, Math.floor(limit * 0.62)),
    tail = Math.max(240, limit - head);
  return text.slice(0, head) + trUI('\n[Excerpt omitted]\n', '\n〔中间省略〕\n') + text.slice(-tail);
}
function documentNavigationContext(limit = 2800) {
  if (!pdf) return '';
  const pages = [],
    conclusions = [],
    heading =
      /(?:^|\s)(?:conclusion(?:s)?|concluding\s+(?:remarks|discussion)|discussion\s+and\s+conclusion(?:s)?|summary|final\s+remarks|结论|讨论与结论|研究结论)(?=[\s.:：]|$)/i;
  for (let no = 1; no <= pdf.numPages; no++) {
    const text = stripPageFootnotes(pageTexts[no]);
    if (!text) continue;
    pages.push(trUI('p. ', '第 ') + no + trUI(' :', ' 页：') + boundedDocumentText(text, 150));
    const match = heading.exec(text);
    if (match)
      conclusions.push(
        trUI('[Page ', '[第 ') +
          no +
          trUI(' , possible conclusion] ', ' 页可能的结论部分] ') +
          boundedDocumentText(text.slice(match.index), 900),
      );
  }
  if (!conclusions.length) {
    for (const no of [Math.max(1, pdf.numPages - 1), pdf.numPages]) {
      const text = stripPageFootnotes(pageTexts[no]);
      if (text)
        conclusions.push(
          trUI('[Page ', '[第 ') +
            no +
            trUI(' , end of page] ', ' 页末尾内容] ') +
            boundedDocumentText(text, 700),
        );
    }
  }
  return boundedDocumentText(
    trUI('[Document overview]\n', '[全文导航]\n') +
      pages.join('\n') +
      trUI('\n\n[Possible evidence for the conclusion]\n', '\n\n[可能与全文结论有关的材料]\n') +
      conclusions.join('\n'),
    limit,
  );
}
function visualSelectionContext(target) {
  const page = Math.max(1, Number(target?.page) || 1),
    raw = compactText(target?.rawText || target?.text),
    synthetic = /^图表截图选区（第\s*\d+\s*页）$/.test(raw),
    baseFocus = synthetic
      ? trUI(
          '[User-selected crop. Use this image as the sole source of visual evidence.]',
          '〔用户框选的图表裁图；以随请求发送的裁图为唯一图表证据。〕',
        )
      : raw,
    focus = target?.chartAutoFocus
      ? trUI('[The full', '〔当前页完整') +
        (target.chartObjectKind === 'table' ? trUI('table', '表格') : trUI('figure', '图表')) +
        trUI('is attached. The red box marks the focus:', '已随请求发送；红框标出局部焦点：') +
        baseFocus +
        '〕'
      : baseFocus,
    available = Math.max(900, Math.min(6200, 17500 - focus.length)),
    previousLimit = Math.round(available * 0.28),
    currentLimit = Math.round(available * 0.52),
    nextLimit = Math.max(300, available - previousLimit - currentLimit),
    anchor = locateExcerpt(pageTexts[page], synthetic ? '' : raw),
    previous = page > 1 ? stripPageFootnotes(pageTexts[page - 1]) : '',
    current = anchor.full,
    next = pdf && page < pdf.numPages ? stripPageFootnotes(pageTexts[page + 1]) : '';
  let currentEvidence = '';
  if (anchor.matched && !synthetic) {
    const half = Math.max(150, Math.floor(currentLimit / 2));
    currentEvidence =
      trUI('[Before the crop] ', '[框选位置之前] ') +
      current.slice(Math.max(0, anchor.start - half), anchor.start) +
      trUI(' [After the crop] ', ' [框选位置之后] ') +
      current.slice(anchor.end, Math.min(current.length, anchor.end + half));
  } else if (current.length <= currentLimit)
    currentEvidence = trUI('[Readable text on this page] ', '[本页可读取文字] ') + current;
  else {
    const head = Math.floor(currentLimit / 2),
      tail = currentLimit - head;
    currentEvidence =
      trUI('[Beginning of current page] ', '[本页开头] ') +
      current.slice(0, head) +
      trUI(' [End of current page] ', ' [本页末尾] ') +
      current.slice(-tail);
  }
  const before = compactText(
      (previous
        ? trUI(
            '[End of preceding page, possibly introducing the figure] ',
            '[上一页末尾，可能含图表引入或作者解释] ',
          ) +
          previous.slice(-previousLimit) +
          ' '
        : '') + currentEvidence,
    ),
    after = next
      ? compactText(
          trUI(
            '[Start of following page, possibly explaining the figure] ',
            '[下一页开头，可能含图表后续解释] ',
          ) + next.slice(0, nextLimit),
        )
      : '';
  return { focus, before, after, references: equationReferences(focus, before, after) };
}
function structuredSelectionContext(target) {
  if (target?.boxVisual) return visualSelectionContext(target);
  const pages = target.pages || [],
    first = pages[0] || target,
    last = pages.at(-1) || target,
    p1 = target.page,
    p2 = target.endPage || p1,
    a = locateExcerpt(pageTexts[p1], first.text || first.rawText || target.text || target.rawText),
    b =
      p2 === p1
        ? a
        : locateExcerpt(pageTexts[p2], last.text || last.rawText || target.text || target.rawText);
  let before = a.full.slice(Math.max(0, a.start - 1200), a.start),
    after = b.full.slice(b.end, Math.min(b.full.length, b.end + 1200));
  before = addAdjacentContext(before, p1, -1, 1200);
  after = addAdjacentContext(after, p2, 1, 1200);
  const source = String(target.text || target.rawText || '').trim(),
    focus = target.bilingualQuote
      ? source +
        trUI(
          '\n\n[The selected translation identifies the focus. Use the original above as evidence.]\n',
          '\n\n[用户划选的中文译文，仅表示提问焦点；以以上原文为依据]\n',
        ) +
        target.bilingualQuote
      : source,
    references = equationReferences(source, before, after);
  return { focus, before, after, references };
}
function taggedContext(parts) {
  const focus = wellFormedText(parts.focus),
    before = wellFormedText(parts.before),
    after = wellFormedText(parts.after),
    references = wellFormedText(parts.references),
    overview = wellFormedText(parts.documentOverview),
    retrieved = wellFormedText(parts.retrievedMaterial);
  let text = '<focus>\n' + focus + '\n</focus>';
  if (before) text += '\n<context_before>\n' + before + '\n</context_before>';
  if (after) text += '\n<context_after>\n' + after + '\n</context_after>';
  if (references) text += '\n<formula_reference>\n' + references + '\n</formula_reference>';
  if (overview) text += '\n<document_overview>\n' + overview + '\n</document_overview>';
  if (retrieved) text += '\n<retrieved_material>\n' + retrieved + '\n</retrieved_material>';
  return text;
}
function asksWholeDocumentOverview(question) {
  const text = compactText(String(question || '')).toLowerCase();
  if (asksPageOverview(text)) return false;
  const document =
      /(?:这|本|整)(?:篇|个)?(?:论文|文章|文献|研究)|(?:论文|文章|文献|研究)(?:全文|整体)|全文|整篇/.test(
        text,
      ),
    overview =
      /(?:主要|到底|核心|通俗|大白话|简单|概括|总结|讲给我听|写了什么|讲了什么|研究了什么|做了什么|想说什么|干了什么)/.test(
        text,
      );
  return document && overview;
}
function wholeDocumentSummaryMaterial(limit = 9800) {
  if (!pdf) return '';
  const chosen = [],
    seen = new Set(),
    add = (no) => {
      if (Number.isInteger(no) && no >= 1 && no <= pdf.numPages && pageTexts[no] && !seen.has(no)) {
        seen.add(no);
        chosen.push(no);
      }
    };
  add(1);
  add(2);
  const opening = /(?:^|\s)(?:abstract|introduction|overview|摘要|引言|绪论)(?=[\s.:：]|$)/i,
    closing =
      /(?:^|\s)(?:conclusion(?:s)?|concluding\s+(?:remarks|discussion)|discussion\s+and\s+conclusion(?:s)?|summary|final\s+remarks|结论|讨论与结论|研究结论)(?=[\s.:：]|$)/i;
  for (let no = 1; no <= Math.min(8, pdf.numPages); no++)
    if (opening.test(stripPageFootnotes(pageTexts[no]))) add(no);
  for (let no = 1; no <= pdf.numPages; no++)
    if (closing.test(stripPageFootnotes(pageTexts[no]))) {
      add(no);
      add(no + 1);
    }
  if (chosen.length < 3) add(3);
  const blocks = chosen
    .slice(0, 6)
    .map(
      (no) =>
        trUI('[Document excerpt, p. ', '[全文重点材料·第 ') +
        no +
        trUI(' ]\n', ' 页]\n') +
        boundedDocumentText(stripPageFootnotes(pageTexts[no]), 2200),
    );
  return boundedDocumentText(blocks.join('\n\n'), limit);
}
function wholeDocumentSummaryContext() {
  return taggedContext({
    focus: trUI(
      'The question is about the paper as a whole. Use evidence beyond the open page.',
      '用户询问整篇论文的主旨；当前停留页不是默认主对象。',
    ),
    before: '',
    after: '',
    references: '',
    documentOverview: documentNavigationContext(3600),
    retrievedMaterial: wholeDocumentSummaryMaterial(),
  });
}
function freeChatContext(target, fallback = '', retrieved = '') {
  const parts = target
    ? structuredSelectionContext(target)
    : {
        focus: boundedDocumentText(pageTexts[pageNo] || '', 15000) || fallback,
        before: '',
        after: '',
        references: '',
      };
  parts.documentOverview = documentNavigationContext();
  parts.retrievedMaterial = retrieved;
  return taggedContext(parts);
}
function documentPageMap(limit = 7200) {
  if (!pdf) return '';
  const pages = [];
  for (let no = 1; no <= pdf.numPages; no++) {
    const text = stripPageFootnotes(pageTexts[no]);
    if (text) pages.push(trUI('p. ', '第 ') + no + trUI(' :', ' 页：') + boundedDocumentText(text, 260));
  }
  return boundedDocumentText(pages.join('\n'), limit);
}
function shouldPlanLocalMaterial(question) {
  const text = String(question || '').toLowerCase();
  return /(?:第\s*\d+\s*页|\bpage\s*\d+\b|\bfig(?:ure)?\s*\d+\b|\btable\s*\d+\b|图\s*\d+|表\s*\d+|公式\s*\(?\s*\d+|式\s*\(?\s*\d+|(?:前文|后文|前面|后面|跨页|两者|关联|关系).{0,18}(?:图|表|公式|式)|(?:图|表|公式|式).{0,18}(?:前文|后文|前面|后面|跨页|两者|关联|关系))/.test(
    text,
  );
}
function canonicalVisualReference(value, kind = '') {
  const text = String(value || '')
      .normalize('NFKC')
      .trim()
      .toLowerCase(),
    m = text.match(/^(figure|fig\.?|图|table|tab\.?|表)\s*([a-z]?\d+(?:\.\d+)*[a-z]?)(?=\s|[.:：]|$)/i);
  if (m) return (/^(table|tab\.?|表)$/.test(m[1]) ? 'table' : 'figure') + '#' + m[2];
  if (/^[a-z]?\d+(?:\.\d+)*[a-z]?$/.test(text) && ['figure', 'table'].includes(kind))
    return kind + '#' + text;
  return '';
}
function plannedVisualTarget(plan) {
  const visual = plan?.visual;
  if (!visual || !Number.isInteger(visual.page)) return null;
  const no = visual.page;
  if (visual.kind === 'page') return { page: no, image: pageVisualImage(no), kind: 'page' };
  const objects = currentPageVisualObjects(no),
    wanted = String(visual.reference || '')
      .toLowerCase()
      .replace(/\s+/g, ' '),
    reference = canonicalVisualReference(wanted, visual.kind),
    object =
      objects.find(
        (item) =>
          wanted &&
          (item.label.toLowerCase() === wanted ||
            (reference && canonicalVisualReference(item.label, visual.kind) === reference)),
      ) || (!wanted && objects.length === 1 ? objects[0] : null);
  if (!object) return null;
  const target = chartTargetFromObject(object, object.label, object.labelBox),
    image = visualBoxImageForTarget(target);
  return image ? { page: no, image, kind: 'chart', target } : null;
}
function readerMaterialFailure(code, page = null, kind = null) {
  const error = new Error(trUI('Could not read the required material', '本次所需材料未能读取'));
  error.readerFailure = { code, page, kind };
  return error;
}
async function retrievePlannedMaterial(plan) {
  const pages = [...new Set((plan?.pages || []).map(Number))];
  if (pages.length > 4 || pages.some((no) => !Number.isInteger(no) || no < 1 || no > pdf.numPages))
    throw readerMaterialFailure('material_pages_invalid');
  const blocks = [];
  for (const no of pages) {
    if (!pageTexts[no]) {
      if (plan?.visual?.page !== no) throw readerMaterialFailure('material_page_text_missing', no);
      continue;
    }
    blocks.push(
      trUI('[Additional excerpt, p. ', '[补充读取第 ') +
        no +
        trUI(' ]\n', ' 页]\n') +
        boundedDocumentText(stripPageFootnotes(pageTexts[no]), 1800),
    );
  }
  let visual = null;
  if (plan?.visual?.page) {
    try {
      await renderPage(plan.visual.page);
    } catch (_error) {
      throw readerMaterialFailure('material_page_render_failed', plan.visual.page, plan.visual.kind);
    }
    try {
      visual = plannedVisualTarget(plan);
    } catch (_error) {
      throw readerMaterialFailure('material_visual_missing', plan.visual.page, plan.visual.kind);
    }
    if (!visual?.image)
      throw readerMaterialFailure('material_visual_missing', plan.visual.page, plan.visual.kind);
  }
  if (plan?.use_current_material === false && !blocks.length && !visual?.image)
    throw readerMaterialFailure('material_no_usable_content');
  return {
    text: boundedDocumentText(blocks.join('\n\n'), 6800),
    image: visual?.image || '',
    kind: visual?.kind || '',
    page: visual?.page || 0,
  };
}
function asksPageOverview(question) {
  const text = String(question || '');
  return /(?:这一页|本页|当前页).{0,10}(?:讲|说|主要|概括|总结|内容)|(?:讲讲|概括|总结).{0,10}(?:这一页|本页|当前页)/.test(
    text,
  );
}
function normalizedSelectionText(target) {
  return String(target?.rawText || target?.text || '').normalize('NFKC');
}
function looksFormulaHeavy(target) {
  const text = normalizedSelectionText(target);
  if (!text) return false;
  const symbols = (text.match(/[=<>≤≥∑∫παλβγδεζηθικμνξοπρσεττυφχψω\^_{}]/g) || []).length;
  return symbols >= 2 || /(?:Probability|exp\s*\(|E\s*[_t{]|hat|tilde|frac|\([0-9]{1,3}\)\s*$)/i.test(text);
}
function formulaDominantSelection(target) {
  const text = normalizedSelectionText(target),
    words = text.match(/[A-Za-z]{2,}/g) || [],
    symbols = (text.match(/[=<>≤≥∑∫παλβγδεζηθικμνξοπρσεττυφχψω\^_{}]/g) || []).length;
  return looksFormulaHeavy(target) && (words.length < 10 || symbols > words.length * 0.45);
}
function formulaTextOnlySelection(target) {
  const text = normalizedSelectionText(target),
    words = text.match(/[A-Za-z]{2,}/g) || [],
    symbols = (text.match(/[=<>≤≥∑∫παλβγδεζηθικμνξοπρσεττυφχψω\^_{}]/g) || []).length;
  return (
    words.length >= 4 &&
    !/[=<>≤≥∑∫παλβγδεζηθικμνξοπρσεττυφχψω]/.test(text) &&
    !/(?:\\(?:frac|sum|prod|int|sqrt|exp|hat|bar|begin|end)|\b(?:Probability|E_t|exp)\b)/i.test(text) &&
    symbols <= 3
  );
}
function formulaProseSingleSelection(target) {
  const text = normalizedSelectionText(target),
    labels = text.match(/\(\s*\d+(?:\.\d+)*\s*\)/g) || [];
  return (
    labels.length < 2 &&
    /(?:specially|where|following form|given by|is defined|we have|denote|whose probability|the density is|the equation)/i.test(
      text,
    )
  );
}
function containsModelSymbols(target) {
  const text = normalizedSelectionText(target);
  return /[=<>≤≥≠≈∑∫√±×÷\^_{}]|[αβγδεζηθικλμνξοπρστυφχψω]/i.test(text);
}
function shouldAttachFormulaVision(target) {
  return !!target && (!!target.boxFormula || formulaDominantSelection(target));
}
function showFormulaRegionNotice(label = trUI('Live translation', '实时划译')) {
  switchPanel('chat');
  addBubble('user', label);
  const bubble = addBubble(
    'ai',
    trUI(
      'The equation stays in the original. Use Extract equation to copy it.',
      '公式区域已保留在原文中；需要可复制公式时，请使用“提取公式”。',
    ),
    'formula-region',
  );
  return bubble;
}
function mixedFormulaSelection(target) {
  const text = String(target?.rawText || target?.text || ''),
    words = text.match(/[A-Za-z]{2,}/g) || [],
    rects = (target?.pages || [target]).reduce((n, p) => n + (p?.rects?.length || 0), 0);
  return words.length >= 12 && rects >= 4;
}
function mixedFormulaBoxSelection(target) {
  if (!target?.boxFormula) return false;
  const text = String(target.rawText || target.text || ''),
    words = text.match(/[A-Za-z]{2,}/g) || [];
  return words.length >= 12 && looksFormulaHeavy(target);
}
function formulaGroupSelection(target) {
  const text = String(target?.rawText || target?.text || ''),
    labels = text.match(/\(\s*\d+(?:\.\d+)*\s*\)/g) || [],
    parts = target?.pages || [target],
    rects = parts.flatMap((p) => (p?.rects || []).filter((r) => r && r.w > 0.002 && r.h > 0.002));
  if (target?.boxFormula && labels.length >= 2) return true;
  if (target?.boxFormula && rects.length === 1) {
    const state = pageStates.get(target.page),
      box = rects[0],
      height = box.h * Math.max(1, state?.wrap?.clientHeight || 1),
      width = box.w * Math.max(1, state?.wrap?.clientWidth || 1);
    if (height > Math.max(96, width * 0.2)) return true;
  }
  if (formulaProseSingleSelection(target)) return false;
  if (labels.length >= 2) return true;
  if (rects.length < 4) return false;
  const rows = [];
  for (const r of rects.slice().sort((a, b) => a.y - b.y)) {
    const cy = r.y + r.h / 2,
      tol = Math.max(0.0045, r.h * 0.38);
    let row = rows.find((x) => Math.abs(x.cy - cy) <= tol);
    if (!row) rows.push({ cy, y: r.y, bottom: r.y + r.h });
    else {
      row.y = Math.min(row.y, r.y);
      row.bottom = Math.max(row.bottom, r.y + r.h);
      row.cy = (row.y + row.bottom) / 2;
    }
  }
  const span = Math.max(...rects.map((r) => r.y + r.h)) - Math.min(...rects.map((r) => r.y));
  return rows.length >= 4 && span >= 0.075;
}
function formulaRowBox(part) {
  const rects = (part?.rects || []).filter((r) => r && r.w > 0.006 && r.h > 0.002);
  if (!rects.length) return null;
  const rows = [];
  for (const r of rects.slice().sort((a, b) => a.y - b.y)) {
    const cy = r.y + r.h / 2,
      tol = Math.max(0.006, r.h * 0.42);
    let row = rows.find((x) => Math.abs(x.cy - cy) <= tol);
    if (!row) {
      row = { x: r.x, y: r.y, right: r.x + r.w, bottom: r.y + r.h, cy };
      rows.push(row);
    } else {
      row.x = Math.min(row.x, r.x);
      row.y = Math.min(row.y, r.y);
      row.right = Math.max(row.right, r.x + r.w);
      row.bottom = Math.max(row.bottom, r.y + r.h);
      row.cy = (row.y + row.bottom) / 2;
    }
  }
  for (const row of rows) {
    row.w = row.right - row.x;
    row.h = row.bottom - row.y;
    const center = Math.abs((row.x + row.right) / 2 - 0.5);
    row.score = row.h * 5 + (row.x > 0.07 && row.right < 0.93 ? 1.1 : 0) + (row.w < 0.82 ? 0.55 : 0) - center;
  }
  rows.sort((a, b) => b.score - a.score);
  const best = rows[0];
  if (!best) return null;
  const formulaish = (r) => r.x > 0.1 && r.right < 0.9 && r.w < 0.82;
  if (formulaish(best)) {
    const original = { ...best };
    for (const row of rows.slice(1)) {
      const gap = Math.max(0, Math.max(row.y, original.y) - Math.min(row.bottom, original.bottom));
      if (
        formulaish(row) &&
        gap < Math.max(original.h, row.h) * 2.2 &&
        Math.abs((row.x + row.right - original.x - original.right) / 2) < 0.12
      ) {
        best.x = Math.min(best.x, row.x);
        best.y = Math.min(best.y, row.y);
        best.right = Math.max(best.right, row.right);
        best.bottom = Math.max(best.bottom, row.bottom);
      }
    }
  }
  return { x: best.x, y: best.y, w: best.right - best.x, h: best.bottom - best.y };
}
function formulaCrop(state, box, padCss, maxW = 1500, maxH = 650) {
  if (!state?.canvas?.width || !box) return '';
  const cssW = state.wrap.clientWidth || 1,
    cssH = state.wrap.clientHeight || 1,
    padX = padCss / cssW,
    padY = padCss / cssH,
    x = Math.max(0, box.x - padX),
    y = Math.max(0, box.y - padY),
    right = Math.min(1, box.x + box.w + padX),
    bottom = Math.min(1, box.y + box.h + padY),
    sx = Math.floor(x * state.canvas.width),
    sy = Math.floor(y * state.canvas.height),
    sw = Math.max(1, Math.ceil((right - x) * state.canvas.width)),
    sh = Math.max(1, Math.ceil((bottom - y) * state.canvas.height));
  if (sw < 40 || sh < 18) return '';
  const scale = Math.min(1, maxW / sw, maxH / sh),
    out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(state.canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  const png = out.toDataURL('image/png');
  return png.length <= 1200000 ? png : formulaCanvasJpegData(out);
}
function visualCrop(state, box, padCss = 4, maxW = 1800, maxH = 1500, focusBox = null) {
  if (!state?.canvas?.width || !box) return '';
  const cssW = state.wrap.clientWidth || 1,
    cssH = state.wrap.clientHeight || 1,
    padX = padCss / cssW,
    padY = padCss / cssH,
    x = Math.max(0, box.x - padX),
    y = Math.max(0, box.y - padY),
    right = Math.min(1, box.x + box.w + padX),
    bottom = Math.min(1, box.y + box.h + padY),
    sx = Math.floor(x * state.canvas.width),
    sy = Math.floor(y * state.canvas.height),
    sw = Math.max(1, Math.ceil((right - x) * state.canvas.width)),
    sh = Math.max(1, Math.ceil((bottom - y) * state.canvas.height));
  if (sw < 60 || sh < 40) return '';
  const scale = Math.min(1, maxW / sw, maxH / sh),
    out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(state.canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  if (focusBox && focusBox.w > 0 && focusBox.h > 0) {
    const left = Math.max(x, focusBox.x),
      top = Math.max(y, focusBox.y),
      focusRight = Math.min(right, focusBox.x + focusBox.w),
      focusBottom = Math.min(bottom, focusBox.y + focusBox.h);
    if (focusRight > left && focusBottom > top) {
      const fx = ((left - x) / (right - x)) * out.width,
        fy = ((top - y) / (bottom - y)) * out.height,
        fw = ((focusRight - left) / (right - x)) * out.width,
        fh = ((focusBottom - top) / (bottom - y)) * out.height;
      ctx.fillStyle = 'rgba(215,40,55,.13)';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeStyle = '#c51f31';
      ctx.lineWidth = Math.max(2, Math.min(7, Math.round(Math.min(out.width, out.height) / 220)));
      ctx.strokeRect(fx, fy, fw, fh);
    }
  }
  return out.toDataURL('image/jpeg', 0.86);
}
function selectionMaskCrop(state, part, padCss) {
  const rects = (part?.rects || []).filter((r) => r && r.w > 0.002 && r.h > 0.002);
  if (!state?.canvas?.width || !rects.length) return '';
  const cssW = state.wrap.clientWidth || 1,
    cssH = state.wrap.clientHeight || 1,
    px = padCss / cssW,
    py = Math.min(1.8, Math.max(0.6, padCss * 0.18)) / cssH,
    left = Math.max(0, Math.min(...rects.map((r) => r.x)) - px),
    top = Math.max(0, Math.min(...rects.map((r) => r.y)) - py),
    right = Math.min(1, Math.max(...rects.map((r) => r.x + r.w)) + px),
    bottom = Math.min(1, Math.max(...rects.map((r) => r.y + r.h)) + py),
    sw = Math.max(1, Math.ceil((right - left) * state.canvas.width)),
    sh = Math.max(1, Math.ceil((bottom - top) * state.canvas.height));
  if (sw < 40 || sh < 18) return '';
  const scale = Math.min(1, 1800 / sw, 1200 / sh),
    out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  for (const r of rects) {
    const x = Math.max(0, r.x - px),
      y = Math.max(0, r.y - py),
      rr = Math.min(1, r.x + r.w + px),
      bb = Math.min(1, r.y + r.h + py),
      sx = Math.floor(x * state.canvas.width),
      sy = Math.floor(y * state.canvas.height),
      rw = Math.max(1, Math.ceil((rr - x) * state.canvas.width)),
      rh = Math.max(1, Math.ceil((bb - y) * state.canvas.height)),
      dx = Math.round((x - left) * state.canvas.width * scale),
      dy = Math.round((y - top) * state.canvas.height * scale);
    ctx.drawImage(state.canvas, sx, sy, rw, rh, dx, dy, Math.ceil(rw * scale), Math.ceil(rh * scale));
  }
  return out.toDataURL('image/png');
}
function formulaContextCrop(state, part, padCss, verticalLines) {
  const rects = (part?.rects || []).filter((r) => r && r.w > 0.002 && r.h > 0.002);
  if (!state?.canvas?.width || !rects.length) return '';
  const cssW = state.wrap.clientWidth || 1,
    cssH = state.wrap.clientHeight || 1,
    lineHeights = rects.map((r) => r.h * cssH).sort((a, b) => a - b),
    lineHeight = lineHeights[Math.floor(lineHeights.length / 2)] || 12,
    padY = Math.min(150, Math.max(padCss, lineHeight * verticalLines)),
    left = Math.max(0, Math.min(...rects.map((r) => r.x)) - padCss / cssW),
    top = Math.max(0, Math.min(...rects.map((r) => r.y)) - padY / cssH),
    right = Math.min(1, Math.max(...rects.map((r) => r.x + r.w)) + padCss / cssW),
    bottom = Math.min(1, Math.max(...rects.map((r) => r.y + r.h)) + padY / cssH),
    sx = Math.floor(left * state.canvas.width),
    sy = Math.floor(top * state.canvas.height),
    sw = Math.max(1, Math.ceil((right - left) * state.canvas.width)),
    sh = Math.max(1, Math.ceil((bottom - top) * state.canvas.height));
  if (sw < 40 || sh < 18) return '';
  const scale = Math.min(1, 1800 / sw, 1500 / sh),
    out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(state.canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
function formulaImagesForTarget(target) {
  if (!target || (target.endPage || target.page) !== target.page) return [];
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page);
  if (!state?.rendered) return [];
  const tight = formulaContextCrop(state, part, 3, 0.55),
    support = formulaContextCrop(state, part, 7, 1.4);
  return tight && support && tight !== support ? [tight, support] : [];
}
function formulaExplanationImageForTarget(target) {
  if (!target || (target.endPage || target.page) !== target.page) return '';
  const state = pageStates.get(target.page),
    focus = formulaTargetBox(target);
  if (!state?.rendered || !focus) return '';
  const right = focus.x + focus.w,
    leftColumn = right <= 0.54,
    rightColumn = focus.x >= 0.46,
    x = leftColumn ? 0.025 : rightColumn ? 0.485 : 0.025,
    columnRight = leftColumn ? 0.515 : rightColumn ? 0.975 : 0.975,
    top = Math.max(0.01, focus.y - 0.08),
    bottom = Math.min(0.99, Math.max(focus.y + focus.h + 0.1, focus.y + 0.72)),
    box = { x, y: top, w: columnRight - x, h: bottom - top };
  return visualCrop(state, box, 4, 1900, 1900, focus);
}
function plainFormulaImagesForTarget(target) {
  if (!target || (target.endPage || target.page) !== target.page) return [];
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page);
  if (!state?.rendered) return [];
  const wide = selectionMaskCrop(state, part, 10),
    tight = selectionMaskCrop(state, part, 4);
  return wide && tight && wide !== tight ? [wide, tight] : [];
}
function mixedFormulaImagesForTarget(target) {
  if (!target || !mixedFormulaSelection(target) || (target.endPage || target.page) !== target.page) return [];
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page);
  if (!state?.rendered) return [];
  const wide = selectionMaskCrop(state, part, 12),
    tight = selectionMaskCrop(state, part, 4);
  return wide && tight && wide !== tight ? [wide, tight] : [];
}
function formulaGroupImagesForTarget(target) {
  if (!target || !formulaGroupSelection(target) || (target.endPage || target.page) !== target.page) return [];
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page);
  if (!state?.rendered) return [];
  const wide = formulaContextCrop(state, part, 10, 1.15),
    tight = formulaContextCrop(state, part, 4, 0.45);
  return wide && tight && wide !== tight ? [wide, tight] : [];
}
function formulaBoxImagesForTarget(target) {
  if (!target?.boxFormula || (target.endPage || target.page) !== target.page) return [];
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page),
    box = (part.rects || [])[0];
  if (!state?.rendered || !box) return [];
  const tight = formulaCrop(state, box, 2, 1900, 1600),
    support = formulaCrop(state, box, 7, 1900, 1600);
  return tight && support && tight !== support ? [tight, support] : [];
}
function formulaTargetBox(target) {
  const part = (target?.pages || []).find((p) => p.page === target.page) || target,
    rects = (part?.rects || []).filter((r) => r && r.w > 0.002 && r.h > 0.002);
  if (!rects.length) return null;
  const x = Math.min(...rects.map((r) => r.x)),
    y = Math.min(...rects.map((r) => r.y)),
    right = Math.max(...rects.map((r) => r.x + r.w)),
    bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}
function formulaTileBoxes(box, cssW, cssH) {
  if (!box) return [];
  const pixelW = box.w * Math.max(1, cssW),
    pixelH = Math.max(1, box.h * Math.max(1, cssH));
  if (pixelW / pixelH < 2.35 && pixelW < 980) return [];
  const overlap = Math.min(0.08, box.w * 0.12),
    half = box.w / 2;
  return [
    { x: box.x, y: box.y, w: Math.min(box.w, half + overlap), h: box.h },
    { x: Math.max(box.x, box.x + half - overlap), y: box.y, w: Math.min(box.w, half + overlap), h: box.h },
  ];
}
function formulaGroupContextBox(box) {
  if (!box) return null;
  const topPad = Math.min(0.12, Math.max(0.035, box.h * 0.85)),
    bottomPad = Math.min(0.035, Math.max(0.012, box.h * 0.18)),
    y = Math.max(0, box.y - topPad),
    bottom = Math.min(1, box.y + box.h + bottomPad),
    boxRight = box.x + box.w,
    leftColumn = boxRight <= 0.54,
    rightColumn = box.x >= 0.46,
    x = leftColumn ? 0.025 : rightColumn ? 0.485 : 0.025,
    right = leftColumn ? 0.515 : rightColumn ? 0.975 : 0.975;
  return { x, y, w: right - x, h: bottom - y };
}
function formulaTileImagesForTarget(target) {
  if (!target || (target.endPage || target.page) !== target.page) return [];
  const state = pageStates.get(target.page),
    box = formulaTargetBox(target);
  if (!state?.rendered || !box) return [];
  const tiles = formulaTileBoxes(box, state.wrap.clientWidth || 1, state.wrap.clientHeight || 1)
    .map((tile) => formulaCrop(state, tile, 4, 1350, 1600))
    .filter(Boolean);
  if (!tiles.length) return [];
  const base = (
      target.boxFormula ? formulaBoxImagesForTarget(target) : formulaGroupImagesForTarget(target)
    ).reduce((n, item) => n + item.length, 0),
    budget = Math.max(0, 1750000 - base),
    kept = [];
  let used = 0;
  for (const image of tiles)
    if (used + image.length <= budget) {
      kept.push(image);
      used += image.length;
    }
  return kept;
}
async function highResolutionFormulaBundle(target, requestMode, extractMode, plainText = false) {
  if (!pdf || !target || (target.endPage || target.page) !== target.page) return null;
  const page = await pdf.getPage(target.page),
    base = page.getViewport({ scale: 1 }),
    scale = Math.min(4.4, Math.max(3.2, 2700 / Math.max(1, base.width))),
    viewport = page.getViewport({ scale }),
    canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await readerDeadline(
    page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise,
    20000,
    trUI('Rendering timed out. Select a smaller region.', '公式高清图生成时间过长，请缩小范围后重试。'),
  );
  const state = { canvas, wrap: { clientWidth: base.width, clientHeight: base.height } },
    part = (target.pages || []).find((p) => p.page === target.page) || target,
    box = formulaTargetBox(target),
    overviewBox = requestMode === 'formula_group' ? formulaGroupContextBox(box) : box;
  let images = [];
  if (target.boxFormula && plainText && box) {
    const tight = formulaCrop(state, box, 2, 2100, 1800),
      support = formulaCrop(state, box, 7, 2100, 1800);
    if (tight && support && tight !== support) images = [tight, support];
  } else if (target.boxFormula && overviewBox) {
    const tight = formulaCrop(state, overviewBox, 2, 2100, 1800),
      support = formulaCrop(state, overviewBox, 7, 2100, 1800);
    if (tight && support && tight !== support) images = [tight, support];
  } else if (plainText) {
    const tight = selectionMaskCrop(state, part, 4),
      support = selectionMaskCrop(state, part, 10);
    if (tight && support && tight !== support) images = [tight, support];
  } else if (extractMode === 'group') {
    const tight = formulaContextCrop(state, part, 4, 0.45),
      support = formulaContextCrop(state, part, 10, 1.15);
    if (tight && support && tight !== support) images = [tight, support];
  } else if (extractMode === 'mixed') {
    const tight = selectionMaskCrop(state, part, 4),
      support = selectionMaskCrop(state, part, 12);
    if (tight && support && tight !== support) images = [tight, support];
  } else {
    const tight = formulaContextCrop(state, part, 3, 0.55),
      support = formulaContextCrop(state, part, 7, 1.4);
    if (tight && support && tight !== support) images = [tight, support];
  }
  let tiles = [];
  const tileSource = requestMode === 'formula_group' && !plainText ? overviewBox : box;
  if (requestMode !== 'formula' && tileSource && !plainText) {
    tiles = formulaTileBoxes(tileSource, base.width, base.height)
      .map((tile) => formulaCrop(state, tile, 4, 1450, 1800))
      .filter(Boolean);
    const baseChars = images.reduce((n, item) => n + item.length, 0),
      budget = Math.max(0, 1750000 - baseChars),
      kept = [];
    let used = 0;
    for (const image of tiles)
      if (used + image.length <= budget) {
        kept.push(image);
        used += image.length;
      }
    tiles = kept;
  }
  canvas.width = 0;
  canvas.height = 0;
  return images.length === 2
    ? { images, tiles, renderWidth: viewport.width, renderHeight: viewport.height }
    : null;
}
const contextualHighResolutionFormulaBundle = highResolutionFormulaBundle;
highResolutionFormulaBundle = async function (target, requestMode, extractMode, plainText = false) {
  if (!target?.boxFormula)
    return contextualHighResolutionFormulaBundle(target, requestMode, extractMode, plainText);
  if (!pdf || (target.endPage || target.page) !== target.page) return null;
  const page = await pdf.getPage(target.page),
    base = page.getViewport({ scale: 1 }),
    scale = Math.min(4.4, Math.max(3.2, 2700 / Math.max(1, base.width))),
    viewport = page.getViewport({ scale }),
    canvas = document.createElement('canvas');
  try {
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await readerDeadline(
      page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise,
      20000,
      trUI('Rendering timed out. Select a smaller region.', '公式高清图生成时间过长，请缩小范围后重试。'),
    );
    const state = { canvas, wrap: { clientWidth: base.width, clientHeight: base.height } },
      box = formulaTargetBox(target),
      image = box ? formulaCrop(state, box, 2, 2100, 1800) : '';
    return image
      ? { images: [image], tiles: [], renderWidth: viewport.width, renderHeight: viewport.height }
      : null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
};
function visualBoxImageForTarget(target) {
  if (!target?.boxVisual || (target.endPage || target.page) !== target.page) return '';
  const part = (target.pages || []).find((p) => p.page === target.page) || target,
    state = pageStates.get(target.page),
    box = (part.rects || [])[0];
  if (!state?.rendered || !box) return '';
  return visualCrop(state, box, 4, 1800, 1500, target.focusRect || null);
}
function formulaTargetSnapshot(target) {
  const parts = target.pages || [target];
  return {
    page: target.page,
    endPage: target.endPage || target.page,
    text: String(target.text || ''),
    rawText: String(target.rawText || target.text || ''),
    boxFormula: !!target.boxFormula,
    pages: parts.map((p) => ({
      page: p.page,
      text: String(p.text || target.text || ''),
      rawText: String(p.rawText || p.text || target.rawText || target.text || ''),
      rects: (p.rects || []).map((r) => ({ ...r })),
      quads: (p.quads || []).map((q) => q.slice()),
      aiRects: (p.aiRects || p.rects || []).map((r) => ({ ...r })),
      aiQuads: (p.aiQuads || p.quads || []).map((q) => q.slice()),
      omittedFootnotes: Number(p.omittedFootnotes) || 0,
    })),
  };
}
function targetFromFormulaRecord(record) {
  return { ...formulaTargetSnapshot(record), previewHidden: false, formulaFocusKey: record.id };
}
function formulaSignature(target) {
  const p = (target.pages || [target])[0],
    rects = (p.rects || [])
      .map((r) => [r.x, r.y, r.w, r.h].map((v) => Number(v).toFixed(4)).join(','))
      .join(';');
  return target.page + '|' + rects;
}
async function copyLatex(button, latex) {
  try {
    await navigator.clipboard.writeText(latex);
    const old = button.textContent;
    button.textContent = trUI('Copied', '已复制');
    setTimeout(() => (button.textContent = old), 1300);
  } catch (_e) {
    showError(trUI('Copy failed. Try again.', '复制失败，请重试。'));
  }
}
async function goToFormula(record) {
  if (bilingualActive && !record?.uploadedImage && !record?.standaloneFormula) {
    selected = targetFromFormulaRecord(record);
    updateScope();
    return;
  }
  if (record?.uploadedImage || record?.standaloneFormula) {
    switchPanel('formulas');
    return;
  }
  selected = targetFromFormulaRecord(record);
  updateScope();
  pageNo = record.page;
  updatePageLabel();
  const s = pageStates.get(record.page);
  if (!s) return;
  await renderPage(record.page);
  for (const part of selected.pages) paintSelectionPreview(part.page, true);
  const ratio = selected.pages?.[0]?.rects?.[0]?.y;
  requestAnimationFrame(() => scrollReaderPage(record.page, { behavior: 'smooth', ratio }));
  scheduleReadingRecord();
}
function legacyFormulaDocumentParts(prose, items) {
  const out = [],
    pattern = /〔公式\s*(\d+)〕/g;
  let buffer = '',
    at = 0,
    match;
  const flush = () => {
    const text = buffer.trim();
    buffer = '';
    if (text) out.push({ type: 'prose', text });
  };
  while ((match = pattern.exec(prose))) {
    buffer += prose.slice(at, match.index);
    const item = items[Number(match[1]) - 1];
    if (item?.latex) {
      if (item.label) {
        flush();
        out.push({ type: 'formula', ...item });
      } else buffer += '\\(' + item.latex + '\\)';
    }
    at = pattern.lastIndex;
  }
  buffer += prose.slice(at);
  flush();
  return out;
}
function formulaHasSubstance(value) {
  const tex = String(value || '').trim();
  return (
    !!tex &&
    (/[=<>+\-*/^_]/.test(tex) ||
      /\\(?:frac|d?frac|sum|prod|int|oint|sqrt|lim|partial|infty|cdot|times|leq?|geq?|neq?|approx|equiv|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|psi|omega)\b/.test(
        tex,
      ) ||
      /\b[A-Za-z]\s*\d|\d\s*[A-Za-z]/.test(tex))
  );
}
function normalizeStoredDocumentParts(parts) {
  const out = [];
  for (const part of parts || []) {
    if (!part) continue;
    if (part.type === 'prose' && part.text) {
      out.push(part);
      continue;
    }
    if (part.type !== 'formula' || !part.latex) continue;
    if (completeFormulaForWord(part.latex)) {
      out.push(part);
      continue;
    }
    const text = String(part.latex).trim();
    if (!text) continue;
    const last = out.at(-1);
    if (last?.type === 'prose') last.text = (last.text + ' ' + text).trim();
    else out.push({ type: 'prose', text });
  }
  return out;
}
function formulaDocumentParts(record, prose, items) {
  const stored = Array.isArray(record.documentParts)
    ? normalizeStoredDocumentParts(record.documentParts)
    : [];
  return stored.length ? stored : legacyFormulaDocumentParts(prose, items);
}
function formulaReviewIsFormatOnly(reason) {
  const value = String(reason || '');
  return (
    /(?:算子|函数|LaTeX|排版).{0,14}(?:格式|写法|样式)|(?:格式|写法|样式).{0,14}(?:算子|函数|LaTeX|排版)|(?:\\?exp|\\?ln|\\?log).{0,14}(?:格式|写法|样式)/i.test(
      value,
    ) &&
    !/(变量|上下标|大小写|条件项|求和边界|分式|括号|等式方向|数字|系数|指数位置|缺失|遗漏|多出|颠倒|错识|星号|帽子|波浪|希腊字母)/.test(
      value,
    )
  );
}
function renderFormulaDocumentFlow(render, parts) {
  for (const item of parts) {
    if (item.type === 'prose') {
      const part = document.createElement('section');
      part.className = 'formula-part formula-prose';
      const head = document.createElement('div');
      head.className = 'formula-part-head';
      const title = document.createElement('span');
      title.textContent = trUI('Original text', '正文原文');
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'formula-part-copy';
      copy.textContent = trUI('Copy passage', '复制本段');
      copy.addEventListener('click', (e) => {
        e.stopPropagation();
        copyLatex(copy, item.text);
      });
      head.append(title, copy);
      const body = document.createElement('div');
      body.className = 'formula-prose-text';
      renderDocumentProseContent(body, item.text);
      part.append(head, body);
      render.appendChild(part);
      continue;
    }
    if (item.type !== 'formula' || !item.latex) continue;
    const part = document.createElement('section');
    part.className = 'formula-part formula-item';
    const head = document.createElement('div');
    head.className = 'formula-part-head';
    const label = document.createElement('span');
    label.textContent = item.label
      ? trUI('Equation (', '公式（') + item.label + '）'
      : trUI('Unnumbered equation', '未编号公式');
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'formula-part-copy';
    copy.textContent = trUI('Copy LaTeX', '复制 LaTeX');
    copy.addEventListener('click', (e) => {
      e.stopPropagation();
      copyLatex(copy, item.latex);
    });
    head.append(label, copy);
    part.append(head, renderMathNode(item.latex, true));
    render.appendChild(part);
  }
}
function formulaPendingText() {
  if (!formulaPending) return '';
  if (formulaPending.state === 'failed')
    return (
      formulaPending.message ||
      trUI(
        'Could not read this equation. Select the full equation again.',
        '未能提取公式，请重新圈选完整公式。',
      )
    );
  return trUI('Extracting equation…', '正在提取公式…');
}
function setFormulaPending(state, detail = {}) {
  clearInterval(formulaPendingTimer);
  formulaPendingTimer = 0;
  formulaPending = {
    state,
    startedAt: detail.startedAt || formulaPending?.startedAt || Date.now(),
    requestId: detail.requestId || formulaPending?.requestId || '',
    page: Number.isInteger(detail.page) ? detail.page : (formulaPending?.page ?? pageNo),
    message: detail.message || '',
  };
  renderFormulaList();
  switchPanel('formulas');
  if (state === 'running')
    formulaPendingTimer = setInterval(() => {
      const node = els.formulaList?.querySelector('[data-formula-progress] .formula-progress-detail');
      if (node) node.textContent = formulaPendingText();
    }, 1000);
}
function clearFormulaPending() {
  clearInterval(formulaPendingTimer);
  formulaPendingTimer = 0;
  formulaPending = null;
}
function appendFormulaPendingCard() {
  if (!formulaPending) return;
  const card = document.createElement('div');
  card.className = 'note-card formula-progress-card' + (formulaPending.state === 'failed' ? ' failed' : '');
  card.dataset.formulaProgress = '1';
  const head = document.createElement('div');
  head.className = 'formula-progress-head';
  const orb = document.createElement('span');
  orb.className = 'formula-progress-orb';
  const title = document.createElement('span');
  title.textContent =
    formulaPending.state === 'failed'
      ? trUI('Extraction failed', '未能提取公式')
      : trUI('Extracting equation', '正在提取公式');
  const detail = document.createElement('div');
  detail.className = 'formula-progress-detail';
  detail.textContent = formulaPendingText();
  head.append(orb, title);
  card.append(head, detail);
  els.formulaList.appendChild(card);
}
const readerAssetLoads = new Map();
function loadReaderAsset(name, url, ready) {
  if (ready()) return Promise.resolve();
  if (readerAssetLoads.has(name)) return readerAssetLoads.get(name);
  const pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let timer;
    const finish = (error) => {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (error) {
        script.remove();
        readerAssetLoads.delete(name);
        reject(
          new Error(
            trUI('The reader component could not load. Try again.', '阅读组件暂时未加载，请稍后重试。'),
          ),
        );
      } else resolve();
    };
    script.src = url;
    script.async = true;
    script.onload = () => finish(!ready());
    script.onerror = () => finish(true);
    timer = setTimeout(() => finish(true), 30000);
    document.head.appendChild(script);
  });
  readerAssetLoads.set(name, pending);
  return pending;
}
async function loadReaderMathJax() {
  await loadReaderAsset(
    'math',
    './vendor/mathjax/es5/tex-svg-full.js',
    () => !!window.MathJax?.typesetPromise,
  );
  await window.MathJax.startup?.promise;
}
const nativeFormulaRenders = new Map();
function nativeFormulaDisplaySource(source, mode) {
  const value = String(source || '');
  if (mode === 'single' && !/^\s*(?:\\\[|\$\$)/.test(value)) return '\\[' + value + '\\]';
  return value;
}
function safeFormulaMarkup(value) {
  const parsed = new DOMParser().parseFromString(String(value || ''), 'text/html'),
    tags = new Set(
      'div span p br a h1 h2 h3 h4 h5 h6 ul ol li code pre blockquote strong em b i sub sup table thead tbody tr th td svg g path defs use text tspan rect line polyline polygon circle ellipse math mrow mi mn mo mfrac msqrt mroot msub msup msubsup mtable mtr mtd semantics annotation mtext mstyle mspace mfenced mover munder munderover mmultiscripts mprescripts none menclose mjx-container'.split(
        ' ',
      ),
    ),
    attrs = new Set(
      'class id style xmlns xmlns:xlink viewbox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform fill stroke stroke-width stroke-linecap stroke-linejoin fill-rule opacity role aria-hidden focusable preserveaspectratio href xlink:href colspan rowspan display mathvariant'.split(
        ' ',
      ),
    ),
    styles = new Set(
      'vertical-align width height min-width max-width min-height max-height display margin-left margin-right margin-top margin-bottom font-size font-family font-weight line-height white-space text-align color'.split(
        ' ',
      ),
    );
  for (const el of [...parsed.body.querySelectorAll('*')]) {
    if (!tags.has(el.localName.toLowerCase())) {
      if (
        /^(script|style|iframe|object|embed|form|input|button|textarea|select|option|link|meta|base|audio|video|foreignobject|animate|set|annotation-xml|latex|mjx-assistive-mml)$/i.test(
          el.localName,
        )
      )
        el.remove();
      else el.replaceWith(...el.childNodes);
      continue;
    }
    for (const a of [...el.attributes]) {
      const name = a.name.toLowerCase(),
        v = String(a.value);
      if (
        !attrs.has(name) ||
        ((name === 'href' || name === 'xlink:href') && !/^#[A-Za-z0-9_.:-]+$/.test(v))
      ) {
        el.removeAttribute(a.name);
        continue;
      }
      if ((name === 'fill' || name === 'stroke') && /url/i.test(v) && !/^url\(#[A-Za-z0-9_.:-]+\)$/.test(v)) {
        el.removeAttribute(a.name);
        continue;
      }
      if (name === 'style') {
        const safe = v
          .split(';')
          .filter((part) => {
            const at = part.indexOf(':');
            return (
              at > 0 &&
              styles.has(part.slice(0, at).trim().toLowerCase()) &&
              /^[A-Za-z0-9#.%(), +:/-]+$/.test(part.slice(at + 1)) &&
              !/url|expression|javascript|behavior/i.test(part)
            );
          })
          .join(';');
        el.setAttribute('style', safe);
      }
    }
  }
  const wrap = document.createElement('div');
  for (const child of [...parsed.body.childNodes]) wrap.appendChild(document.importNode(child, true));
  return wrap;
}
function appendSafeNativeFormulaHtml(node, value) {
  if (!value) return false;
  const wrap = safeFormulaMarkup(value);
  if (!wrap.querySelector('svg,math,mjx-container') && !wrap.textContent.trim()) return false;
  node.className = 'formula-render formula-native-source formula-native-html';
  node.replaceChildren(wrap);
  return true;
}
async function renderNativeFormula(node, source, mode, nativeHtml = '') {
  clearNativeFormulaScrollCues(node);
  if (appendSafeNativeFormulaHtml(node, nativeHtml)) {
    scheduleNativeFormulaScrollCue(node);
    return true;
  }
  node.className = 'formula-render formula-native-source';
  node.textContent = nativeFormulaDisplaySource(source, mode);
  const textOnly =
    mode === 'document' &&
    !/\\(?:begin|frac|sum|prod|int|sqrt|exp|hat|bar|left|right)\b/.test(String(source || ''));
  try {
    await loadReaderMathJax();
    if (!window.MathJax?.typesetPromise) throw new Error('formula renderer unavailable');
    window.MathJax.typesetClear?.([node]);
    await window.MathJax.typesetPromise([node]);
    const rendered = !!node.querySelector('mjx-container') || (textOnly && !!node.textContent.trim());
    scheduleNativeFormulaScrollCue(node);
    return rendered;
  } catch (_e) {
    node.className = 'formula-render formula-native-source formula-native-fallback';
    node.textContent = String(source || '');
    scheduleNativeFormulaScrollCue(node);
    return textOnly && !!node.textContent.trim();
  }
}
const formulaLatexForbidden =
  /\\(?:(?:immediate\s*)?write|openout|closeout|read|input|include|includeonly|usepackage|documentclass|begin\s*\{document\}|end\s*\{document\}|catcode|csname|endcsname|newcommand|renewcommand|providecommand|def|edef|gdef|xdef|special|includegraphics|href|url|htmlClass|htmlId|htmlStyle|htmlData|pdfliteral|pdfobj|pdfxform|pdfrefxform|directlua|write18|shellescape)\b/i;
function validatePastedLatex(value) {
  const latex = formulaExportLatex(value);
  if (!latex) return { ok: false, message: trUI('Paste LaTeX first.', '请先粘贴 LaTeX 源码。'), latex: '' };
  if (latex.length > 12000)
    return {
      ok: false,
      message: trUI(
        'Split this long expression into shorter equations.',
        '这段 LaTeX 过长，请拆成多条公式。',
      ),
      latex,
    };
  if (
    [...latex].some(
      (char) => char === '\0' || (char.codePointAt(0) >= 0xe000 && char.codePointAt(0) <= 0xf8ff),
    )
  )
    return {
      ok: false,
      message: trUI('The source contains unsupported characters.', '源码包含无法处理的字符。'),
      latex,
    };
  if (/[\u3400-\u9fff]/.test(latex))
    return {
      ok: false,
      message: trUI('Paste only LaTeX without surrounding prose.', '请只粘贴 LaTeX 源码，不要混入正文说明。'),
      latex,
    };
  if (formulaLatexForbidden.test(latex))
    return { ok: false, message: trUI('Unsupported LaTeX command.', '源码包含不支持的命令。'), latex };
  const stack = [],
    pairs = { '}': '{', ']': '[', ')': '(' };
  for (let index = 0; index < latex.length; index++) {
    const char = latex[index];
    if (char === '\\') {
      index++;
      continue;
    }
    if ('{[('.includes(char)) stack.push(char);
    else if ('}])'.includes(char) && (!stack.length || stack.pop() !== pairs[char]))
      return {
        ok: false,
        message: trUI('Check for unmatched braces.', '括号不完整，请检查粘贴的源码。'),
        latex,
      };
  }
  if (stack.length || /\\\s*$/.test(latex))
    return {
      ok: false,
      message: trUI(
        'Check the final command and matching brackets.',
        '括号或末尾命令不完整，请检查粘贴的源码。',
      ),
      latex,
    };
  return {
    ok: true,
    message: trUI('Preview ready. Save to Equations.', '预览正常，可保存到公式记录。'),
    latex,
  };
}
async function renderLatexEditorPreview(input, preview, status) {
  const result = validatePastedLatex(input?.value || '');
  status.classList.remove('error', 'success');
  if (!result.ok) {
    preview.className = 'formula-native-editor-preview formula-paste-preview formula-native-fallback';
    preview.textContent = result.latex || trUI('Paste LaTeX to preview', '粘贴后将在这里预览');
    status.textContent = result.message;
    if (result.latex) status.classList.add('error');
    return result;
  }
  const rendered = await renderNativeFormula(preview, result.latex, 'single', '');
  preview.classList.add('formula-native-editor-preview', 'formula-paste-preview');
  if (!rendered) {
    status.textContent = trUI(
      'Check the LaTeX and try again.',
      '这段源码暂时无法形成标准公式，请检查后再试。',
    );
    status.classList.add('error');
    return { ...result, ok: false };
  }
  status.textContent = result.message;
  status.classList.add('success');
  return result;
}
function openNativeFormulaEditor(_card, record, _render) {
  setFormulaPasteEditor(true, record);
}
function formulaExportLatex(value) {
  let text = String(value || '').trim();
  for (const [left, right] of [
    ['\\[', '\\]'],
    ['$$', '$$'],
    ['\\(', '\\)'],
  ])
    if (text.startsWith(left) && text.endsWith(right)) {
      text = text.slice(left.length, -right.length).trim();
      break;
    }
  return text;
}
function equationLabelSafe(value) {
  const match = String(value || '').match(/(?:公式|模型|方程)?\s*[（(]?\s*([0-9]{1,3}[A-Za-z]?)\s*[)）]?/i);
  return match ? match[1] : '';
}
function formulaWordParts(value, fallbackLabel = '') {
  let latex = formulaExportLatex(normalizeMathTokenEscapes(value)),
    label = equationLabelSafe(fallbackLabel);
  latex = latex.replace(/\\tag\*?\s*\{\s*([0-9]{1,3}[A-Za-z]?)\s*\}/gi, (_m, found) => {
    if (!label) label = equationLabelSafe(found);
    return '';
  });
  latex = latex.replace(
    /\\label\s*\{\s*(?:eq(?:uation)?[:._-]?)?([0-9]{1,3}[A-Za-z]?)\s*\}/gi,
    (_m, found) => {
      if (!label) label = equationLabelSafe(found);
      return '';
    },
  );
  return { latex: latex.replace(/\s{2,}/g, ' ').trim(), label };
}
function formulaRecordApproved(record) {
  return !!record?.nativeEdited || record?.followupReady === true;
}
function formulaRecordTop(record) {
  const part = (record?.pages || []).find((item) => item.page === record.page) || record,
    rect = (part?.rects || [])[0];
  return Number.isFinite(Number(rect?.y)) ? Number(rect.y) : 0;
}
function documentParagraphs(value) {
  return String(value || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .map((text) => text.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
}
function appendRecordProse(blocks, text, type = 'prose') {
  for (const value of documentParagraphs(text)) blocks.push({ type, text: value });
}
function balancedFormulaText(value) {
  const text = String(value || '');
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      if (i === text.length - 1) return false;
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}' && --depth < 0) return false;
  }
  return depth === 0;
}
function completeFormulaForWord(value) {
  return completeInlineFormulaForWord(value);
}
function formulaWordHasContent(value) {
  return !!String(value || '')
    .replace(/\\(?:\[|\]|\(|\))/g, '')
    .replace(/\$\$/g, '')
    .replace(/[{}\s,.;:，。；：]+/g, '')
    .trim();
}
function completeInlineFormulaForWord(value) {
  const tex = formulaExportLatex(value);
  return !!tex && balancedFormulaText(tex) && formulaWordHasContent(tex);
}
function formulaWordReliablePlainText(value) {
  const latex = formulaExportLatex(value);
  if (!latex || !balancedFormulaText(latex)) return '';
  const text = String(unicodeMathProse(latex) || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.includes('\\') || /原式|请查看正文|待核对/.test(text)) return '';
  return text;
}
function appendUnresolvedFormula(blocks, value) {
  if (formulaWordHasContent(value)) blocks.push({ type: 'unresolved' });
}
function appendRichTextRun(runs, value) {
  const text = String(value || '').replace(/[ \t]+/g, ' ');
  if (!text) return;
  const last = runs.at(-1);
  if (last?.type === 'text') last.text += text;
  else runs.push({ type: 'text', text });
}
function flushRichProseBlock(blocks, runs) {
  if (!runs.length) return;
  const clean = [];
  for (const run of runs) {
    if (run.type === 'text') {
      const text = String(run.text || '');
      if (text) appendRichTextRun(clean, text);
    } else if (run.type === 'inline_formula' && run.latex) clean.push(run);
  }
  if (
    clean.some((run) => run.type === 'inline_formula') ||
    clean.some((run) => String(run.text || '').trim())
  )
    blocks.push({ type: 'rich_prose', runs: clean });
  runs.length = 0;
}
function appendRichTextWithParagraphs(blocks, runs, value) {
  for (const piece of String(value || '')
    .replace(/\r\n?/g, '\n')
    .split(/(\n+)/)) {
    if (!piece) continue;
    if (/^\n+$/.test(piece)) {
      flushRichProseBlock(blocks, runs);
      continue;
    }
    appendRichTextRun(runs, piece);
  }
}
function appendRichProseSource(blocks, value, tokens = mathSegments(value, false)) {
  if (!tokens.some((token) => token.type !== 'text')) {
    appendRecordProse(blocks, value);
    return;
  }
  const runs = [];
  for (const token of tokens) {
    if (token.type === 'text') {
      appendRichTextWithParagraphs(blocks, runs, token.value);
      continue;
    }
    const parts = formulaWordParts(token.value),
      latex = parts.latex;
    if (token.type === 'inline' && completeInlineFormulaForWord(latex)) {
      runs.push({ type: 'inline_formula', latex });
      continue;
    }
    flushRichProseBlock(blocks, runs);
    if (completeFormulaForWord(latex)) blocks.push({ type: 'formula', latex, label: parts.label });
    else appendUnresolvedFormula(blocks, latex);
  }
  flushRichProseBlock(blocks, runs);
}
function formulaRecordMathSegments(value) {
  return mathSegments(value, false, true).flatMap((token) => {
    if (token.type !== 'text') return [token];
    const wrapped = token.value.replace(
      /\\left\s*(?:\\[{}]|[()[\]{}|.]|\\[A-Za-z]+)\s*\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}[\s\S]*?\\end\{\1\}\s*\\right\s*(?:\\[{}]|[()[\]{}|.]|\\[A-Za-z]+)|\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}[\s\S]*?\\end\{\2\}/g,
      (whole) => '\\[' + whole + '\\]',
    );
    return wrapped === token.value ? [token] : mathSegments(wrapped, false);
  });
}
function formulaRecordWordBlocks(record) {
  if (!record) return [];
  const blocks = [],
    native = !!record.nativeSource,
    rawItems = (record.formulaItems || []).filter((item) => item?.latex),
    prose = String(record.proseText || '');
  if (native && record.nativeMode === 'single') {
    const parts = formulaWordParts(record.nativeLatex || record.nativeSource, record.nativeLabel),
      latex = parts.latex;
    if (
      record.pastedLatex || record.userReplacedLatex
        ? completeInlineFormulaForWord(latex)
        : completeFormulaForWord(latex)
    )
      return [{ type: 'formula', latex, label: parts.label }];
    appendUnresolvedFormula(blocks, latex);
    return blocks;
  }
  const structured = formulaDocumentParts(record, prose, rawItems);
  if (structured.length) {
    for (const part of structured) {
      if (part.type === 'prose')
        appendRichProseSource(blocks, part.text, formulaRecordMathSegments(part.text));
      else if (part.type === 'formula' && part.latex) {
        const parts = formulaWordParts(part.latex, part.label),
          latex = parts.latex;
        if (completeFormulaForWord(latex)) blocks.push({ type: 'formula', latex, label: parts.label });
        else appendUnresolvedFormula(blocks, latex);
      }
    }
    return blocks;
  }
  if (native) {
    const runs = [];
    for (const token of formulaRecordMathSegments(record.nativeSource)) {
      if (token.type === 'text') {
        appendRichTextWithParagraphs(blocks, runs, token.value);
        continue;
      }
      const parts = formulaWordParts(token.value),
        latex = parts.latex;
      if (token.type === 'inline') {
        if (completeInlineFormulaForWord(latex)) runs.push({ type: 'inline_formula', latex });
        else {
          flushRichProseBlock(blocks, runs);
          appendUnresolvedFormula(blocks, latex);
        }
        continue;
      }
      flushRichProseBlock(blocks, runs);
      if (completeFormulaForWord(latex))
        blocks.push({
          type: 'formula',
          latex,
          label:
            parts.label ||
            (!blocks.some((item) => item.type === 'formula') ? equationLabelSafe(record.nativeLabel) : ''),
        });
      else appendUnresolvedFormula(blocks, latex);
    }
    flushRichProseBlock(blocks, runs);
    return blocks;
  }
  if (rawItems.length) {
    for (const item of rawItems) {
      const parts = formulaWordParts(item.latex, item.label),
        latex = parts.latex;
      if (completeFormulaForWord(latex)) blocks.push({ type: 'formula', latex, label: parts.label });
      else appendUnresolvedFormula(blocks, latex);
    }
    if (prose) {
      const prefix = [];
      appendRichProseSource(prefix, prose, formulaRecordMathSegments(prose));
      blocks.unshift(...prefix);
    }
    return blocks;
  }
  const parts = formulaWordParts(record.contentLatex || record.latex),
    latex = parts.latex;
  if (latex) {
    if (completeFormulaForWord(latex)) blocks.push({ type: 'formula', latex, label: parts.label });
    else appendUnresolvedFormula(blocks, latex);
  }
  return blocks;
}
function formulaRecordFallbackText(record) {
  const values = [
    record?.nativeSource,
    record?.contentLatex,
    record?.latex,
    ...(record?.formulaItems || []).map((item) => item?.latex),
    record?.proseText,
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  return [...new Set(values)].join('\n\n').slice(0, 30000);
}
function formulaRecordWordRecord(record, fallbackImage = '') {
  const rawBlocks = formulaRecordWordBlocks(record),
    unresolved = rawBlocks.some((block) => block.type === 'unresolved');
  let blocks;
  if (unresolved) {
    const text = formulaRecordFallbackText(record);
    blocks = fallbackImage
      ? [{ type: 'formula_image', image_data: fallbackImage }]
      : text
        ? [{ type: 'formula_text', text }]
        : [];
  } else blocks = rawBlocks;
  return {
    page: Number(record.page) || 0,
    top: formulaRecordTop(record),
    source: record.pastedLatex ? 'pasted_latex' : record.uploadedImage ? 'uploaded_image' : 'document',
    title: record.pastedLatex
      ? trUI('Pasted LaTeX · Equations', '粘贴 LaTeX · 公式记录')
      : record.uploadedImage
        ? record.pastedImage
          ? trUI('Pasted image · Equations', '粘贴图片 · 公式记录')
          : trUI('Uploaded image · Equations', '上传图片 · 公式记录')
        : (Number(record.page) ? trUI('p. ', '第 ') + record.page + trUI(' · ', ' 页 · ') : '') +
          trUI('Saved equations', '公式记录'),
    blocks,
  };
}
function formulaRecordExportItems(record) {
  const page = Number(record?.page) || 0,
    top = formulaRecordTop(record);
  return formulaRecordWordBlocks(record)
    .filter((block) => block.type === 'formula')
    .map((block, index) => ({
      latex: block.latex,
      label: block.label || '',
      page,
      top: top + index / 10000,
    }));
}
function formulaRecordExportable(record) {
  return formulaRecordWordRecord(record).blocks.length > 0;
}
function selectedFormulaRecords() {
  const selectedIds = new Set(formulaBatchSelection);
  return formulaRecords.filter((record) => selectedIds.has(record.id) && formulaRecordExportable(record));
}
function selectedFormulaItems() {
  return selectedFormulaRecords()
    .flatMap(formulaRecordExportItems)
    .sort((a, b) => a.page - b.page || a.top - b.top);
}
function selectedFormulaWordRecords() {
  return selectedFormulaRecords()
    .map(formulaRecordWordRecord)
    .sort((a, b) => a.page - b.page || a.top - b.top);
}
function recordWordCounts(records) {
  const blocks = (records || []).flatMap((record) => record.blocks || []),
    inline = blocks
      .filter((block) => block.type === 'rich_prose')
      .flatMap((block) => block.runs || [])
      .filter((run) => run.type === 'inline_formula').length,
    formulaBlocks = new Set(['formula', 'formula_image', 'formula_text']);
  return {
    records: (records || []).length,
    formulas: blocks.filter((block) => formulaBlocks.has(block.type)).length + inline,
    prose: blocks.filter((block) => !formulaBlocks.has(block.type)).length,
  };
}
function updateFormulaBatchBar() {
  for (const id of [...formulaBatchSelection])
    if (!formulaRecords.some((record) => record.id === id && formulaRecordExportable(record)))
      formulaBatchSelection.delete(id);
  const records = selectedFormulaRecords(),
    counts = recordWordCounts(records.map(formulaRecordWordRecord)),
    copyCount = selectedFormulaItems().length,
    count = records.length;
  els.formulaBatchBar.hidden = !formulaBatchMode;
  els.formulaBatchToggle.setAttribute('aria-pressed', String(formulaBatchMode));
  els.formulaBatchToggle.textContent = formulaBatchMode
    ? trUI('Done', '退出导出')
    : trUI('Export to Word', '导出 Word');
  els.formulaBatchCount.textContent =
    trUI('Selected ', '已选 ') +
    count +
    trUI('  records · ', ' 张 · ') +
    counts.formulas +
    trUI(' equations', ' 条公式') +
    (counts.prose ? ' · ' + counts.prose + trUI('  text blocks', ' 段正文') : '');
  els.formulaBatchCopy.disabled = !copyCount || formulaWordExporting || recordWordExporting;
  els.formulaBatchWord.disabled = !count || count > 30 || formulaWordExporting || recordWordExporting;
  els.formulaBatchAll.textContent = formulaRecords
    .filter(formulaRecordExportable)
    .every((record) => formulaBatchSelection.has(record.id))
    ? trUI('Deselect all', '取消全选')
    : trUI('Select all', '全选');
  if (count > 30) els.formulaBatchCount.textContent += trUI('  · Export in batches', ' · 请分批导出');
}
function setFormulaBatchMode(enabled) {
  formulaBatchMode = !!enabled && formulaRecords.some(formulaRecordExportable);
  if (!formulaBatchMode) {
    formulaBatchSelection.clear();
    setFormulaBatchExportStatus();
  }
  renderFormulaList();
}
async function copyFormulaItems(items, button = null) {
  const text = (items || []).map((item) => '\\[\n' + item.latex + '\n\\]').join('\n\n');
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      const old = button.textContent;
      button.textContent = trUI('Copied', '已复制');
      setTimeout(() => (button.textContent = old), 1300);
    }
    showError(
      trUI('Copied ', '已按正文顺序复制 ') +
        items.length +
        trUI('  LaTeX expressions in document order.', ' 条 LaTeX。'),
      'success',
    );
  } catch (_e) {
    showError(trUI('Copy failed. Try again.', '复制失败，请重试。'), 'error');
  }
}
let readerWordDownloadUrl = '';
function offerReaderWordDownload(blob, filename) {
  const downloadKind = blob.type === 'application/pdf' ? 'PDF' : 'Word';
  if (readerWordDownloadUrl) URL.revokeObjectURL(readerWordDownloadUrl);
  readerWordDownloadUrl = URL.createObjectURL(blob);
  let bar = $('readerworddownloadready');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'readerworddownloadready';
    bar.className = 'word-download-ready';
    bar.innerHTML = trUI(
      '<span>Word file ready. If the download did not start, use the button on the right.</span><a>Download Word</a><button type="button" aria-label="Dismiss download">×</button>',
      '<span>Word 已生成。若未自动下载，请点击右侧按钮。</span><a>下载 Word</a><button type="button" aria-label="关闭下载提示">×</button>',
    );
    document.body.appendChild(bar);
    bar.querySelector('button').onclick = () => {
      bar.hidden = true;
      if (readerWordDownloadUrl) {
        URL.revokeObjectURL(readerWordDownloadUrl);
        readerWordDownloadUrl = '';
      }
    };
  }
  bar.querySelector('span').textContent =
    downloadKind +
    trUI('  ready. Use the button if the download did not start.', ' 已生成。若未自动下载，请点击右侧按钮。');
  bar.querySelector('a').textContent = trUI('Download ', '下载 ') + downloadKind;
  const link = bar.querySelector('a');
  link.href = readerWordDownloadUrl;
  link.download = filename;
  bar.hidden = false;
  link.click();
  clearTimeout(bar.dismiss);
  bar.dismiss = setTimeout(() => {
    bar.hidden = true;
  }, 4000);
  return readerWordDownloadUrl;
}
function formulaCanvasJpegData(canvas) {
  if (!canvas?.width || !canvas?.height) return '';
  let quality = 0.94,
    data = canvas.toDataURL('image/jpeg', quality);
  while (data.length > 760000 && quality > 0.58) {
    quality -= 0.08;
    data = canvas.toDataURL('image/jpeg', quality);
  }
  return data.length <= 900000 ? data : '';
}
async function formulaImageElement(source) {
  return await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = source;
  });
}
async function normalizeFormulaFallbackImage(source) {
  if (!/^data:image\/(?:png|jpeg);base64,/i.test(String(source || ''))) return '';
  try {
    const image = await formulaImageElement(source),
      scale = Math.min(1, 1900 / Math.max(1, image.naturalWidth), 1700 / Math.max(1, image.naturalHeight)),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = formulaCanvasJpegData(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return data;
  } catch (_e) {
    return '';
  }
}
async function formulaRecordPdfFallbackImage(record) {
  if (!pdf || record?.uploadedImage || (record?.endPage || record?.page) !== record?.page) return '';
  const box = formulaTargetBox(record);
  if (!box) return '';
  let canvas, out;
  try {
    const page = await pdf.getPage(record.page),
      base = page.getViewport({ scale: 1 }),
      scale = Math.min(4.2, Math.max(3, 2500 / Math.max(1, base.width))),
      viewport = page.getViewport({ scale });
    canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await readerDeadline(
      page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise,
      20000,
      trUI('Rendering the equation timed out. Try again.', '公式原图生成时间过长，请稍后重试。'),
    );
    const padX = 8 / Math.max(1, base.width),
      padY = 8 / Math.max(1, base.height),
      left = Math.max(0, box.x - padX),
      top = Math.max(0, box.y - padY),
      right = Math.min(1, box.x + box.w + padX),
      bottom = Math.min(1, box.y + box.h + padY),
      sx = Math.floor(left * canvas.width),
      sy = Math.floor(top * canvas.height),
      sw = Math.max(1, Math.ceil((right - left) * canvas.width)),
      sh = Math.max(1, Math.ceil((bottom - top) * canvas.height)),
      fit = Math.min(1, 1900 / sw, 1700 / sh);
    out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * fit));
    out.height = Math.max(1, Math.round(sh * fit));
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    return formulaCanvasJpegData(out);
  } catch (_e) {
    return '';
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (out) {
      out.width = 0;
      out.height = 0;
    }
  }
}
async function formulaRecordRenderedFallbackImage(record) {
  const source = String(record?.nativeSource || record?.contentLatex || record?.latex || '').trim();
  if (!source) return '';
  const node = document.createElement('div');
  try {
    const rendered = await renderNativeFormula(
      node,
      source,
      record?.nativeMode || 'single',
      record?.nativeHtml || '',
    );
    if (!rendered) return '';
    const svg = node.querySelector('svg');
    if (!svg) return '';
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const markup = new XMLSerializer().serializeToString(clone),
      url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
    try {
      const image = await formulaImageElement(url),
        width = Math.max(80, Math.min(1900, image.naturalWidth || 1200)),
        height = Math.max(40, Math.min(1700, image.naturalHeight || Math.round(width * 0.35))),
        canvas = document.createElement('canvas');
      canvas.width = width + 32;
      canvas.height = height + 24;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 16, 12, width, height);
      const data = formulaCanvasJpegData(canvas);
      canvas.width = 0;
      canvas.height = 0;
      return data;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (_e) {
    return '';
  }
}
async function formulaRecordFallbackImage(record) {
  const cached = await normalizeFormulaFallbackImage(formulaSourceImages.get(record?.id) || '');
  if (cached) return cached;
  const original = await formulaRecordPdfFallbackImage(record);
  if (original) return original;
  return await formulaRecordRenderedFallbackImage(record);
}
async function prepareFormulaWordRecords(records) {
  const prepared = [];
  for (const record of records || []) {
    const unresolved = formulaRecordWordBlocks(record).some((block) => block.type === 'unresolved'),
      image = unresolved ? await formulaRecordFallbackImage(record) : '';
    prepared.push(formulaRecordWordRecord(record, image));
  }
  return prepared.sort((a, b) => a.page - b.page || a.top - b.top);
}
function setFormulaBatchExportStatus(message = '', tone = '') {
  const node = $('formulabatchexportstatus');
  if (!node) return;
  node.hidden = !message;
  node.textContent = message;
  node.className = 'formula-batch-export-status' + (tone ? ' ' + tone : '');
}
async function exportReaderRecordsWord(recordsInput, exportName = trUI('Reading notes', '阅读记录')) {
  if (recordWordExporting) return;
  const formulaExport =
    exportName === trUI('Saved equations', '公式记录') ||
    exportName === trUI('Revised equation', '更正后的公式');
  recordWordExporting = true;
  if (formulaExport) setFormulaBatchExportStatus(trUI('Creating Word file…', '正在生成 Word……'));
  updateFormulaBatchBar();
  updateTranslationBatchBar();
  setControls(!!pdf);
  showError(trUI('Preparing Word document…', '正在生成完整 Word 记录……'), 'busy');
  try {
    const records = await Promise.resolve(recordsInput);
    if (!records?.length) throw new Error(trUI('No entries to export', '没有可导出的记录'));
    if (records.length > 30)
      throw new Error(trUI('Select up to 30 entries at a time.', '一次最多导出 30 张记录，请分批选择。'));
    const sourceDocumentName = fileName || trUI('Reading notes', '阅读记录');
    const blob = recordsDocx(records);
    if (blob.size < 1000) throw new Error(trUI('Could not create Word document', 'Word 文件生成异常'));
    const stem =
        String(sourceDocumentName)
          .replace(/\.[^.]+$/, '')
          .replace(/[^0-9A-Za-z\u3400-\u9fff._\- ]+/g, '')
          .trim() || trUI('Paper', '论文'),
      suffix =
        String(exportName || trUI('Reading notes', '阅读记录'))
          .replace(/[^0-9A-Za-z\u3400-\u9fff._\- ]+/g, '')
          .trim() || trUI('Reading notes', '阅读记录');
    offerReaderWordDownload(blob, stem + '_' + suffix + '.docx');
    if (formulaExport)
      setFormulaBatchExportStatus(
        trUI(
          'Word file ready. Click Download Word if needed.',
          'Word 已生成；若未自动下载，请点击顶部“下载 Word”。',
        ),
        'success',
      );
    // The download bar already confirms success and provides a fallback link.
    hideStatus();
  } catch (error) {
    const message =
      error.message ||
      trUI('Could not export these records to Word. Try again.', 'Word 阅读记录暂时无法生成，请稍后重试。');
    if (formulaExport) setFormulaBatchExportStatus(message, 'error');
    showError(message, 'error');
  } finally {
    recordWordExporting = false;
    updateFormulaBatchBar();
    updateTranslationBatchBar();
    setControls(!!pdf);
  }
}
function setFormulaPasteEditor(open, record = null) {
  if (!els.formulaPasteEditor) return;
  const active = !!open,
    scroller = els.formulasPanel?.querySelector('.formula-notes-scroll'),
    scrollTop = scroller?.scrollTop || 0;
  formulaPasteTargetRecord = active && record ? record : null;
  els.formulaPasteEditor.hidden = !active;
  els.formulaPaste?.setAttribute('aria-expanded', String(active));
  if (active) {
    if (els.formulaPasteInput) els.formulaPasteInput.value = String(record?.nativeSource || '');
    if (els.formulaPasteTitle)
      els.formulaPasteTitle.textContent = record
        ? trUI('Replace LaTeX', '替换 LaTeX')
        : trUI('Paste LaTeX', '粘贴 LaTeX');
    if (els.formulaPasteHint)
      els.formulaPasteHint.textContent = record
        ? trUI('Paste revised LaTeX', '粘贴修复后的源码')
        : trUI('Local preview', '本地预览');
    if (els.formulaPasteSave)
      els.formulaPasteSave.textContent = record
        ? trUI('Save changes', '保存替换')
        : trUI('Save equation', '保存到公式记录');
    els.formulaPasteInput?.focus({ preventScroll: true });
    if (scroller) {
      scroller.scrollTop = scrollTop;
      requestAnimationFrame(() => (scroller.scrollTop = scrollTop));
    }
    renderLatexEditorPreview(els.formulaPasteInput, els.formulaPastePreview, els.formulaPasteStatus);
  } else {
    formulaPasteTargetRecord = null;
    if (els.formulaPasteInput) els.formulaPasteInput.value = '';
    if (els.formulaPasteTitle) els.formulaPasteTitle.textContent = trUI('Paste LaTeX', '粘贴 LaTeX');
    if (els.formulaPasteHint) els.formulaPasteHint.textContent = trUI('Local preview', '本地预览');
    if (els.formulaPasteSave) els.formulaPasteSave.textContent = trUI('Save equation', '保存到公式记录');
    if (els.formulaPastePreview) {
      els.formulaPastePreview.className = 'formula-native-editor-preview formula-paste-preview';
      els.formulaPastePreview.textContent = trUI('Paste LaTeX to preview', '粘贴后将在这里预览');
    }
    if (els.formulaPasteStatus) {
      els.formulaPasteStatus.className = 'formula-paste-status';
      els.formulaPasteStatus.textContent = trUI('Local preview. No API call.', '本地预览，不调用模型。');
    }
  }
}
async function savePastedLatexRecord() {
  const result = await renderLatexEditorPreview(
    els.formulaPasteInput,
    els.formulaPastePreview,
    els.formulaPasteStatus,
  );
  if (!result.ok) return;
  const target = formulaPasteTargetRecord;
  if (target) {
    if (!target.originalNativeSource) target.originalNativeSource = String(target.nativeSource || '');
    target.kind = 'formula';
    target.nativeMode = 'single';
    target.nativeSource = result.latex;
    target.nativeHtml = '';
    target.nativeText = result.latex;
    target.nativeLatex = result.latex;
    target.latex = result.latex;
    target.contentLatex = '';
    target.formulaItems = [];
    target.documentParts = [];
    target.nativeEdited = true;
    target.userReplacedLatex = true;
    target.followupReady = true;
    saveFormulaRecords();
    setFormulaPasteEditor(false);
    renderFormulaList();
    showError(trUI('LaTeX updated. Ready to export to Word.', 'LaTeX 已替换，可直接导出 Word。'), 'success');
    return;
  }
  const stamp = Date.now(),
    record = normalizeFormulaRecord({
      id: 'f-' + stamp.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      signature: 'pasted-latex|' + stamp + '|' + Math.random().toString(36).slice(2, 8),
      page: 0,
      endPage: 0,
      text: trUI('Paste LaTeX', '粘贴 LaTeX'),
      rawText: trUI('Paste LaTeX', '粘贴 LaTeX'),
      standaloneFormula: true,
      pastedLatex: true,
      sourceName: trUI('Paste LaTeX', '粘贴 LaTeX'),
      pages: [
        {
          page: 0,
          text: trUI('Paste LaTeX', '粘贴 LaTeX'),
          rawText: trUI('Paste LaTeX', '粘贴 LaTeX'),
          rects: [],
          quads: [],
          aiRects: [],
          aiQuads: [],
          omittedFootnotes: 0,
        },
      ],
      kind: 'formula',
      status: 'available',
      followupReady: true,
      latex: result.latex,
      contentLatex: '',
      proseText: '',
      formulaItems: [],
      documentParts: [],
      message: '',
      corrections: [],
      uncertain: [],
      nativeMode: 'single',
      nativeSource: result.latex,
      nativeText: result.latex,
      nativeLatex: result.latex,
      nativeHtml: '',
      nativeWarnings: [],
      nativeLabel: '',
      nativeEdited: true,
      createdAt: new Date().toISOString(),
    });
  formulaRecords.push(record);
  saveFormulaRecords();
  setFormulaPasteEditor(false);
  renderFormulaList();
  switchPanel('formulas');
  showError(
    trUI('Equation saved. Ready to export to Word.', 'LaTeX 已保存到公式记录，可直接导出 Word。'),
    'success',
  );
}
function appendFormulaWordButton(actions, record) {
  if (!formulaRecordExportable(record)) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = trUI('Export to Word', '导出 Word');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    exportReaderRecordsWord(prepareFormulaWordRecords([record]), trUI('Saved equations', '公式记录'));
  });
  actions.appendChild(button);
}
function saveFormulaGroundingRecord(target, data) {
  const latex = formulaExportLatex(data?.latex || '');
  if (!target || !latex) return null;
  const signature = formulaSignature(target),
    existing = formulaRecords.find(
      (record) => record.signature === signature && formulaRecordApproved(record),
    );
  if (existing) return existing;
  const snapshot = formulaTargetSnapshot(target),
    record = normalizeFormulaRecord({
      id: 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      signature,
      ...snapshot,
      kind: 'formula',
      status: 'available',
      followupReady: data?.followup_ready === true,
      latex,
      nativeMode: 'single',
      nativeSource: latex,
      nativeText: latex,
      nativeLatex: latex,
      nativeHtml: '',
      nativeWarnings: [],
      nativeLabel: String(data?.label || '').slice(0, 40),
      nativeEdited: false,
      message: '',
      corrections: [],
      uncertain: [],
      createdAt: new Date().toISOString(),
    });
  formulaRecords = formulaRecords.filter((item) => item.signature !== signature);
  formulaRecords.push(record);
  saveFormulaRecords();
  renderFormulaList();
  return record;
}
function renderFormulaList() {
  if (!els.formulaList) return;
  if (formulaDeletionLoading) {
    els.formulaList.replaceChildren();
    els.formulaCount.textContent = '0';
    return;
  }
  els.formulaList.replaceChildren();
  els.formulaCount.textContent = String(formulaRecords.length);
  els.formulaBatchToggle.disabled =
    asking || formulaWordExporting || !formulaRecords.some(formulaRecordExportable);
  appendFormulaPendingCard();
  if (!formulaRecords.length) {
    formulaBatchMode = false;
    formulaBatchSelection.clear();
    updateFormulaBatchBar();
    if (formulaPending) return;
    const empty = document.createElement('div');
    empty.className = 'notes-empty';
    empty.textContent = trUI(
      'No equations yet.\nClick Extract equation and draw a box around an equation in the paper.',
      '还没有公式记录。\n在论文中圈中公式后，点击“提取公式”。',
    );
    els.formulaList.appendChild(empty);
    return;
  }
  for (const record of formulaRecords.slice().reverse()) {
    const native = !!record.nativeSource,
      group = record.kind === 'group',
      mixed = record.kind === 'mixed' || group,
      content = mixed ? record.contentLatex : record.latex,
      prose = String(record.proseText || ''),
      rawItems = Array.isArray(record.formulaItems) ? record.formulaItems : [],
      items = rawItems.filter((x) => x && x.latex),
      documentParts = mixed ? formulaDocumentParts(record, prose, items) : [],
      structured = mixed && documentParts.length > 0,
      usable = native || (mixed ? structured || !!content : !!content),
      card = document.createElement('div');
    card.className = 'note-card formula-card';
    card.dataset.formula = record.id;
    card.innerHTML = trUI(
      '<small></small><div class="formula-render"></div><div class="formula-card-actions"></div><div class="formula-card-status" hidden></div><button class="note-del" type="button" aria-label="Delete equation"><svg class="record-delete-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Delete</span></button>',
      '<small></small><div class="formula-render"></div><div class="formula-card-actions"></div><div class="formula-card-status" hidden></div><button class="note-del" type="button" aria-label="删除公式记录"><svg class="record-delete-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>删除</span></button>',
    );
    const nativeName =
        native && record.nativeLabel
          ? trUI('Equation (', '公式（') + compactText(record.nativeLabel).slice(0, 24) + '）'
          : '',
      title =
        nativeName ||
        (group
          ? trUI('Equation group', '公式组')
          : mixed
            ? trUI('Text & math', '正文与公式')
            : trUI('Equations', '公式')),
      sourceName = compactText(record.sourceName || '').slice(0, 28);
    card.querySelector('small').textContent = record.pastedLatex
      ? trUI('Pasted LaTeX · ', '粘贴 LaTeX · ') + title
      : record.uploadedImage
        ? (record.pastedImage ? trUI('Pasted image', '粘贴图片') : trUI('Uploaded image', '上传图片')) +
          (sourceName ? ' · ' + sourceName : '') +
          ' · ' +
          title
        : trUI('p. ', '第 ') + record.page + trUI(' · ', ' 页 · ') + title;
    const render = card.querySelector('.formula-render'),
      status = card.querySelector('.formula-card-status'),
      actions = card.querySelector('.formula-card-actions');
    if (formulaBatchMode) {
      card.classList.add('batch-mode');
      const wrap = document.createElement('label'),
        check = document.createElement('input');
      wrap.className = 'formula-select-wrap';
      check.type = 'checkbox';
      check.disabled = !formulaRecordExportable(record);
      check.checked = formulaBatchSelection.has(record.id) && !check.disabled;
      check.setAttribute(
        'aria-label',
        trUI('Select equation on p. ', '选择第 ') + record.page + trUI('  ', ' 页公式'),
      );
      check.addEventListener('click', (e) => e.stopPropagation());
      check.addEventListener('change', (e) => {
        if (e.target.checked) formulaBatchSelection.add(record.id);
        else formulaBatchSelection.delete(record.id);
        card.classList.toggle('batch-selected', e.target.checked);
        updateFormulaBatchBar();
      });
      wrap.appendChild(check);
      card.prepend(wrap);
      card.classList.toggle('batch-selected', check.checked);
    }
    if (usable) {
      if (native) {
        const promise = renderNativeFormula(
          render,
          record.nativeSource,
          record.nativeMode,
          record.nativeHtml,
        );
        nativeFormulaRenders.set(record.id, promise);
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = trUI('Copy LaTeX', '复制 LaTeX');
        copy.addEventListener('click', (e) => {
          e.stopPropagation();
          copyLatex(copy, record.nativeSource);
        });
        actions.append(copy);
        appendFormulaWordButton(actions, record);
      } else if (mixed && structured) {
        renderFormulaDocumentFlow(render, documentParts);
        appendFormulaWordButton(actions, record);
      } else if (mixed) {
        render.className = 'formula-render formula-mixed-content';
        renderFormulaContent(render, content);
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = trUI('Copy LaTeX', '复制 LaTeX');
        copy.addEventListener('click', (e) => {
          e.stopPropagation();
          copyLatex(copy, content);
        });
        actions.appendChild(copy);
        appendFormulaWordButton(actions, record);
      } else {
        render.appendChild(renderMathNode(content, true));
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = trUI('Copy LaTeX', '复制 LaTeX');
        copy.addEventListener('click', (e) => {
          e.stopPropagation();
          copyLatex(copy, content);
        });
        actions.appendChild(copy);
        appendFormulaWordButton(actions, record);
      }
    } else {
      status.hidden = false;
      status.textContent = trUI(
        'Could not read this equation. Select the full equation again.',
        '未能提取公式，请重新圈选完整公式。',
      );
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = trUI('Extract again', '重新提取');
      retry.addEventListener('click', async (e) => {
        e.stopPropagation();
        await goToFormula(record);
        await extractFormula(targetFromFormulaRecord(record));
      });
      actions.appendChild(retry);
    }

    if (
      bilingualActive &&
      pdf &&
      !record.uploadedImage &&
      !record.standaloneFormula &&
      Number.isInteger(record.page) &&
      record.page >= 1 &&
      record.page <= pdf.numPages
    ) {
      const part = record.pages?.find((part) => part.page === record.page),
        rect = part?.rects?.[0];
      if (rect) {
        const adjust = document.createElement('button');
        adjust.type = 'button';
        adjust.className = 'formula-range-edit';
        adjust.textContent = trUI('Adjust area', '调整范围');
        adjust.disabled = asking;
        adjust.addEventListener('click', (event) => {
          event.stopPropagation();
          flowFormulaRegion(record.page, rect);
        });
        actions.appendChild(adjust);
      }
    }
    if (usable && formulaRecordWordBlocks(record).some((block) => block.type === 'unresolved')) {
      status.hidden = false;
      status.textContent = trUI(
        'You can still copy the LaTeX. Check the source before exporting.',
        'Word 将保留原图；LaTeX 仍可复制。',
      );
    }
    card.addEventListener('click', () => {
      if (formulaBatchMode && formulaRecordExportable(record)) {
        if (formulaBatchSelection.has(record.id)) formulaBatchSelection.delete(record.id);
        else formulaBatchSelection.add(record.id);
        renderFormulaList();
        return;
      }
      goToFormula(record);
    });
    card.querySelector('.note-del').addEventListener('click', async (e) => {
      e.stopPropagation();
      const button = e.currentTarget;
      if (
        asking ||
        !(await window.TopsightRecordDelete.confirm({
          time:
            new Intl.DateTimeFormat(trUI('en-US', 'zh-CN'), {
              timeZone: 'Asia/Shanghai',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              hourCycle: 'h23',
            }).format(new Date(record.createdAt)) + trUI(' (Beijing time)', '（北京时间）'),
          getOwner: () => readerUserId,
        }))
      )
        return;
      if (!formulaRecords.some((item) => item.id === record.id)) return;
      button.disabled = true;
      try {
        formulaBatchSelection.delete(record.id);
        formulaSourceImages.delete(record.id);
        formulaRecords = formulaRecords.filter((r) => r.id !== record.id);
        if (selected?.formulaFocusKey === record.id) clearSelection();
        saveFormulaRecords();
        renderFormulaList();
        showError(trUI('Local equation deleted.', '已删除本地公式记录。'), 'success');
      } catch (error) {
        showError(error.message || trUI('Could not delete. Try again.', '删除暂未完成，请重试。'), 'error');
      } finally {
        button.disabled = false;
      }
    });
    els.formulaList.appendChild(card);
  }
  updateFormulaBatchBar();
  setControls(!!pdf);
}
async function formulaImageDataUrl(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error(trUI('Choose a PNG, JPG or WebP image.', '请粘贴或选择 PNG、JPG、WebP 公式图片。'));
  if (file.size > 10 * 1024 * 1024)
    throw new Error(trUI('Use an image smaller than 10 MB.', '公式图片不能超过 10 MB。'));
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (_e) {
    throw new Error(
      trUI('Cannot read this image. Try another screenshot.', '这张图片暂时无法读取，请换一张截图。'),
    );
  }
  try {
    if (bitmap.width < 40 || bitmap.height < 18)
      throw new Error(trUI('Use a larger, sharper image.', '公式图片尺寸太小，请上传更清晰的截图。'));
    const maxWidth = 2200,
      maxHeight = 1700,
      scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = 0.94,
      data = canvas.toDataURL('image/jpeg', quality);
    while (data.length > 780000 && quality > 0.62) {
      quality -= 0.08;
      data = canvas.toDataURL('image/jpeg', quality);
    }
    if (data.length > 780000)
      throw new Error(
        trUI('Crop the image to the equation and try again.', '公式图片内容过大，请裁掉无关区域后重试。'),
      );
    canvas.width = 0;
    canvas.height = 0;
    return data;
  } finally {
    bitmap.close?.();
  }
}
async function uploadFormulaImage(file, { pasted = false } = {}) {
  if (!apiReady('formula')) return;
  if (asking) {
    showError(trUI('Wait for the current task to finish.', '上一项任务仍在处理中，请稍候。'), 'info');
    return;
  }
  const requestId =
      'formula-upload-' +
      (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2)),
    startedAt = Date.now(),
    sourceName = String(file?.name || trUI('Equation screenshot', '公式截图')).slice(0, 120);
  asking = true;
  els.formulaUpload.disabled = true;
  setFormulaPending('running', { requestId, page: 0, startedAt });
  showError(trUI('Reading equation…', '正在识别公式图片……'), 'busy');
  try {
    const image = await formulaImageDataUrl(file),
      controller = new AbortController(),
      res = await recognizeFormula({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_id: requestId,
          extract_mode: 'formula',
          formula_images: [image, image],
          formula_tiles: [],
          formula_text_hint: '',
        }),
        credentials: 'same-origin',
        signal: controller.signal,
      }),
      data = await res.json().catch(() => ({}));

    if (!res.ok || !data.ok)
      throw new Error(data.msg || trUI('Equation recognition unavailable', '公式图片识别暂时不可用'));
    if (data.formula_available === false || (!data.formula_native_source && !data.formula_latex)) {
      throw new Error(
        trUI(
          'No complete equation found. Crop the image and try again.',
          '没有识别到完整公式，请裁掉无关区域后重试。',
        ),
      );
    }
    const record = normalizeFormulaRecord({
      id: 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      requestId: requestId,
      signature: 'upload|' + Date.now() + '|' + Math.random().toString(36).slice(2, 8),
      page: 0,
      endPage: 0,
      text: sourceName,
      rawText: sourceName,
      uploadedImage: true,
      pastedImage: pasted,
      sourceName,
      pages: [
        {
          page: 0,
          text: sourceName,
          rawText: sourceName,
          rects: [],
          quads: [],
          aiRects: [],
          aiQuads: [],
          omittedFootnotes: 0,
        },
      ],
      kind: data.formula_kind || 'formula',
      status: 'available',
      followupReady: data.formula_followup_ready === true,
      latex: data.formula_latex || '',
      contentLatex: data.formula_content_latex || '',
      proseText: '',
      formulaItems: Array.isArray(data.formula_items) ? data.formula_items : [],
      documentParts: Array.isArray(data.formula_document_parts) ? data.formula_document_parts : [],
      message: '',
      corrections: [],
      uncertain: [],
      nativeMode: data.formula_native_mode || '',
      nativeSource: data.formula_native_source || '',
      nativeText: '',
      nativeLatex: data.formula_native_latex || '',
      nativeHtml: data.formula_native_html || '',
      nativeWarnings: [],
      nativeLabel: data.formula_native_label || '',
      createdAt: new Date().toISOString(),
    });
    formulaSourceImages.set(record.id, image);
    formulaRecords.push(record);
    if (!saveFormulaRecords()) {
      clearFormulaPending();
      renderFormulaList();
      switchPanel('formulas');
      throw new Error(
        trUI('Equation shown but not saved. Export it to Word first.', '公式已显示但未保存，请先导出 Word。'),
      );
    }
    clearFormulaPending();
    renderFormulaList();
    switchPanel('formulas');
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    if (record.nativeSource) {
      const rendered = await nativeFormulaRenders.get(record.id);
      if (!rendered) {
        record.status = 'review';
        saveFormulaRecords();
        renderFormulaList();
        throw new Error(
          trUI(
            'Cannot display this equation. Try a clearer image.',
            '公式暂时无法显示，请换一张更清晰的截图。',
          ),
        );
      }
    }

    showError(
      trUI(
        'Equation ready. Copy LaTeX or export to Word.',
        '公式图片已识别，可复制 LaTeX 或导出可编辑 Word。',
      ),
      'success',
    );
  } catch (error) {
    clearFormulaPending();
    renderFormulaList();
    showError(
      error.message || trUI('Image recognition failed. Try again.', '公式图片识别暂时不可用，请稍后重试。'),
      'error',
    );
  } finally {
    asking = false;
    els.formulaUpload.disabled = false;
    setControls(!!pdf);
    if (els.formulaUploadFile) els.formulaUploadFile.value = '';
  }
}
function chooseUploadedFormulaImage(event) {
  const file = event.target.files?.[0];
  if (file) uploadFormulaImage(file);
}
function clipboardFormulaImage(event) {
  const item = [...(event.clipboardData?.items || [])].find(
    (entry) => entry.kind === 'file' && ['image/png', 'image/jpeg', 'image/webp'].includes(entry.type),
  );
  const blob = item?.getAsFile();
  if (!blob) return null;
  const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1] || 'png',
    stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/T/, '_').replace(/\..*$/, '');
  return new File([blob], trUI('Clipboard-equation_', '剪贴板公式_') + stamp + '.' + extension, {
    type: blob.type,
    lastModified: Date.now(),
  });
}
function formulaPanelAcceptsImagePaste(event) {
  if (!els.formulaUpload || els.formulasPanel?.hidden) return false;
  const target = event?.target;
  if (target?.closest?.('textarea,input,[contenteditable="true"]')) return false;
  return true;
}
function pasteFormulaImage(event) {
  if (!formulaPanelAcceptsImagePaste(event)) return;
  const file = clipboardFormulaImage(event);
  if (!file) return;
  event.preventDefault();
  uploadFormulaImage(file, { pasted: true });
}
async function extractFormula(target = selected) {
  if (!pdf || !documentApproved) return;
  if (asking) {
    if (formulaPending) switchPanel('formulas');
    showError(trUI('Wait for the current task to finish.', '上一项任务仍在处理中，请稍候。'), 'info');
    return;
  }
  if (!target) {
    showError(trUI('Select an equation or a passage containing one.', '请先圈中公式，或含公式的正文。'));
    return;
  }
  if ((target.endPage || target.page) !== target.page) {
    showError(trUI('Extract equations from one page at a time.', '公式提取请先一次圈中一页内的内容。'));
    return;
  }
  const requestId =
      'formula-' +
      (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2)),
    requestDocKey = docKey,
    requestVersion = documentInteractionVersion,
    snapshot = formulaTargetSnapshot(target),
    startedAt = Date.now();
  asking = true;
  setControls(true);
  els.tools.classList.remove('show');
  setFormulaPending('running', { requestId, page: target.page, startedAt });
  showError(trUI('Extracting equation…', '正在提取公式……'), 'busy');
  const boxedMixed = mixedFormulaBoxSelection(target),
    mixedText = !target.boxFormula && mixedFormulaSelection(target),
    group = !boxedMixed && !mixedText && formulaGroupSelection(target),
    plainText = formulaTextOnlySelection(target) || formulaProseSingleSelection(target),
    extractMode = boxedMixed || mixedText ? 'mixed' : group ? 'group' : 'formula',
    requestMode = target.boxFormula ? 'mixed' : extractMode === 'group' ? 'mixed' : extractMode;
  let formulaImages =
      target.boxFormula && !plainText
        ? formulaBoxImagesForTarget(target)
        : plainText
          ? plainFormulaImagesForTarget(target)
          : extractMode === 'group'
            ? formulaGroupImagesForTarget(target)
            : extractMode === 'mixed'
              ? mixedFormulaImagesForTarget(target)
              : formulaImagesForTarget(target),
    formulaTiles = requestMode !== 'formula' && !plainText ? formulaTileImagesForTarget(target) : [];
  try {
    const highResolution = await highResolutionFormulaBundle(target, requestMode, extractMode, plainText);
    if (highResolution) {
      formulaImages = highResolution.images;
      formulaTiles = highResolution.tiles;
    }
  } catch (_e) {}
  if (![1, 2].includes(formulaImages.length)) {
    setFormulaPending('failed', {
      requestId,
      page: target.page,
      startedAt,
      message:
        extractMode === 'mixed'
          ? trUI('Select the full passage again.', '没有完整定位这段正文，请重新圈选。')
          : trUI('Select the entire equation again.', '没有定位到完整公式，请重新圈选。'),
    });
    asking = false;
    setControls(true);
    showError(
      extractMode === 'mixed'
        ? trUI('Select the full passage and try again.', '没有完整定位这段正文，请重新圈中后再试。')
        : trUI('Select just the equation and try again.', '没有定位到完整公式，请只圈中公式本身后重试。'),
    );
    return;
  }
  showError(
    extractMode === 'mixed'
      ? trUI('Reading text and equations…', '正在整理正文和公式……')
      : trUI('Extracting equation…', '正在提取公式……'),
    'busy',
  );
  const controller = new AbortController();
  try {
    const res = await recognizeFormula({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_id: requestId,
          extract_mode: requestMode,
          formula_images: formulaImages.slice(0, 2),
          formula_tiles: [],
          formula_text_hint: wellFormedText(target.rawText || target.text || ''),
        }),
        credentials: 'same-origin',
        signal: controller.signal,
      }),
      data = await res.json().catch(() => ({}));

    if (!requestBelongsToCurrentDocument(requestDocKey, requestVersion)) {
      return;
    }
    if (!res.ok || !data.ok)
      throw new Error(data.msg || trUI('Extraction unavailable', '公式提取暂时不可用'));
    if (data.formula_available === false) {
      setFormulaPending('failed', {
        requestId,
        page: target.page,
        startedAt,
        message: trUI(
          'No equation found. Select the whole equation again.',
          '没有提取到公式，请重新圈选完整公式。',
        ),
      });
      showError(
        trUI('No equation found. Select the whole equation again.', '没有提取到公式，请重新圈选完整公式。'),
      );
      return;
    }
    if (
      !data.formula_native_source &&
      !data.formula_latex &&
      !data.formula_content_latex &&
      !(data.formula_items || []).some((item) => item?.latex)
    ) {
      setFormulaPending('failed', {
        requestId,
        page: target.page,
        startedAt,
        message: trUI(
          'Could not read this equation. Select the full equation again.',
          '未能提取公式，请重新圈选完整公式。',
        ),
      });
      showError(
        trUI(
          'Select a smaller area or try a clearer image.',
          '未能提取公式，请缩小范围或提高页面清晰度后重试。',
        ),
        'error',
      );
      return;
    }
    const record = normalizeFormulaRecord({
      id: 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      requestId: requestId,
      signature: formulaSignature(target),
      ...snapshot,
      kind: extractMode === 'group' ? 'group' : data.formula_kind || extractMode,
      status: 'available',
      followupReady: data.formula_followup_ready === true,
      latex: data.formula_latex || '',
      contentLatex: data.formula_content_latex || '',
      proseText: data.formula_prose_text || '',
      formulaItems: Array.isArray(data.formula_items) ? data.formula_items : [],
      documentParts: Array.isArray(data.formula_document_parts) ? data.formula_document_parts : [],
      message: '',
      corrections: [],
      uncertain: [],
      nativeMode: data.formula_native_mode || '',
      nativeSource: data.formula_native_source || '',
      nativeText: '',
      nativeLatex: data.formula_native_latex || '',
      nativeHtml: data.formula_native_html || '',
      nativeWarnings: [],
      nativeLabel: data.formula_native_label || '',
      createdAt: new Date().toISOString(),
    });
    formulaRecords = formulaRecords.filter((r) => r.signature !== record.signature);
    formulaSourceImages.set(record.id, formulaImages[0]);
    formulaRecords.push(record);
    if (!saveFormulaRecords()) {
      clearFormulaPending();
      renderFormulaList();
      switchPanel('formulas');
      throw new Error(
        trUI('Equation shown but not saved. Export it to Word first.', '公式已显示但未保存，请先导出 Word。'),
      );
    }
    clearFormulaPending();
    renderFormulaList();
    switchPanel('formulas');
    await goToFormula(record);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    if (record.nativeSource) {
      const rendered = await nativeFormulaRenders.get(record.id);
      if (!rendered) {
        record.status = 'review';
        record.message = trUI(
          'Unable to display the equation. Extract it again.',
          '公式暂时无法显示，请重新提取。',
        );
        saveFormulaRecords();
        renderFormulaList();
        showError(record.message, 'error');
        return;
      }
    }
    let saveWarning = '';
    if (saveWarning) showError(saveWarning, 'error');
    else showError(trUI('Saved. Copy or export to Word.', '所选内容已保存，可复制或导出 Word。'), 'success');
  } catch (e) {
    const message =
      e.message || trUI('Could not extract the equation. Try again.', '公式提取暂时不可用，请稍后重试。');
    if (requestBelongsToCurrentDocument(requestDocKey, requestVersion)) {
      setFormulaPending('failed', { requestId, page: target.page, startedAt, message });
      showError(message, 'error');
    }
  } finally {
    asking = false;
    setControls(true);
  }
}
function isPrimarilyChinese(value) {
  if (targetLanguage() !== 'zh') return false;
  const text = String(value || '').normalize('NFKC'),
    han = (text.match(/\p{Script=Han}/gu) || []).length,
    latin = (text.match(/[A-Za-z]/g) || []).length,
    total = han + latin;
  return han >= 4 && (han >= 12 || han / Math.max(1, total) >= 0.42);
}
function currentLiveTranslationTarget() {
  if (!selected || selected.boxVisual || selected.boxFormula || selected.bilingualQuote) return null;
  const text = String(selected.rawText || selected.text || '').trim();
  return text
    ? { ...formulaTargetSnapshot(selected), bilingualSelection: !!selected.bilingualSelection }
    : null;
}
function setLiveTranslate(active, announce = true) {
  if (active && !apiReady()) return;
  liveTranslateEnabled = !!active;
  els.liveTranslateToggle.classList.toggle('active', liveTranslateEnabled);
  els.liveTranslateToggle.setAttribute('aria-pressed', liveTranslateEnabled ? 'true' : 'false');
  els.liveTranslateToggle.querySelector('span').textContent = liveTranslateEnabled
    ? trUI('On · select text to translate', '已开启；划中即译')
    : trUI('Turn on to translate selections', '点击开启；划中即译');
  if (!liveTranslateEnabled) {
    liveTranslationJob++;
    liveTranslationAbort?.abort();
    liveTranslationAbort = null;
    if (announce) showError(trUI('Live translation off.', '已关闭实时划译。'), 'info');
    return;
  }
  const current = currentLiveTranslationTarget();
  if (current) {
    if (announce)
      showError(
        trUI('Live translation on. Translating selection.', '实时划译已开启：正在翻译当前选区。'),
        'info',
      );
    queueMicrotask(() => {
      if (liveTranslateEnabled) void startLiveTranslation(current);
    });
    return;
  }
  if (announce)
    showError(
      trUI(
        'Live translation on. Select text to translate it.',
        '实时划译已开启：现在划中原文，译文会连续出现。',
      ),
      'info',
    );
}
async function liveTranslationMaterial(snapshot, bilingualSelection = false) {
  const anchored = snapshot.pages || [snapshot],
    parts = bilingualSelection
      ? [anchored.find((part) => part.page === bilingualPageNo) || anchored[0]]
      : anchored;
  if (parts.length > 2)
    throw new Error(trUI('Select up to two pages at a time.', '请一次选择不超过两页的内容。'));
  const texts = bilingualSelection
    ? [String(snapshot.rawText || snapshot.text || '')]
    : parts.map((part) => String(part.rawText || part.text || ''));
  if (texts.reduce((n, text) => n + text.length, 0) > 12000)
    throw new Error(
      trUI('Select a shorter passage. Nothing was sent.', '选区过长，请缩小范围；本次未发送。'),
    );
  const selectedPages = [];
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index],
      no = part.page,
      page = await pdf.getPage(no),
      viewport = page.getViewport({ scale: 1 }),
      rects = part.rects || [];
    if (!rects.length)
      throw new Error(
        trUI('The selection has expired. Select the passage again.', '选区位置已失效，请重新划选。'),
      );
    const left = Math.max(0, Math.min(...rects.map((r) => r.x)) - 0.025),
      right = Math.min(1, Math.max(...rects.map((r) => r.x + r.w)) + 0.025),
      top = Math.max(0, Math.min(...rects.map((r) => r.y)) - 0.035),
      bottom = Math.min(1, Math.max(...rects.map((r) => r.y + r.h)) + 0.035);
    const scale = Math.min(
        2.4,
        1800 / ((right - left) * viewport.width),
        2400 / ((bottom - top) * viewport.height),
      ),
      vp = page.getViewport({ scale }),
      canvas = document.createElement('canvas');
    canvas.width = Math.ceil((right - left) * vp.width);
    canvas.height = Math.ceil((bottom - top) * vp.height);
    await page.render({
      canvasContext: canvas.getContext('2d'),
      viewport: vp,
      transform: [1, 0, 0, 1, -left * vp.width, -top * vp.height],
    }).promise;
    const image = canvas.toDataURL('image/jpeg', 0.85);
    canvas.width = 0;
    canvas.height = 0;
    if (image.length > 1200000)
      throw new Error(trUI('Select a smaller image.', '选区图像过大，请缩小范围。'));
    selectedPages.push({ page: no, text: texts[index], image });
  }
  const context = structuredSelectionContext({ ...snapshot, text: snapshot.rawText || snapshot.text });
  return { selected_pages: selectedPages, before: context.before || '', after: context.after || '' };
}
async function startLiveTranslation(target) {
  if (!pdf || !documentApproved) return;
  const snapshot = formulaTargetSnapshot(target),
    source = String(snapshot.rawText || snapshot.text || '');
  if (!source.trim()) return;
  if (target?.tooLong || source.length > 12000) {
    showError(
      trUI(
        'Select a shorter passage. You can still copy the full selection.',
        '选区过长，请缩小范围；已选文字仍可完整复制。',
      ),
      'error',
    );
    return;
  }
  if (isPrimarilyChinese(source)) {
    showError(
      trUI(
        'This passage is already in the target language. You can ask about it directly.',
        '圈中内容已经是中文，无需翻译。可直接自由提问。',
      ),
    );
    return;
  }
  if (formulaDominantSelection(snapshot)) {
    showFormulaRegionNotice();
    return;
  }
  const requestDocKey = docKey,
    requestVersion = documentInteractionVersion;
  liveTranslationJob++;
  liveTranslationAbort?.abort();
  const job = liveTranslationJob,
    controller = new AbortController(),
    requestId = newReaderRequestId('reader-live');
  liveTranslationAbort = controller;
  const current = () =>
    job === liveTranslationJob &&
    !controller.signal.aborted &&
    requestBelongsToCurrentDocument(requestDocKey, requestVersion);
  let wait = null,
    promptBubble = null,
    sent = false,
    answer = '',
    retryOffered = false,
    displayed = false;
  try {
    const material = await liveTranslationMaterial(snapshot, !!target.bilingualSelection);
    if (!current()) return;
    material.evidence = selectionEvidence(snapshot, 'translation');
    switchPanel('chat');
    promptBubble = addBubble('user', trUI('Live translation', '实时划译'));
    wait = addBubble('ai', trUI('Translating…', '正在翻译……'), 'wait');
    sent = true;
    const result = await readerAskStream(
      { ...material, request_id: requestId },
      (event, data) => {
        if (!current()) return;
        if (event === 'delta') {
          answer += String(data.text || '');
          wait.classList.remove('wait');
          renderTranslationAnswer(wait, answer, true);
        }
        if (event === 'reset') {
          answer = '';
          wait.textContent = data.message || trUI('Translation incomplete.', '本次翻译未完成。');
        }
      },
      { signal: controller.signal },
    );
    if (!current()) {
      return;
    }

    wait.classList.remove('wait');
    renderTranslationAnswer(wait, result.answer);
    if (result.partial) {
      const note = document.createElement('div');
      note.className = 'partial-answer-note';
      note.textContent =
        result.partialMessage ||
        trUI('Incomplete translation. Select the text again.', '本次译文未完整生成，请重新划选。');
      wait.appendChild(note);
      showError(note.textContent, 'error');
      return;
    }
    appendLiveTranslationActions(wait, { ...snapshot, text: source, rawText: source }, result.answer);
    displayed = true;
    if (current()) showError(trUI('Translation ready.', '选区翻译完成。'), 'success');
  } catch (error) {
    if (!current()) return;
    const canRetry = true,
      message = error.message || trUI('Translation incomplete. Try again.', '翻译未完成，请重试。');
    if (wait) {
      wait.classList.remove('wait');
      wait.textContent = message;
      if (canRetry) {
        const actions = document.createElement('div'),
          retry = document.createElement('button');
        actions.className = 'live-translation-actions';
        retry.type = 'button';
        retry.textContent = trUI('Retry passage', '重试本段');
        retry.addEventListener('click', () => {
          if (!current() || !liveTranslateEnabled || !wait.isConnected || !actions.isConnected) return;
          void startLiveTranslation({ ...snapshot, bilingualSelection: !!target.bilingualSelection });
        });
        actions.appendChild(retry);
        wait.appendChild(actions);
        controller.signal.addEventListener('abort', () => actions.remove(), { once: true });
        retryOffered = true;
      }
    }
    showError(message, 'error');
  } finally {
    if (!current() && !displayed) {
      wait?.remove();
      promptBubble?.remove();
    }
    if (job === liveTranslationJob && !retryOffered) liveTranslationAbort = null;
  }
}
async function ask(prefill, opts = {}) {
  if (!pdf || asking || !documentApproved || !apiReady()) return;
  const earlyTarget = opts.target || selected,
    question = (prefill || els.q.value).trim();
  let target = earlyTarget;
  if (
    opts.mode === 'translate' &&
    earlyTarget &&
    (earlyTarget.bilingualQuote || isPrimarilyChinese(earlyTarget.text || earlyTarget.rawText))
  ) {
    showError(
      trUI(
        'This passage is already in the target language. You can ask about it directly.',
        '圈中内容已经是中文，无需翻译。可直接自由提问。',
      ),
    );
    els.tools.classList.remove('show');
    return;
  }
  if (opts.mode === 'translate' && earlyTarget && formulaDominantSelection(earlyTarget)) {
    showFormulaRegionNotice(trUI('Translate', '准确翻译'));
    els.tools.classList.remove('show');
    return;
  }
  if (['translate', 'commentary'].includes(opts.mode) && !target) {
    showError(trUI('Select a passage first.', '请先圈中一段原文，再选择这项功能。'));
    return;
  }
  if (
    target &&
    (target.tooLong || String(target.rawText || target.text || '').length > MAX_SELECTION_CHARACTERS)
  ) {
    showError(
      trUI('Selection exceeds ', '选区超过 ') +
        MAX_SELECTION_CHARACTERS.toLocaleString() +
        trUI(
          '  characters. Select less to ask. You can still copy all text.',
          ' 个字符，未发送给 AI。请缩小选区；复制仍会保留全部文字。',
        ),
      'error',
    );
    return;
  }
  if (!question) return;
  const isTranslation = opts.mode === 'translate',
    chosenAnswerModel =
      opts.answerModel === 'deep' ? 'deep' : opts.answerModel === 'quick' ? 'quick' : answerModel;
  if (!isTranslation && !target && visualFocusAnchor) {
    target = chartTargetFromAnchor(visualFocusAnchor);
    if (target) {
      selected = target;
      updateScope();
    }
  }
  // User-selected text remains text; only explicit visual selections use chart evidence.
  const effectiveTarget = target;
  if (effectiveTarget?.boxVisual) rememberVisualFocus(effectiveTarget);
  if (effectiveTarget?.boxVisual && !pageStates.get(effectiveTarget.page)?.rendered)
    await renderPage(effectiveTarget.page);
  const requestId = newReaderRequestId('reader');
  asking = true;
  setControls(true);
  els.tools.classList.remove('show');
  const sentImmediately = !isTranslation;
  let wait = null;
  if (sentImmediately) {
    switchPanel('chat');
    addBubble('user', question);
    els.q.value = '';
    wait = addBubble(
      'ai',
      chosenAnswerModel === 'deep'
        ? trUI('Reading in depth…', '正在深入阅读…')
        : trUI('Reading…', '正在快速阅读…'),
      'wait',
    );
  }
  const wholeDocumentOverview =
    !isTranslation && !effectiveTarget && opts.mode !== 'commentary' && asksWholeDocumentOverview(question);
  let plannedMaterial = { text: '', image: '', kind: '', page: 0 };
  if (
    !wholeDocumentOverview &&
    !isTranslation &&
    !effectiveTarget &&
    opts.mode !== 'commentary' &&
    shouldPlanLocalMaterial(question)
  ) {
    let materialStage = 'plan';
    try {
      const plan = await readerMaterialPlan(question, effectiveTarget, requestId);
      materialStage = 'retrieve';
      plannedMaterial = await retrievePlannedMaterial(plan);
    } catch (error) {
      asking = false;
      setControls(true);
      if (wait) {
        wait.classList.remove('wait');
        wait.textContent = trUI(
          'Unable to read the material. Try again or select the source text.',
          '本次所需材料未能读取，请重试或重新选中原文。',
        );
      }
      return;
    }
  }
  const pageVisual =
      effectiveTarget || wholeDocumentOverview || pageTexts[pageNo]?.trim() ? '' : pageVisualImage(pageNo),
    plainContext = effectiveTarget
      ? taggedContext(structuredSelectionContext(effectiveTarget))
      : (pageTexts[pageNo] || '').trim() ||
        (pageVisual
          ? trUI(
              '[No selectable text on this page. Use the attached page image.]',
              '〔当前页没有可复制文字，请结合当前页低清图像读取。〕',
            )
          : ''),
    context = wellFormedText(
      isTranslation
        ? plainContext
        : wholeDocumentOverview
          ? wholeDocumentSummaryContext()
          : freeChatContext(
              effectiveTarget,
              pageVisual
                ? trUI(
                    '[No selectable text on this page. Use the attached page image.]',
                    '〔当前页没有可复制文字，请结合当前页低清图像读取。〕',
                  )
                : '',
              plannedMaterial.text,
            ),
    );
  if (context.length > MAX_READER_CONTEXT_CHARACTERS) {
    asking = false;
    setControls(true);
    showError(
      trUI('Select less material and try again.', '本次可用论文材料过长，请缩小当前范围后重试。'),
      'error',
    );
    return;
  }
  if (!context) {
    asking = false;
    setControls(true);
    showError(
      trUI(
        'No readable text. Select text from another page.',
        '这一页没有可读取的文字，请先划中可复制的文字。',
      ),
    );
    return;
  }
  const requestDocKey = docKey,
    requestVersion = documentInteractionVersion,
    scope = effectiveTarget ? 'selection' : wholeDocumentOverview ? 'document' : 'page',
    askPage = effectiveTarget ? effectiveTarget.page : pageNo,
    pageEnd = effectiveTarget?.endPage || askPage,
    crossed = !!effectiveTarget && pageEnd !== askPage,
    liveTranslation = !!(isTranslation && opts.transient),
    translationMixed = false,
    liveTarget = liveTranslation && target ? formulaTargetSnapshot(target) : null;
  if ((!isTranslation || liveTranslation) && !sentImmediately) {
    switchPanel('chat');
    addBubble('user', liveTranslation ? trUI('Live translation', '实时划译') : question);
    if (!liveTranslation) els.q.value = '';
  }
  const waitText = effectiveTarget
    ? effectiveTarget.chartAutoFocus
      ? trUI('Locating the figure…', '正在定位当前页图表……')
      : crossed
        ? trUI('Reading across pages…', '正在阅读跨页选区……')
        : trUI('Reading selection…', '正在阅读当前选区……')
    : wholeDocumentOverview
      ? trUI('Finding the main argument…', '正在梳理论文主线……')
      : trUI('Reading this page…', '正在阅读当前页……');
  if (!wait && (!isTranslation || liveTranslation))
    wait = addBubble(
      'ai',
      liveTranslation ? trUI('Translating selection…', '正在实时翻译……') : waitText,
      'wait',
    );
  if (liveTranslation) showError(trUI('Translating selection…', '正在实时翻译……'));
  else if (isTranslation)
    showError(
      translationMixed
        ? trUI(
            'Translating text and preserving the original equations…',
            '正在识别正文边界并翻译；公式将保留在原文中……',
          )
        : trUI('Preparing the translation…', '正在生成段下中文译文……'),
    );
  try {
    const modelSymbols =
        !isTranslation && !effectiveTarget?.boxVisual && containsModelSymbols(effectiveTarget),
      formulaQuestionImage =
        !isTranslation && shouldAttachFormulaVision(effectiveTarget)
          ? formulaExplanationImageForTarget(effectiveTarget)
          : '',
      formulaImages = formulaQuestionImage ? [formulaQuestionImage] : [],
      savedFormulaRecord =
        modelSymbols && effectiveTarget
          ? formulaRecords.find(
              (record) =>
                record.signature === formulaSignature(effectiveTarget) && formulaRecordApproved(record),
            )
          : null,
      verifiedFormulaLatex = savedFormulaRecord
        ? formulaRecordExportItems(savedFormulaRecord)[0]?.latex || ''
        : '',
      visualImage =
        !isTranslation && effectiveTarget?.boxVisual ? visualBoxImageForTarget(effectiveTarget) : '',
      visualKind = isTranslation
        ? ''
        : effectiveTarget?.boxVisual
          ? 'chart'
          : formulaImages.length
            ? 'formula'
            : pageVisual
              ? 'page'
              : '';
    const payload = {
      question: wellFormedText(question),
      context,
      document_id: docKey,
      raw_excerpt:
        effectiveTarget && !effectiveTarget.boxVisual
          ? String(effectiveTarget.rawText || effectiveTarget.text || '')
          : '',
      scope,
      page: askPage,
      page_end: pageEnd,
      history: boundedReaderHistory(),
      mode: opts.mode || 'chat',
      answer_model: chosenAnswerModel,
      request_id: requestId,
      model_symbols: modelSymbols,
      visual_kind: visualKind,
      verified_formula_latex: verifiedFormulaLatex,
      formula_extract_mode: translationMixed ? 'mixed' : 'formula',
      formula_text_hint: wellFormedText(effectiveTarget?.rawText || effectiveTarget?.text || ''),
    };
    if (plannedMaterial.image) payload.visual_kind = plannedMaterial.kind;
    if (effectiveTarget?.boxVisual && !visualImage)
      throw new Error(
        trUI('Could not crop the figure. Select it again.', '图表裁图暂时无法生成，请重新框选后再试。'),
      );
    if (!isTranslation) {
      if (wait && effectiveTarget?.boxVisual) wait.dataset.chartMath = 'true';
      const paced = wait ? createPacedAiStream(wait) : null;
      try {
        const stream = await readerAskStream(
          {
            ...payload,
            evidence:
              !visualKind && !verifiedFormulaLatex
                ? selectionEvidence(effectiveTarget, chosenAnswerModel)
                : [],
            visual_images: plannedMaterial.image
              ? [plannedMaterial.image]
              : effectiveTarget
                ? visualImage
                  ? [visualImage]
                  : formulaImages.slice(0, 1)
                : pageVisual
                  ? [pageVisual]
                  : [],
          },
          (event, data) => {
            if (!requestBelongsToCurrentDocument(requestDocKey, requestVersion)) return;
            if (event === 'status' && wait && !wait.classList.contains('streaming'))
              wait.textContent = data.message || trUI('Reading selection…', '正在理解圈中内容…');
            if (event === 'reset' && wait) {
              paced?.reset();
              wait.classList.add('wait');
              wait.textContent = data.message || trUI('Continuing response…', '正在继续回答…');
            }
            if (event === 'delta' && wait) paced?.push(data.text);
          },
        );
        if (!requestBelongsToCurrentDocument(requestDocKey, requestVersion)) {
          paced?.cancel();
          wait?.remove();
          return;
        }
        const answer = stream.answer;
        if (wait) {
          await paced.finish(stream.format === 'verbatim' ? '' : stream.answer);
          wait.classList.remove('wait', 'streaming');
          if (stream.format === 'verbatim') {
            const source = document.createElement('div');
            source.className = 'reader-verbatim';
            source.textContent = stream.answer;
            source.style.whiteSpace = 'pre-wrap';
            const copy = document.createElement('button');
            copy.type = 'button';
            copy.textContent = trUI('Copy original', '复制原文');
            copy.onclick = () =>
              navigator.clipboard
                .writeText(stream.answer)
                .then(() => showError(trUI('Original copied.', '原文已复制。'), 'success'))
                .catch(() => showError(trUI('Copy failed. Try again.', '复制失败，请重试。'), 'error'));
            wait.replaceChildren(source, copy);
          }
          appendAnswerModelBadge(wait, chosenAnswerModel);
          if (stream.partial) {
            const note = document.createElement('div');
            note.className = 'partial-answer-note';
            note.textContent = effectiveTarget?.boxVisual
              ? trUI(
                  'Response interrupted. Continue or save what you have.',
                  '解读暂时中断，可继续解读，也可保存当前内容。',
                )
              : stream.partialMessage;
            wait.appendChild(note);
          }
        }
        if (stream.partial) {
          history.push({
            ...readerHistoryTurn(
              question,
              answer,
              effectiveTarget,
              context,
              scope,
              askPage,
              pageEnd,
              visualKind,
              plannedMaterial.image || visualImage || formulaImages[0] || pageVisual,
            ),
            partial: true,
          });
          history = history.slice(-6);
          saveReadingRecord();
          if (effectiveTarget?.boxVisual && wait) {
            const note = wait.querySelector('.partial-answer-note');
            if (note)
              note.textContent = trUI(
                'Response interrupted. Continue or save what you have.',
                '解读暂时中断，可继续解读，也可保存当前内容。',
              );
            appendAnswerNoteAction(
              wait,
              effectiveTarget,
              question,
              trUI('[Partial response]\n', '【未完整解读】\n') + answer,
            );
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.textContent = trUI('Continue', '继续解读');
            retry.onclick = () =>
              ask(
                trUI(
                  'Continue the previous figure analysis where you stopped. Avoid repeating completed sections.',
                  '请接着刚才的图表解读继续，把尚未说明的部分讲完整，避免重复已讲内容。',
                ),
                {
                  target: effectiveTarget,
                  answerModel: chosenAnswerModel,
                },
              );
            wait.appendChild(retry);
            rememberVisualFocus(effectiveTarget);
          } else {
            showError(stream.partialMessage, 'error');
          }
          return;
        }
        if (stream.formulaGrounding && effectiveTarget)
          saveFormulaGroundingRecord(effectiveTarget, stream.formulaGrounding);
        if (wait && effectiveTarget) appendAnswerNoteAction(wait, effectiveTarget, question, answer);
        history.push(
          readerHistoryTurn(
            question,
            answer,
            effectiveTarget,
            context,
            scope,
            askPage,
            pageEnd,
            visualKind,
            plannedMaterial.image || visualImage || formulaImages[0] || pageVisual,
          ),
        );
        history = history.slice(-6);
        saveReadingRecord();
        rememberVisualFocus(effectiveTarget);
        return;
      } catch (error) {
        paced?.cancel();
        throw error;
      }
    }
    const result = await readerAskWithRetry(payload),
      res = result.res,
      data = result.data;

    if (!requestBelongsToCurrentDocument(requestDocKey, requestVersion)) {
      wait?.remove();
      return;
    }
    if (!res.ok || !data.ok) throw new Error(data.msg || trUI('No answer available', '回答暂时不可用'));
    const answer = isTranslation ? cleanTranslationDisplayText(data.answer) : cleanAiDisplayText(data.answer),
      finalAnswer = isTranslation
        ? translationTextWithSourceParagraphs(
            effectiveTarget?.rawText || effectiveTarget?.text,
            answer,
            effectiveTarget?.pages || [effectiveTarget],
          )
        : answer;
    if (wait) {
      wait.classList.remove('wait');
      if (isTranslation) renderTranslationAnswer(wait, finalAnswer);
      else renderAiAnswer(wait, finalAnswer);
      if (liveTranslation && liveTarget) appendLiveTranslationActions(wait, liveTarget, finalAnswer);
    }
    history.push(
      readerHistoryTurn(question, finalAnswer, effectiveTarget, context, scope, askPage, pageEnd, visualKind),
    );
    history = history.slice(-6);
    saveReadingRecord();
    rememberVisualFocus(effectiveTarget);
    if (opts.annotate && target) {
      const groupId = addAnnotation(target, finalAnswer, isTranslation ? 'translation' : 'commentary', {
        preserveSelection: isTranslation,
      });
      if (isTranslation && groupId) revealTranslationRecord(groupId, finalAnswer);
    }
    if (isTranslation) {
      if (liveTranslation)
        showError(
          trUI('Click Save translation to keep this result.', '实时译文已生成；需要留存时点击“保存到翻译”。'),
        );
      else {
        hideSelectionPreview();
        showError(
          trUI(
            'Translation saved. Use Extract equation for LaTeX.',
            '译文已保存；公式保留在正文中，可另用“提取公式”获取 LaTeX。',
          ),
        );
      }
    }
  } catch (e) {
    if (wait) wait.remove();
    if (!requestBelongsToCurrentDocument(requestDocKey, requestVersion)) return;
    if (isTranslation) {
      showError(e.message || trUI('Translation failed. Try again.', '翻译暂时不可用，请稍后重试。'));
      if (liveTranslation)
        addBubble(
          'ai',
          e.message || trUI('Live translation unavailable. Try again.', '实时翻译暂时不可用，请稍后重试。'),
        );
    } else if (effectiveTarget?.boxVisual) {
      const failure = addBubble(
          'ai',
          e.message || trUI('Could not analyze the figure. Try again.', '图表解读暂时不可用，请重试。'),
        ),
        retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = trUI('Try again', '重试本次解读');
      retry.onclick = () => ask(question, { target: effectiveTarget, answerModel: chosenAnswerModel });
      failure.appendChild(retry);
    } else
      addBubble('ai', e.message || trUI('No answer available. Try again.', '回答暂时不可用，请稍后重试。'));
  } finally {
    asking = false;
    setControls(true);
    if (!els.q.disabled) els.q.focus();
    els.log.scrollTop = els.log.scrollHeight;
  }
}

function pdfDate() {
  const d = new Date(),
    p = (n) => String(n).padStart(2, '0');
  return (
    'D:' +
    d.getUTCFullYear() +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    p(d.getUTCSeconds()) +
    'Z'
  );
}
function pdfPopupRect(page, note) {
  const box = page.getMediaBox(),
    margin = 12,
    width = Math.min(420, Math.max(280, box.width * 0.68)),
    paragraphs = naturalTextParagraphs(note),
    charsPerLine = Math.max(16, Math.floor((width - 40) / 18)),
    lines = Math.max(
      10,
      paragraphs.reduce((sum, paragraph) => sum + Math.max(1, Math.ceil(paragraph.length / charsPerLine)), 0),
    ),
    naturalHeight = Math.max(300, 90 + lines * 18 + Math.max(0, paragraphs.length - 1) * 10),
    maxHeight = Math.max(300, Math.min(box.height - margin * 2, box.height * 0.6)),
    height = Math.min(naturalHeight, maxHeight),
    left = box.x + box.width + margin,
    bottom = box.y + (box.height - height) / 2;
  return [left, bottom, left + width, bottom + height];
}
async function exportAnnotatedPdf() {
  if (!originalBytes || !annotations.length) return;
  const old = els.exp.textContent;
  els.exp.disabled = true;
  els.exp.textContent = trUI('Exporting…', '正在导出…');
  try {
    await loadReaderAsset('pdf-export', './vendor/pdf-lib/dist/pdf-lib.min.js', () => !!window.PDFLib);
    const { PDFDocument, PDFName, PDFArray, PDFHexString, PDFString } = window.PDFLib,
      doc = await PDFDocument.load(originalBytes.slice(), { updateMetadata: false }),
      seenGroups = new Set();
    for (const a of annotations) {
      if (a.page < 1 || a.page > doc.getPageCount()) continue;
      const page = doc.getPage(a.page - 1),
        quads = a.quads.flat().map(Number).filter(Number.isFinite);
      if (quads.length < 8) continue;
      const xs = [],
        ys = [];
      for (let i = 0; i < quads.length; i += 2) {
        xs.push(quads[i]);
        ys.push(quads[i + 1]);
      }
      const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        ctx = doc.context,
        groupKey = a.groupId || a.id,
        isFirst = !seenGroups.has(groupKey),
        translation = a.kind === 'translation',
        rawNote = isFirst
          ? translation
            ? cleanTranslationDisplayText(a.note || '')
            : cleanAiDisplayText(a.note || '')
          : '',
        note = translation
          ? translationTextWithSourceParagraphs(
              a.rawSourceText || a.sourceText || a.rawText || a.text,
              rawNote,
              annotations.filter((item) => (item.groupId || item.id) === groupKey),
            )
          : rawNote;
      seenGroups.add(groupKey);
      let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (!annots) {
        annots = ctx.obj([]);
        page.node.set(PDFName.of('Annots'), annots);
      }
      const underline = !!a.note && !translation,
        data = {
          Type: 'Annot',
          Subtype: translation || underline ? 'Underline' : 'Highlight',
          Rect: rect,
          QuadPoints: quads,
          C: translation ? [0.2, 0.45, 0.78] : underline ? [0.7, 0.12, 0.2] : [1, 0.82, 0.32],
          CA: translation ? 0.72 : underline ? 0.82 : 0.34,
          F: 4,
          NM: PDFString.of('topsight-' + a.id),
          M: PDFString.of(pdfDate()),
        };
      if (note) {
        data.T = PDFHexString.fromText(
          a.kind === 'user_note' || a.userEdited
            ? trUI('Reader note', '作者批注')
            : trUI('TopSight Assistant', '顶见 AI 伴读'),
        );
        data.Subj = PDFHexString.fromText(noteKindLabel(a));
        data.Contents = PDFHexString.fromText(note);
      }
      const highlight = ctx.obj(data),
        highlightRef = ctx.register(highlight);
      annots.push(highlightRef);
      if (note) {
        const popup = ctx.obj({
            Type: 'Annot',
            Subtype: 'Popup',
            Rect: pdfPopupRect(page, note),
            Parent: highlightRef,
            Open: true,
            F: 4,
          }),
          popupRef = ctx.register(popup);
        highlight.set(PDFName.of('Popup'), popupRef);
        annots.push(popupRef);
      }
    }
    for (const record of translationGroups())
      for (const item of translationHighlights(record))
        for (const part of item.sourcePages || []) {
          if (part.page < 1 || part.page > doc.getPageCount()) continue;
          const quads = (part.quads || []).flat().map(Number).filter(Number.isFinite);
          if (quads.length < 8) continue;
          const xs = [],
            ys = [];
          for (let i = 0; i < quads.length; i += 2) {
            xs.push(quads[i]);
            ys.push(quads[i + 1]);
          }
          const page = doc.getPage(part.page - 1),
            ctx = doc.context,
            rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
          if (!annots) {
            annots = ctx.obj([]);
            page.node.set(PDFName.of('Annots'), annots);
          }
          const broad = item.sourceScope === 'range',
            data = {
              Type: 'Annot',
              Subtype: 'Highlight',
              Rect: rect,
              QuadPoints: quads,
              C: broad ? [1, 0.84, 0.45] : [1, 0.76, 0.22],
              CA: broad ? 0.24 : 0.42,
              F: 4,
              NM: PDFString.of('topsight-translation-highlight-' + item.id + '-' + part.page),
              M: PDFString.of(pdfDate()),
              T: PDFHexString.fromText(
                broad ? trUI('Source passage', '原文范围') : trUI('Bilingual highlight', '双语高亮'),
              ),
              Contents: PDFHexString.fromText(
                (broad
                  ? trUI('Source for translation:', '译文对应的原文范围：')
                  : trUI('Translation:', '对应译文：')) + item.quote,
              ),
            };
          annots.push(ctx.register(ctx.obj(data)));
        }
    doc.setProducer('Topsight Reader');
    const out = await doc.save({
        useObjectStreams: false,
        addDefaultPage: false,
        updateFieldAppearances: false,
      }),
      blob = new Blob([out], { type: 'application/pdf' });
    offerReaderWordDownload(
      blob,
      fileName.replace(/\.pdf$/i, '') + trUI(' - TopSight notes.pdf', '（顶见批注）.pdf'),
    );
  } catch (e) {
    showError(
      trUI(
        'Export failed. The PDF may be encrypted or damaged.',
        '导出没有成功。这份 PDF 可能已加密或结构异常。',
      ),
    );
  } finally {
    els.exp.textContent = old;
    els.exp.disabled = !annotations.length;
  }
}

function chooseFile(e) {
  const f = e.target.files[0];
  e.target.value = '';
  openFile(f);
}
$('file').addEventListener('change', chooseFile);
$('filetop').addEventListener('change', chooseFile);
els.viewer.addEventListener(
  'scroll',
  () => {
    els.tools.classList.remove('show');
    if (!pinnedNote) hidePopover();
    if (!selecting) scheduleSync();
  },
  { passive: true },
);
els.viewer.addEventListener('wheel', selectionWheel, { passive: false, capture: true });
els.viewer.addEventListener('gesturestart', readerGestureStart, { passive: false });
els.viewer.addEventListener('gesturechange', readerGestureChange, { passive: false });
els.viewer.addEventListener('gestureend', readerGestureEnd, { passive: false });
els.zin.addEventListener('click', () => applyReaderZoom(zoom + 0.15));
els.zout.addEventListener('click', () => applyReaderZoom(zoom - 0.15));
els.visualBox.addEventListener('click', () => setVisualBoxMode(!visualBoxMode));
els.formulaBox.addEventListener('click', () => setFormulaBoxMode(!formulaBoxMode));
els.undo.addEventListener('click', undoAnnotations);
els.redo.addEventListener('click', redoAnnotations);
els.exp.addEventListener('click', exportAnnotatedPdf);
els.clear.addEventListener('click', () => {
  clearVisualFocusAnchor();
  clearSelection();
});
els.send.addEventListener('click', () => ask());
els.q.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
  e.preventDefault();
  ask();
});
els.formulaContinue?.addEventListener('click', () => {
  setFormulaBoxMode(!formulaBoxMode, false);
  if (formulaBoxMode)
    showError(
      trUI('Draw a box around another equation on the left.', '请在左侧拖动框住下一条完整公式。'),
      'info',
    );
});
els.formulaPaste?.addEventListener('click', () => setFormulaPasteEditor(els.formulaPasteEditor?.hidden));
els.formulaPasteCancel?.addEventListener('click', () => setFormulaPasteEditor(false));
els.formulaPasteSave?.addEventListener('click', savePastedLatexRecord);
els.formulaPasteInput?.addEventListener('input', () => {
  clearTimeout(savePastedLatexRecord.previewTimer);
  savePastedLatexRecord.previewTimer = setTimeout(
    () => renderLatexEditorPreview(els.formulaPasteInput, els.formulaPastePreview, els.formulaPasteStatus),
    120,
  );
});
els.formulaPasteInput?.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    setFormulaPasteEditor(false);
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault();
    savePastedLatexRecord();
  }
});
els.formulaUpload.onclick = () => {
  if (apiReady('formula')) els.formulaUploadFile.click();
};
els.formulaUploadFile?.addEventListener('change', chooseUploadedFormulaImage);
document.addEventListener('paste', pasteFormulaImage);
els.noteEditorSave?.addEventListener('click', saveNoteEditor);
els.noteEditorCancel?.addEventListener('click', closeNoteEditor);
els.noteEditorClose?.addEventListener('click', closeNoteEditor);
els.noteEditorInput?.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    saveNoteEditor();
  }
});
els.formulaBatchToggle?.addEventListener('click', () => setFormulaBatchMode(!formulaBatchMode));
els.formulaBatchCancel?.addEventListener('click', () => setFormulaBatchMode(false));
els.formulaBatchAll?.addEventListener('click', () => {
  const available = formulaRecords.filter(formulaRecordExportable),
    all = available.length && available.every((record) => formulaBatchSelection.has(record.id));
  formulaBatchSelection.clear();
  if (!all) available.forEach((record) => formulaBatchSelection.add(record.id));
  renderFormulaList();
});
els.formulaBatchCopy?.addEventListener('click', () =>
  copyFormulaItems(selectedFormulaItems(), els.formulaBatchCopy),
);
els.formulaBatchWord?.addEventListener('click', () =>
  exportReaderRecordsWord(
    prepareFormulaWordRecords(selectedFormulaRecords()),
    trUI('Saved equations', '公式记录'),
  ),
);
els.translationBatchToggle?.addEventListener('click', () => setTranslationBatchMode(!translationBatchMode));
els.translationBatchCancel?.addEventListener('click', () => setTranslationBatchMode(false));
els.translationBatchAll?.addEventListener('click', () => {
  const groups = translationGroups(),
    all =
      groups.length && groups.every((record) => translationBatchSelection.has(record.groupId || record.id));
  translationBatchSelection.clear();
  if (!all) groups.forEach((record) => translationBatchSelection.add(record.groupId || record.id));
  renderTranslationList();
});
els.translationBatchWord?.addEventListener('click', () =>
  exportReaderRecordsWord(selectedTranslationWordRecords(), trUI('Translations', '翻译稿')),
);
els.modelQuick.addEventListener('click', () => setAnswerModel('quick'));
els.modelDeep.addEventListener('click', () => setAnswerModel('deep'));
els.readerTheme?.addEventListener('click', toggleReaderTheme);
els.guideTab.addEventListener('click', () => {
  if (!pdf) return;
  switchPanel('guide');
  void refreshGuide();
});
els.guideAction.addEventListener('click', () => void startGuide());
els.guideReturn.addEventListener('click', returnToGuide);
els.pages.addEventListener('click', (event) => {
  if (
    !guideActiveRange ||
    !guideActiveRange.startContainer?.isConnected ||
    event.target.closest?.('.annotation-mark') ||
    window.getSelection()?.toString().trim()
  )
    return;
  if (
    [...guideActiveRange.getClientRects()].some(
      (rect) =>
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom,
    )
  ) {
    event.preventDefault();
    returnToGuide();
  }
});
// Keep the recent-files menu inside the visual viewport when the toolbar wraps.
function positionRecent() {
  const menu = els.readingHistoryMenu;
  if (!menu?.classList.contains('show')) return;
  const anchor = els.readingHistory.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft || 0) + 10,
    top = (viewport?.offsetTop || 0) + 10;
  const right = left + (viewport?.width || innerWidth) - 20,
    bottom = top + (viewport?.height || innerHeight) - 20;
  const w = Math.min(420, right - left);
  const above = anchor.top - top - 6,
    below = bottom - anchor.bottom - 6;
  const flip = below < 170 && above > below;
  menu.style.width = w + 'px';
  menu.style.left = Math.max(left, Math.min(anchor.left, right - w)) + 'px';
  menu.style.maxHeight = Math.min(440, Math.max(54, flip ? above : below)) + 'px';
  menu.style.top = Math.max(top, flip ? anchor.top - 6 - menu.offsetHeight : anchor.bottom + 6) + 'px';
}
const reflowRecent = () => requestAnimationFrame(positionRecent);
window.addEventListener('resize', reflowRecent);
window.visualViewport?.addEventListener('resize', reflowRecent);
window.visualViewport?.addEventListener('scroll', reflowRecent);
new ResizeObserver(reflowRecent).observe(document.querySelector('.docbar'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && els.readingHistoryMenu.classList.contains('show')) {
    els.readingHistoryMenu.classList.remove('show');
    els.readingHistory.setAttribute('aria-expanded', 'false');
    els.readingHistory.focus();
  }
});

els.readingHistory?.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = !els.readingHistoryMenu.classList.contains('show');
  renderReadingHistory();
  els.readingHistoryMenu.classList.toggle('show', open);
  if (open) positionRecent();
  els.readingHistory.setAttribute('aria-expanded', String(open));
});
function selectionElement(sel = window.getSelection()) {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const node = sel.getRangeAt(0).commonAncestorContainer;
  return node?.nodeType === 1 ? node : node?.parentElement || null;
}
els.fullTextSearch.addEventListener('click', openFullTextSearch);
els.fullTextSearchClose.addEventListener('click', closeFullTextSearch);
els.fullTextSearchInput.addEventListener('input', () => {
  clearTimeout(renderFullTextSearch.timer);
  renderFullTextSearch.timer = setTimeout(renderFullTextSearch, 140);
});
els.fullTextSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeFullTextSearch();
    els.fullTextSearch.focus();
  }
});
function copyRenderedMathSource(event) {
  const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
  if (target?.closest('input,textarea,[contenteditable="true"]')) return;
  const selection = window.getSelection();
  if (!event.clipboardData || !selection || selection.isCollapsed || !selection.rangeCount) return;
  const range = selection.getRangeAt(0),
    node = range.commonAncestorContainer;
  const parent = node.nodeType === 1 ? node : node.parentElement;
  if (
    !parent?.closest(
      '.ai-section-body,.note-card-body,.formula-mixed-content,.formula-prose-text,.math-display',
    )
  )
    return;
  const fragment = range.cloneContents(),
    sources = fragment.querySelectorAll('annotation[encoding="application/x-tex"]');
  if (sources.length !== 1) return;
  const latex = sources[0].textContent;
  fragment.querySelectorAll('.katex').forEach((item) => item.remove());
  if (fragment.textContent.trim()) return;
  event.clipboardData.setData('text/plain', latex);
  event.preventDefault();
}
document.addEventListener('copy', copyRenderedMathSource);
function shouldUsePdfCopy(target, sel = window.getSelection()) {
  if (!selected || selected.bilingualSelection) return false;
  const el = target?.nodeType === 1 ? target : target?.parentElement;
  if (el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || els.chatSide.contains(el) || els.popover.contains(el)))
    return false;
  const root = selectionElement(sel);
  return !root || els.pages.contains(root);
}
els.translationHighlightTools.addEventListener('mousedown', (event) => event.preventDefault());
els.translationHighlightTools.addEventListener('click', (event) => {
  event.stopPropagation();
  const act = event.target.dataset.act;
  if (act === 'cancel') {
    clearPendingTranslationHighlight(true);
    return;
  }
  if (!['sentence', 'selection'].includes(act)) return;
  const pending = pendingTranslationHighlight;
  clearPendingTranslationHighlight();
  if (!pending || pending.documentKey !== docKey) return;
  const a = translationGroups().find((record) => (record.groupId || record.id) === pending.groupId),
    selection = act === 'sentence' ? pending.sentenceSelection : pending.partialSelection;
  if (a && selection) addTranslationHighlight(a, selection, act);
});
els.translationsPanel.addEventListener('scroll', () => clearPendingTranslationHighlight(), { passive: true });
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key !== 'Escape') return;
    if (pendingTranslationHighlight) {
      event.preventDefault();
      clearPendingTranslationHighlight(true);
    }
    if (translationPairPending) {
      event.preventDefault();
      translationPairPending = null;
      els.tools.querySelector('[data-act=\"pair\"]').hidden = true;
      renderTranslationList();
      showError(
        trUI('Source link removed. The translation stays highlighted.', '已取消原文配对；译文高亮仍保留。'),
        'info',
      );
    }
  },
  true,
);
document.addEventListener(
  'pointerdown',
  (event) => {
    if (!event.target.closest('.translation-highlight-tools,.translation-card .note-card-body'))
      clearPendingTranslationHighlight();
  },
  true,
);
els.pages.addEventListener('pointerdown', (e) => {
  if (!beginVisualBox(e) && !beginFormulaBox(e)) beginTextDrag(e);
});
els.pages.addEventListener('pointermove', (e) => {
  if (!moveVisualBox(e) && !moveFormulaBox(e)) moveTextDrag(e);
});
els.pages.addEventListener('pointerup', (e) => {
  if (visualBoxDrag) {
    finishVisualBox(e);
    return;
  }
  if (formulaBoxDrag) {
    void finishFormulaBoxSafely(e);
    return;
  }
  finishTextDrag(e);
});
els.pages.addEventListener('pointercancel', (e) => {
  if (!cancelVisualBox(e) && !cancelFormulaBox(e)) cancelTextDrag(e);
});
els.tools.addEventListener('pointerdown', (e) => e.preventDefault());
els.tools.addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!act || !selected) return;
  if (act === 'ask') {
    switchPanel('chat');
    els.tools.classList.remove('show');
    els.q.focus();
  }
  if (act === 'highlight') addAnnotation(selected, '', 'highlight', { preserveSelection: true });
  if (act === 'note') {
    openNoteEditor(annotationTargetSnapshot(selected));
    els.tools.classList.remove('show');
  }
  if (act === 'bookmark') {
    readerNavigation?.addBookmark(selected);
    els.tools.classList.remove('show');
  }
  if (act === 'pair') confirmTranslationPair();
});
els.liveTranslateToggle.addEventListener('click', () => setLiveTranslate(!liveTranslateEnabled));
document.querySelectorAll('.quick button[data-q]').forEach((b) =>
  b.addEventListener('click', () =>
    ask(b.dataset.q, {
      mode: b.dataset.mode || 'chat',
      annotate: false,
      transient: b.dataset.transient === '1',
      target: selected,
    }),
  ),
);
els.popExpand.addEventListener('click', expandCurrentNote);
document.addEventListener('copy', (e) => {
  if (!shouldUsePdfCopy(e.target)) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', selected.rawText);
  showError(trUI('Selection copied in full.', '已完整复制圈中原文。'));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.noteEditor.hidden) {
    e.preventDefault();
    closeNoteEditor();
    return;
  }
  if (e.key === 'Escape' && visualBoxMode) {
    e.preventDefault();
    setVisualBoxMode(false, false);
    return;
  }
  if (e.key === 'Escape' && formulaBoxMode) {
    e.preventDefault();
    setFormulaBoxMode(false, false);
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redoAnnotations();
    else undoAnnotations();
  } else if (e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redoAnnotations();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!els.popover.contains(e.target) && !e.target.closest('.mark')) {
    pinnedNote = '';
    hidePopover();
  }
  if (!e.target.closest('.reader-account'))
    if (!e.target.closest('.reader-reading-history-wrap, #readinghistorymenu')) {
      els.readingHistoryMenu?.classList.remove('show');
      els.readingHistory?.setAttribute('aria-expanded', 'false');
    }
});
els.popover.addEventListener('pointerenter', cancelPopoverHide);
els.popover.addEventListener('pointerleave', () => {
  if (!pinnedNote) queueHidePopover(180);
});
els.popover.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
els.chatTab.addEventListener('click', () => switchPanel('chat'));
els.translationsTab.addEventListener('click', () => switchPanel('translations'));
els.formulasTab.addEventListener('click', () => switchPanel('formulas'));
els.notesTab.addEventListener('click', () => switchPanel('notes'));
els.scopeToggle.addEventListener('click', () => setScopeExpanded(!els.scope.classList.contains('expanded')));
els.splitter.addEventListener('pointerdown', beginSplit);
els.splitter.addEventListener('pointermove', moveSplit);
els.splitter.addEventListener('pointerup', endSplit);
els.splitter.addEventListener('pointercancel', cancelSplit);
els.splitter.addEventListener('dblclick', resetSplit);
els.splitter.addEventListener('keydown', keySplit);
window.addEventListener('resize', () => {
  clearTimeout(applySplitRatio.t);
  applySplitRatio.t = setTimeout(() => {
    applySplitRatio(savedSplitRatio());
    resizePages();
  }, 220);
});
applySplitRatio(savedSplitRatio());
function syncReaderToolbar() {
  academicReader?.syncToolbar();
}
for (const target of [els.drop, els.viewer]) {
  target.addEventListener('dragover', (event) => {
    if (Array.from(event.dataTransfer?.types || []).includes('Files')) event.preventDefault();
  });
  target.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    void openFile(file);
  });
}
// Keep text coordinates tied to PDF.js viewports for reading and selection.
const bilingualButton = $('bilingualtoggle'),
  bilingualView = $('bilingualview'),
  bilingualPaper = $('bilingualpaper');
let academicReader = null;
const bilingualCache = new Map();
let bilingualActive = false,
  bilingualRun = 0,
  bilingualPageNo = 1,
  bilingualFlow = null,
  flowBoxDrag = null,
  flowBoxPreview = null,
  flowBoxVersion = 0,
  flowRegionPicker = null;
const bilingualCachePrefix = 'topsight.reader.bilingual.v1.';
function bilingualSessionClear(owner, documentKey = '') {
  if (!owner) return true;
  try {
    const prefix = bilingualCachePrefix + owner + '.' + (documentKey ? documentKey + '.' : '');
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    return true;
  } catch (_e) {
    return false;
  }
}
async function bilingualDocHash(key = docKey) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function flowPageMaterial(no) {
  const flow = bilingualFlow;
  let pending = flow?.textRows.get(no);
  if (!pending) {
    const material = pdf;
    pending = material.getPage(no).then(async (page) => ({
      viewport: page.getViewport({ scale: 1 }),
      content: await page.getTextContent(),
    }));
    flow?.textRows.set(no, pending);
    pending.catch(() => flow?.textRows.delete(no));
  }
  return pending;
}
async function flowEnsurePreview(page) {
  const flow = bilingualFlow;
  if (!flowAlive(flow) || page.status === 'ready' || page.preview.src) return;
  if (page.previewTask) return page.previewTask;
  page.previewTask = (async () => {
    await flowEnsurePage(page.no);
    if (!flowAlive(flow) || page.status === 'ready') return;
    flowMutate(flow, () => {
      const canvas = pageStates.get(page.no).canvas;
      page.preview.width = canvas.width;
      page.preview.height = canvas.height;
      page.preview.src = pageVisualImage(page.no);
    });
    readerNavigation?.decorateFlow(page);
  })()
    .catch(() => {})
    .finally(() => {
      page.previewTask = null;
    });
  return page.previewTask;
}
async function readerOutlineCandidates(material) {
  const owner = readerUserId,
    key = docKey,
    candidates = [];
  for (let no = 1; no <= material.numPages; no++) {
    if (owner !== readerUserId || key !== docKey) throw new Error(trUI('Document changed', '文献已切换'));
    const page = await material.getPage(no),
      viewport = page.getViewport({ scale: 1 }),
      content = await page.getTextContent(),
      items = content.items.filter((i) => i.str?.trim()),
      sizes = items
        .filter((i) => i.str.length > 30)
        .map((i) => Math.hypot(i.transform[2], i.transform[3]))
        .sort((a, b) => a - b),
      base = sizes[Math.floor(sizes.length / 2)] || 10,
      lines = [];
    for (const item of items) {
      const matrix = pdfjsLib.Util.transform(viewport.transform, item.transform),
        font = Math.hypot(matrix[2], matrix[3]),
        y = matrix[5] / viewport.height;
      let fontName = '';
      try {
        fontName = String(page.commonObjs.get(item.fontName)?.name || '');
      } catch (_e) {}
      const text = item.str.trim();
      if (y < 0.05 || y > 0.9 || text.length > 180 || font < base * 0.9) continue;
      const short =
        matrix[4] / viewport.width < 0.22 &&
        text.length <= 100 &&
        text.split(/\s+/).length <= 12 &&
        /^[A-Z]/.test(text);
      if (
        !short &&
        font < base * 1.1 &&
        !/bold|black|semi/i.test(fontName) &&
        !/^\d+(?:\.\d+){0,3}[.)]?\s+[A-Za-z]/.test(text)
      )
        continue;
      const row = lines.find((r) => Math.abs(r.y - y) < 0.008);
      if (row) {
        row.text += ' ' + text;
        row.font = Math.max(row.font, font);
      } else lines.push({ text, y: Math.max(0, y - font / viewport.height), font });
    }
    for (const line of lines.filter((x) => x.text.length > 2 && x.text.length < 200))
      candidates.push({
        id: 'h' + String(candidates.length + 1).padStart(4, '0'),
        page: no,
        y: line.y,
        text: line.text,
      });
    if (candidates.length >= 600) break;
  }
  if (owner !== readerUserId || key !== docKey || material !== pdf)
    throw new Error(trUI('Document changed', '文献已切换'));
  return candidates.slice(0, 600);
}

function flowImageAnchor(image, page, box) {
  image.dataset.flowSourcePage = page;
  image.dataset.flowSourceBox = JSON.stringify(box);
  image.draggable = false;
}
function syncFlowBoxMode() {
  bilingualView?.classList.toggle('flow-box-mode', formulaBoxMode || visualBoxMode);
  bilingualView?.classList.toggle('flow-formula-box-mode', formulaBoxMode);
  if (bilingualActive && (formulaBoxMode || visualBoxMode)) void openFlowRegionPicker();
  else closeFlowRegionPicker();
}
function closeFlowRegionPicker() {
  const picker = flowRegionPicker;
  if (!picker) return;
  flowRegionPicker = null;
  cancelFlowBox();
  picker.node.remove();
  document.querySelector('.document-side').classList.remove('flow-region-open');
  if (flowAlive(picker.flow)) {
    const page = picker.flow.pages.get(picker.origin?.page),
      item = page?.items.find((item) => !item.node.hidden && item.block.ids.join(',') === picker.origin?.ids);
    if (item)
      bilingualView.scrollTop +=
        item.node.getBoundingClientRect().top -
        bilingualView.getBoundingClientRect().top -
        (picker.origin.offset ?? 48);
    else bilingualView.scrollTop = picker.readingScroll;
    flowCurrentPage();
  }
}
function flowRegionExit() {
  if (formulaBoxMode) setFormulaBoxMode(false, false);
  if (visualBoxMode) setVisualBoxMode(false, false);
  closeFlowRegionPicker();
}
function flowFormulaRegion(page, rect) {
  if (!pdf || !documentApproved || asking) return;
  setFormulaBoxMode(true, false);
  if (bilingualActive && Number.isInteger(page) && page >= 1 && page <= pdf.numPages)
    void openFlowRegionPicker({ page, box: Array.isArray(rect) ? rect : [rect.x, rect.y, rect.w, rect.h] });
}
async function openFlowRegionPicker(hint = null) {
  if (!flowAlive(bilingualFlow)) return;
  const validHint =
    hint &&
    Number.isInteger(hint.page) &&
    hint.page >= 1 &&
    hint.page <= pdf.numPages &&
    Array.isArray(hint.box) &&
    hint.box.length === 4 &&
    hint.box.every(Number.isFinite)
      ? hint
      : null;
  if (flowRegionPicker) {
    if (validHint)
      await loadFlowRegionPage(flowRegionPicker, validHint.page, validHint.box[1], validHint.box);
    return;
  }
  const flow = bilingualFlow,
    root = bilingualView.getBoundingClientRect(),
    kind = formulaBoxMode ? 'formula' : 'visual',
    visible = [...bilingualView.querySelectorAll('img[data-flow-source-page]')].filter((image) => {
      const b = image.getBoundingClientRect();
      return b.bottom > root.top + 52 && b.top < root.bottom;
    });
  const preferred = visible.filter((image) =>
      image.closest(kind === 'formula' ? '.flow-block.equation' : '.flow-block.figure,.flow-block.table'),
    ),
    images = preferred.length ? preferred : visible;
  images.sort(
    (a, b) =>
      Math.abs(a.getBoundingClientRect().top - root.top - 70) -
      Math.abs(b.getBoundingClientRect().top - root.top - 70),
  );
  const target = images[0],
    selectedPart =
      kind === 'formula' && selected?.boxFormula && selected.page === bilingualPageNo
        ? selected.pages?.find((part) => part.page === selected.page)
        : null,
    selectedBox = selectedPart?.rects?.[0],
    explicit =
      validHint ||
      (selectedBox
        ? { page: selected.page, box: [selectedBox.x, selectedBox.y, selectedBox.w, selectedBox.h] }
        : null),
    page = explicit?.page || (target ? Number(target.dataset.flowSourcePage) : bilingualPageNo),
    box =
      explicit?.box ||
      (target
        ? JSON.parse(target.dataset.flowSourceBox)
        : [0, readerNavigation?.capture()?.ratio || 0, 1, 1]);
  const node = document.createElement('section');
  node.className = 'flow-region-picker';
  node.setAttribute('aria-label', trUI('Select on original page', '自由框选原页'));
  node.innerHTML = trUI(
    '<div class="flow-region-head"><strong>Select on original page</strong><button type="button" data-region-prev aria-label="Select on previous page">‹</button><span class="flow-region-page"></span><button type="button" data-region-next aria-label="Select on next page">›</button><button type="button" class="flow-region-close">Back to bilingual</button></div><div class="flow-region-hint">Drag to include captions, table notes or adjacent text. Move to an edge to extend.</div><div class="flow-region-scroll"><div class="flow-region-sheet"><img alt="Original page selection" draggable="false"></div></div>',
    '<div class="flow-region-head"><strong>自由框选原页</strong><button type="button" data-region-prev aria-label="框选上一页">‹</button><span class="flow-region-page"></span><button type="button" data-region-next aria-label="框选下一页">›</button><button type="button" class="flow-region-close">返回双语</button></div><div class="flow-region-hint">拖动框选，可包含图注、表注和相邻文字；拖到上下边缘可继续扩展。</div><div class="flow-region-scroll"><div class="flow-region-sheet"><img alt="原页自由框选区域" draggable="false"></div></div>',
  );
  if (kind === 'formula') {
    node.querySelector('strong').textContent = trUI('Select equation', '自由框选公式');
    node.querySelector('.flow-region-hint').textContent = trUI(
      'Select the equation and any surrounding lines. Drag to an edge to extend.',
      '在完整原页上拖动，可包含上下文或连续几行公式；拖到上下边缘可继续扩展。',
    );
  }
  const readingPage = flow.pages.get(bilingualPageNo),
    readingItem = readingPage?.items.find(
      (item) => !item.node.hidden && item.node.getBoundingClientRect().bottom > root.top + 48,
    ),
    origin = {
      page: bilingualPageNo,
      ids: readingItem?.block.ids.join(','),
      offset: readingItem?.node.getBoundingClientRect().top - root.top,
    };
  const picker = {
    node,
    flow,
    kind,
    origin,
    readingScroll: bilingualView.scrollTop,
    page,
    version: 0,
    image: node.querySelector('img'),
    scroll: node.querySelector('.flow-region-scroll'),
    label: node.querySelector('.flow-region-page'),
  };
  flowRegionPicker = picker;
  document.querySelector('.document-side').appendChild(node);
  document.querySelector('.document-side').classList.add('flow-region-open');
  node.querySelector('.flow-region-close').addEventListener('click', flowRegionExit);
  node
    .querySelector('[data-region-prev]')
    .addEventListener('click', () => void loadFlowRegionPage(picker, picker.page - 1));
  node
    .querySelector('[data-region-next]')
    .addEventListener('click', () => void loadFlowRegionPage(picker, picker.page + 1));
  node.addEventListener('pointerdown', (event) => {
    if (event.button === 0 && event.target === picker.image) beginFlowBox(event);
  });
  node.addEventListener('pointerup', (event) => {
    if (flowBoxDrag) void finishFlowBox(event);
  });
  await loadFlowRegionPage(picker, page, box[1], kind === 'formula' ? box : null);
}
async function loadFlowRegionPage(picker, no, ratio = 0, reference = null) {
  if (picker !== flowRegionPicker || no < 1 || no > pdf.numPages) return;
  flowBoxVersion++;
  cancelFlowBox();
  picker.node.querySelector('.flow-region-reference')?.remove();
  const version = ++picker.version;
  picker.page = no;
  picker.image.removeAttribute('src');
  picker.label.textContent = trUI('p. ', '第 ') + no + trUI('  · Opening', ' 页 · 正在打开');
  picker.node.querySelector('[data-region-prev]').disabled = no === 1;
  picker.node.querySelector('[data-region-next]').disabled = no === pdf.numPages;
  try {
    await flowEnsurePage(no);
    if (picker !== flowRegionPicker || version !== picker.version || !flowAlive(picker.flow)) return;
    flowImageAnchor(picker.image, no, [0, 0, 1, 1]);
    picker.image.src = pageVisualImage(no);
    await picker.image.decode();
    if (picker !== flowRegionPicker || version !== picker.version) return;
    picker.label.textContent = trUI('p. ', '第 ') + no + ' / ' + pdf.numPages + trUI('', ' 页');
    picker.scroll.scrollTop = Math.max(0, ratio * picker.image.getBoundingClientRect().height - 72);
    if (reference && reference[2] < 0.99 && reference[3] < 0.99) {
      const frame = document.createElement('div');
      frame.className = 'flow-region-reference';
      Object.assign(frame.style, {
        left: reference[0] * 100 + '%',
        top: reference[1] * 100 + '%',
        width: reference[2] * 100 + '%',
        height: reference[3] * 100 + '%',
      });
      picker.image.parentElement.appendChild(frame);
    }
  } catch (_e) {
    if (picker === flowRegionPicker && version === picker.version)
      picker.label.textContent = trUI(
        'Could not open page. Try another page.',
        '此页暂时无法打开，请切换页码重试',
      );
  }
}
function flowRegionScrollDrag(drag) {
  if (drag.scrollFrame || !flowRegionPicker || drag.image !== flowRegionPicker.image) return;
  const step = () => {
    drag.scrollFrame = 0;
    if (flowBoxDrag !== drag || !flowRegionPicker || !drag.pointer) return;
    const box = flowRegionPicker.scroll.getBoundingClientRect(),
      dy = drag.pointer.y < box.top + 28 ? -16 : drag.pointer.y > box.bottom - 28 ? 16 : 0;
    if (!dy) return;
    const before = flowRegionPicker.scroll.scrollTop;
    flowRegionPicker.scroll.scrollTop += dy;
    paintFlowBox(drag, flowBoxRect(drag, drag.pointer.x, drag.pointer.y));
    if (before !== flowRegionPicker.scroll.scrollTop) drag.scrollFrame = requestAnimationFrame(step);
  };
  drag.scrollFrame = requestAnimationFrame(step);
}
function flowGraphicBox(flow, no, rect) {
  const candidates = [];
  for (const page of flow.pages.values())
    for (const item of page.items)
      if (['figure', 'table'].includes(item.block.kind))
        for (const image of item.node.querySelectorAll('img[data-flow-source-page]')) {
          if (Number(image.dataset.flowSourcePage) !== no) continue;
          const box = JSON.parse(image.dataset.flowSourceBox),
            area =
              Math.max(0, Math.min(rect.x + rect.w, box[0] + box[2]) - Math.max(rect.x, box[0])) *
              Math.max(0, Math.min(rect.y + rect.h, box[1] + box[3]) - Math.max(rect.y, box[1]));
          if (area > 0) candidates.push({ box, area });
        }
  candidates.sort((a, b) => b.area - a.area);
  return candidates[0]?.box || null;
}
function flowUnionRect(rect, box) {
  const x = Math.min(rect.x, box[0]),
    y = Math.min(rect.y, box[1]);
  return {
    x,
    y,
    w: Math.max(rect.x + rect.w, box[0] + box[2]) - x,
    h: Math.max(rect.y + rect.h, box[1] + box[3]) - y,
  };
}
function flowMarkRegionSelection(drag, rect) {
  drag.draft.remove();
  clearFlowBoxPreview();
  const page = drag.flow.pages.get(drag.sourcePage),
    root = bilingualView.getBoundingClientRect(),
    item =
      page?.items.find(
        (item) => !item.node.hidden && item.node.getBoundingClientRect().bottom > root.top + 50,
      ) || page?.items[0],
    parent = item?.node.querySelector('.flow-pair-head') || page?.node.querySelector('header');
  if (!parent) return;
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'flow-region-selection';
  marker.textContent = trUI('Area selected · Adjust', '已框选原页区域 · 调整');
  marker.title = trUI('p. ', '第 ') + drag.sourcePage + trUI('  · Select again', ' 页，可重新框选');
  marker.addEventListener('click', () => {
    setVisualBoxMode(true, false);
    if (flowRegionPicker) void loadFlowRegionPage(flowRegionPicker, drag.sourcePage, rect.y);
  });
  parent.appendChild(marker);
  flowBoxPreview = marker;
}

function clearFlowBoxPreview() {
  flowBoxPreview?.remove();
  flowBoxPreview = null;
}
function flowSourceRect(box, rect) {
  return { x: box[0] + rect.x * box[2], y: box[1] + rect.y * box[3], w: rect.w * box[2], h: rect.h * box[3] };
}
function flowBoxRect(drag, x, y) {
  const box = drag.image.getBoundingClientRect();
  return formulaBoxRect(
    {
      state: { wrap: drag.image },
      startX: box.left + drag.startPoint.x * box.width,
      startY: box.top + drag.startPoint.y * box.height,
    },
    x,
    y,
  );
}
function paintFlowBox(drag, rect) {
  const image = drag.image.getBoundingClientRect(),
    parent = drag.draft.parentElement.getBoundingClientRect();
  Object.assign(drag.draft.style, {
    left: image.left - parent.left + rect.x * image.width + 'px',
    top: image.top - parent.top + rect.y * image.height + 'px',
    width: rect.w * image.width + 'px',
    height: rect.h * image.height + 'px',
  });
}
function cancelFlowBox(kind) {
  const drag = flowBoxDrag;
  if (!drag || (kind && drag.kind !== kind)) return;
  flowBoxDrag = null;
  drag.draft.remove();
  if (drag.scrollFrame) cancelAnimationFrame(drag.scrollFrame);
  try {
    drag.image.releasePointerCapture(drag.pointerId);
  } catch (_e) {}
}
function beginFlowBox(event) {
  if (!bilingualActive || !flowAlive(bilingualFlow)) return;
  event.preventDefault();
  flowSelectionDragging = false;
  const image = event.target.closest('img[data-flow-source-page]');
  if (!image || !image.complete || !image.naturalWidth) {
    showError(
      trUI('Draw a box over a figure or equation in the original.', '请在双语页的原文图表或公式上拖动框选。'),
      'info',
    );
    return;
  }
  const sourceBox = JSON.parse(image.dataset.flowSourceBox),
    sourcePage = Number(image.dataset.flowSourcePage),
    kind = formulaBoxMode ? 'formula' : 'visual';
  if (image !== flowRegionPicker?.image) {
    void openFlowRegionPicker({ page: sourcePage, box: sourceBox });
    showError(trUI('Drag to select on the full page.', '已展开完整原页，可在这里自由框选。'), 'info');
    return;
  }
  flowRegionPicker.node.querySelector('.flow-region-reference')?.remove();
  clearSelection();
  const draft = document.createElement('div');
  draft.className = 'flow-box-draft ' + kind;
  image.parentElement.appendChild(draft);
  const bounds = image.getBoundingClientRect();
  flowBoxDrag = {
    image,
    sourceBox,
    sourcePage,
    kind,
    draft,
    pointerId: event.pointerId,
    startPoint: {
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    },
    flow: bilingualFlow,
    version: flowBoxVersion,
    region: flowRegionPicker?.image === image,
  };
  paintFlowBox(flowBoxDrag, { x: 0, y: 0, w: 0, h: 0 });
  image.setPointerCapture?.(event.pointerId);
}
async function finishFlowBox(event) {
  const drag = flowBoxDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  event.preventDefault();
  const local = flowBoxRect(drag, event.clientX, event.clientY),
    bounds = drag.image.getBoundingClientRect(),
    rect = flowSourceRect(drag.sourceBox, local);
  flowBoxDrag = null;
  if (drag.scrollFrame) cancelAnimationFrame(drag.scrollFrame);
  try {
    drag.image.releasePointerCapture(drag.pointerId);
  } catch (_e) {}
  if (!drag.image.isConnected || !flowAlive(drag.flow)) {
    drag.draft.remove();
    return;
  }
  if (local.w * bounds.width < 36 || local.h * bounds.height < 24) {
    drag.draft.remove();
    showError(
      trUI(
        'Drag over a larger area. Selection mode is still on.',
        '请拖出足够大的范围，框选模式仍保持开启。',
      ),
      'info',
    );
    return;
  }
  try {
    await flowEnsurePage(drag.sourcePage);
    if (!flowAlive(drag.flow) || drag.version !== flowBoxVersion) {
      drag.draft.remove();
      return;
    }
    const state = pageStates.get(drag.sourcePage),
      details = formulaBoxTextDetails(state, rect),
      raw = details.text;
    if (
      drag.kind === 'formula' &&
      details.clippedProseRows &&
      mixedFormulaBoxSelection({ boxFormula: true, rawText: raw, text: raw })
    ) {
      drag.draft.remove();
      showError(
        trUI('Include full lines or select just the equation.', '请将选中的正文行框完整，或只框住公式。'),
        'info',
      );
      return;
    }
    const graphic =
        drag.kind === 'visual' && drag.region ? flowGraphicBox(drag.flow, drag.sourcePage, rect) : null,
      wholeGraphic =
        drag.kind === 'visual' && !!(graphic || drag.image.closest('.flow-block.figure,.flow-block.table')),
      sourceRect = graphic
        ? flowUnionRect(rect, graphic)
        : wholeGraphic
          ? flowSourceRect(drag.sourceBox, { x: 0, y: 0, w: 1, h: 1 })
          : rect;
    const text =
        raw ||
        (drag.kind === 'formula' ? trUI('Equations', '公式') : trUI('figure', '图表')) +
          trUI('Crop (p. ', '截图选区（第 ') +
          drag.sourcePage +
          trUI(' )', ' 页）'),
      part = {
        page: drag.sourcePage,
        text,
        rawText: text,
        rects: [sourceRect],
        quads: visualBoxQuads(state, sourceRect),
        omittedFootnotes: 0,
      };
    selected = {
      page: drag.sourcePage,
      endPage: drag.sourcePage,
      text,
      rawText: text,
      pages: [part],
      omittedFootnotes: 0,
      characterCount: text.length,
      boxFormula: drag.kind === 'formula',
      boxVisual: drag.kind === 'visual',
      manualVisualBox: drag.kind === 'visual',
      focusRect: wholeGraphic ? rect : null,
    };
    if (drag.region) {
      if (drag.kind === 'visual') flowMarkRegionSelection(drag, rect);
      else drag.draft.remove();
    } else {
      clearFlowBoxPreview();
      flowBoxPreview = drag.draft;
      flowBoxPreview.classList.add('selected');
      paintFlowBox(drag, local);
    }
    paintSelectionPreview(drag.sourcePage, true);
    updateScope();
    if (drag.kind === 'formula') {
      setFormulaBoxMode(false, false);
      await extractFormula(selected);
    } else {
      setVisualBoxMode(false, false);
      rememberVisualFocus(selected);
      switchPanel('chat');
      els.q.focus();
      showError(
        trUI('Selection ready. Ask a question on the right.', '已保留框选范围，可在右侧提问。'),
        'success',
      );
    }
  } catch (error) {
    drag.draft.remove();
    if (flowAlive(drag.flow))
      showError(
        error.message ||
          trUI('Could not read this selection. Select the area again.', '选区暂时无法读取，请重新框选。'),
        'error',
      );
  }
}
document.addEventListener(
  'pointermove',
  (event) => {
    const drag = flowBoxDrag;
    if (drag && event.pointerId === drag.pointerId) {
      event.preventDefault();
      drag.pointer = { x: event.clientX, y: event.clientY };
      paintFlowBox(drag, flowBoxRect(drag, event.clientX, event.clientY));
      flowRegionScrollDrag(drag);
    }
  },
  true,
);
document.addEventListener(
  'pointerup',
  (event) => {
    if (flowBoxDrag) void finishFlowBox(event);
  },
  true,
);
document.addEventListener(
  'mouseup',
  (event) => {
    if (flowBoxDrag)
      void finishFlowBox({
        pointerId: flowBoxDrag.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        preventDefault: () => event.preventDefault(),
      });
  },
  true,
);
document.addEventListener('pointercancel', () => cancelFlowBox(), true);
window.addEventListener('resize', () => {
  flowBoxVersion++;
  cancelFlowBox();
  clearFlowBoxPreview();
});
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape') {
      flowBoxVersion++;
      cancelFlowBox();
      if (flowRegionPicker) flowRegionExit();
      else clearFlowBoxPreview();
    }
  },
  true,
);
function flowLocateOriginal(page, block) {
  const row = (page.rows || []).find((row) => block.ids.includes(row.id) && row.id.startsWith('r'));
  const no = page.no;
  setBilingualMode(false);
  syncReaderToolbar();
  void flowEnsurePage(no).then(() =>
    requestAnimationFrame(() => {
      if (pdf && pageNo === no && !bilingualActive) scrollReaderPage(no, { ratio: row?.box[1] ?? 0 });
    }),
  );
}
function flowAlive(flow) {
  return (
    !!flow &&
    flow === bilingualFlow &&
    !flow.closed &&
    bilingualActive &&
    flow.owner === readerUserId &&
    flow.doc === docKey
  );
}
function flowMutate(flow, change) {
  if (!flowAlive(flow)) return;
  const top = bilingualView.getBoundingClientRect().top,
    anchor =
      flowBoxDrag?.image ||
      [...bilingualPaper.querySelectorAll('.flow-block')].find(
        (node) => !node.hidden && node.getBoundingClientRect().bottom > top + 50,
      ) ||
      flow.pages.get(bilingualPageNo)?.node ||
      [...bilingualPaper.querySelectorAll('.flow-page')].find(
        (node) => node.getBoundingClientRect().bottom > top + 50,
      ),
    before = anchor?.getBoundingClientRect().top;
  change();
  if (anchor?.isConnected && !anchor.hidden && Number.isFinite(before))
    bilingualView.scrollTop += anchor.getBoundingClientRect().top - before;
}
function flowQueue(flow, id, task) {
  if (!flowAlive(flow) || flow.queued.has(id)) return;
  flow.queued.add(id);
  flow.queue.push({ id, task });
  flow.queue.sort((a, b) => Number(b.id.startsWith('b:')) - Number(a.id.startsWith('b:')));
  flowDrain(flow);
}
function flowDrain(flow) {
  const priority = (job) => {
    const no = Number(job.id.split(':')[1]);
    return (
      Math.abs(no - bilingualPageNo) * 10 + (no < bilingualPageNo ? 5 : 0) + (job.id.startsWith('b:') ? 1 : 0)
    );
  };
  flow.queue.sort((a, b) => priority(a) - priority(b));
  while (flowAlive(flow) && flow.active < 2 && flow.queue.length) {
    const job = flow.queue.shift();
    flow.active++;
    Promise.resolve()
      .then(job.task)
      .catch(() => {})
      .finally(() => {
        flow.active--;
        flow.queued.delete(job.id);
        flowDrain(flow);
      });
  }
}
async function flowRequest(flow, payload) {
  if (!flowAlive(flow)) throw new Error(trUI('Bilingual view closed', '已关闭双语'));
  return flowRequestOnce(flow, payload);
}
async function flowEnsurePage(no) {
  const state = pageStates.get(no);
  if (!state || !pdf) throw new Error(trUI('Page not open', '这一页尚未打开'));
  if (state.rendered) return;
  await renderPage(no);
  const started = Date.now();
  while (!state.rendered && state.renderingGeneration) {
    if (Date.now() - started > 9000)
      throw new Error(trUI('Page is loading slowly. Try again.', '这一页打开较慢，可重试'));
    await delay(50);
  }
  if (!state.rendered) throw new Error(trUI('Could not read page', '这一页暂时无法读取'));
}
async function flowTextRows(no, prefix, limit = Infinity, fromEnd = false) {
  const { viewport, content } = await flowPageMaterial(no),
    lines = [];
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const matrix = pdfjsLib.Util.transform(viewport.transform, item.transform),
      font = Math.hypot(matrix[2], matrix[3]) || item.height || 10,
      vertical = Math.abs(matrix[1]) > Math.abs(matrix[0]) * 2;
    const style = content.styles?.[item.fontName] || {},
      ascent = Math.max(1, Number(style.ascent) || 1),
      descent = Math.max(0.24, -Number(style.descent) || 0.24);
    let x = matrix[4],
      y = matrix[5] - font * ascent,
      w = Math.max(0.1, item.width),
      h = font * (ascent + descent);
    if (vertical) {
      const node = [...pageStates.get(no).layer.querySelectorAll('span')].find(
          (node) => node.textContent === item.str,
        ),
        rect = node?.getBoundingClientRect(),
        wrap = pageStates.get(no).wrap.getBoundingClientRect();
      if (rect) {
        x = ((rect.left - wrap.left) / wrap.width) * viewport.width;
        y = ((rect.top - wrap.top) / wrap.height) * viewport.height;
        w = (rect.width / wrap.width) * viewport.width;
        h = (rect.height / wrap.height) * viewport.height;
      }
    }
    const box = [
        Math.max(0, x / viewport.width),
        Math.max(0, y / viewport.height),
        Math.min(1, w / viewport.width),
        Math.min(1, h / viewport.height),
      ],
      baseline = matrix[5] / viewport.height;
    let line = vertical
      ? null
      : lines.find(
          (line) =>
            !line.vertical &&
            (Math.abs(line.baseline - baseline) < 0.0025 ||
              (Math.min(font, line.fontSize) < Math.max(font, line.fontSize) * 0.9 &&
                Math.abs(line.box[1] - box[1]) < 0.004)) &&
            box[0] - (line.box[0] + line.box[2]) < 0.02 &&
            line.box[0] - (box[0] + box[2]) < 0.02,
        );
    if (!line) {
      line = { parts: [], box: box.slice(), baseline, vertical, fontKey: item.fontName, fontSize: font };
      lines.push(line);
    }
    if (font > line.fontSize) {
      line.fontSize = font;
      line.fontKey = item.fontName;
      line.baseline = baseline;
    }
    line.parts.push({ text: item.str, x: box[0] });
    const right = Math.max(line.box[0] + line.box[2], box[0] + box[2]),
      bottom = Math.max(line.box[1] + line.box[3], box[1] + box[3]);
    line.box[0] = Math.min(line.box[0], box[0]);
    line.box[1] = Math.min(line.box[1], box[1]);
    line.box[2] = Math.min(1, right - line.box[0]);
    line.box[3] = Math.min(1, bottom - line.box[1]);
  }
  const state = pageStates.get(no);
  if (state?.rendered) buildTextRows(state);
  const bounds = state?.wrap.getBoundingClientRect();
  for (const line of lines) {
    const cy = bounds ? bounds.top + (line.box[1] + line.box[3] / 2) * bounds.height : 0,
      region = state?.localColumnRegions?.find((r) => cy >= r.top && cy <= r.bottom),
      gutters = region ? [region.gutter] : state?.columnGutters || [],
      center = bounds ? bounds.left + (line.box[0] + line.box[2] / 2) * bounds.width : 0;
    line.column = !line.vertical && line.box[2] < 0.6 ? gutters.filter((x) => center >= x).length : 0;
  }
  const values = lines
    .sort((a, b) => a.column - b.column || a.box[1] - b.box[1] || a.box[0] - b.box[0])
    .map((line) => ({
      text: line.parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      box: line.box,
      column: line.column,
      font_key: line.fontKey,
      font_size: Math.min(80, line.fontSize),
      emphasis: false,
      orientation: line.vertical ? 'vertical' : 'horizontal',
    }));
  const chosen = fromEnd ? values.slice(-limit) : values.slice(0, limit);
  return chosen.map((row, index) => ({ ...row, id: prefix + String(index + 1).padStart(3, '0') }));
}
function flowSource(block, rows, no) {
  const source = document.createElement('div');
  source.className = 'bilingual-source';
  if (block.contents_entry) {
    source.textContent = block.source;
    return source;
  }
  if (block.box) {
    const canvas = pageStates.get(no).canvas,
      [x, y, w, h] = block.box,
      out = document.createElement('canvas'),
      scale = Math.min(1, 1500 / (canvas.width * w));
    out.width = Math.max(1, Math.round(canvas.width * w * scale));
    out.height = Math.max(1, Math.round(canvas.height * h * scale));
    out
      .getContext('2d')
      .drawImage(
        canvas,
        x * canvas.width,
        y * canvas.height,
        w * canvas.width,
        h * canvas.height,
        0,
        0,
        out.width,
        out.height,
      );
    const image = document.createElement('img');
    image.className = 'flow-source-image';
    flowImageAnchor(image, no, block.box);
    image.alt =
      block.kind === 'table' ? trUI('Original table', '原文表格') : trUI('Original figure', '原文图形');
    image.src = out.toDataURL('image/png');
    source.appendChild(image);
    return source;
  }
  const lookup = new Map(rows.map((row) => [row.id, row])),
    fragments = block.ids.filter((id) => {
      const text = lookup.get(id)?.text || '';
      return text.length > 0 && text.length < 6;
    }).length;
  if (!['equation', 'author'].includes(block.kind) && !/[∈∑∫∂α-ωΑ-Ω]/u.test(block.source) && fragments < 3) {
    source.textContent = block.source;
    return source;
  }
  let groups = [];
  for (const id of block.ids) {
    const row = lookup.get(id);
    if (!row) continue;
    const page = id.startsWith('p') ? no - 1 : id.startsWith('n') ? no + 1 : no;
    let group = groups.at(-1);
    if (!group || group.page !== page || group.column !== row.column) {
      group = { page, column: row.column, rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }
  let complete = true;
  for (const group of groups) {
    const canvas = pageStates.get(group.page)?.canvas;
    if (!canvas?.width) {
      complete = false;
      break;
    }
    const boxes = group.rows.map((row) => row.box),
      x = Math.max(0, Math.min(...boxes.map((b) => b[0])) - 0.008),
      y = Math.max(0, Math.min(...boxes.map((b) => b[1])) - 0.007),
      right = Math.min(1, Math.max(...boxes.map((b) => b[0] + b[2])) + 0.008),
      bottom = Math.min(1, Math.max(...boxes.map((b) => b[1] + b[3])) + 0.007),
      chosen = new Set(group.rows.map((row) => row.id)),
      other = rows.filter(
        (row) =>
          !chosen.has(row.id) &&
          row.column === group.column &&
          (row.id.startsWith('p') ? no - 1 : row.id.startsWith('n') ? no + 1 : no) === group.page,
      ),
      first = Math.min(...boxes.map((b) => b[1])),
      last = Math.max(...boxes.map((b) => b[1] + b[3])),
      before = other
        .filter((row) => row.box[1] < first && row.box[0] < right && row.box[0] + row.box[2] > x)
        .sort((a, b) => b.box[1] - a.box[1])[0],
      after = other
        .filter(
          (row) =>
            row.box[1] > first &&
            row.box[1] + row.box[3] > last &&
            row.box[0] < right &&
            row.box[0] + row.box[2] > x,
        )
        .sort((a, b) => a.box[1] - b.box[1])[0],
      cropY = before ? Math.min(first, Math.max(y, before.box[1] + before.box[3] + 0.0005)) : y,
      cropBottom = after ? Math.max(last, Math.min(bottom, after.box[1] - 0.0005)) : bottom,
      out = document.createElement('canvas'),
      width = (right - x) * canvas.width,
      height = (cropBottom - cropY) * canvas.height,
      scale = Math.min(1, 1500 / width);
    out.width = Math.max(1, Math.round(width * scale));
    out.height = Math.max(1, Math.round(height * scale));
    out
      .getContext('2d')
      .drawImage(canvas, x * canvas.width, cropY * canvas.height, width, height, 0, 0, out.width, out.height);
    const image = document.createElement('img');
    image.className = 'flow-source-image';
    flowImageAnchor(image, group.page, [x, cropY, right - x, cropBottom - cropY]);
    image.alt =
      block.kind === 'equation' ? trUI('Original equation and number', '原文公式及编号') : block.source;
    image.src = out.toDataURL('image/png');
    source.appendChild(image);
  }
  if (!complete || !source.childNodes.length) source.textContent = block.source;
  return source;
}
async function flowTranslationImage(node) {
  const images = [...node.querySelectorAll('img')];
  if (!images.length) return '';
  await Promise.all(images.map((image) => (image.complete ? Promise.resolve() : image.decode())));
  if (images.length === 1) return images[0].src;
  const width = Math.max(...images.map((i) => i.naturalWidth)),
    height = images.reduce((sum, i) => sum + i.naturalHeight + 8, 0),
    scale = Math.min(1, 1500 / width, 3000 / height),
    canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = 0;
  for (const image of images) {
    ctx.drawImage(image, 0, y, image.naturalWidth * scale, image.naturalHeight * scale);
    y += (image.naturalHeight + 8) * scale;
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}
function flowRenderTranslation(node, value) {
  // Reuse the reader's safe math renderer; cached and fresh text use one path.
  renderDocumentProseContent(node, value);
  for (const fallback of node.querySelectorAll('.math-fallback'))
    fallback.textContent = unicodeMathProse(fallback.dataset.translationMath);
  academicReader?.translationChanged(node, value);
}
function flowTranslationKey(flow, block) {
  return flow.owner + '|' + flow.doc + '|t:' + block.kind + '|' + block.source;
}
function flowApplyDuplicates(flow, no) {
  const previous = flow.pages.get(no - 1),
    current = flow.pages.get(no);
  if (!previous?.layout || !current?.layout) return;
  for (const item of current.items) {
    if (!item.block.ids.some((id) => id.startsWith('p'))) continue;
    const texts = item.block.ids
      .filter((id) => id.startsWith('r'))
      .map((id) => current.rows.find((r) => r.id === id)?.text || '');
    const duplicate = previous.layout.blocks.some((block) => {
      const carried = block.ids
        .filter((id) => id.startsWith('n'))
        .map((id) => previous.rows.find((r) => r.id === id)?.text || '');
      return (
        texts.length &&
        texts.length === carried.length &&
        texts.every((text, index) => text === carried[index])
      );
    });
    item.node.hidden = duplicate;
  }
}

function flowGraphicRegions(operators, ops, viewport) {
  const multiply = pdfjsLib.Util.transform,
    regions = [],
    paths = [],
    stack = [];
  let matrix = [1, 0, 0, 1, 0, 0],
    fill = '#000000',
    stroke = '#000000';
  const box = (bounds, m = matrix) => {
    const t = multiply(viewport.transform, m),
      points = [
        [bounds[0], bounds[1]],
        [bounds[2], bounds[1]],
        [bounds[0], bounds[3]],
        [bounds[2], bounds[3]],
      ].map(([x, y]) => [
        (t[0] * x + t[2] * y + t[4]) / viewport.width,
        (t[1] * x + t[3] * y + t[5]) / viewport.height,
      ]),
      x = Math.max(0, Math.min(...points.map((p) => p[0]))),
      y = Math.max(0, Math.min(...points.map((p) => p[1]))),
      right = Math.min(1, Math.max(...points.map((p) => p[0]))),
      bottom = Math.min(1, Math.max(...points.map((p) => p[1])));
    return [x, y, Math.max(0, right - x), Math.max(0, bottom - y)];
  };
  const image = (m = matrix) => {
      const b = box([0, 0, 1, 1], m);
      if (b[2] > 0.015 && b[3] > 0.015 && b[2] * b[3] > 0.001 && !(b[2] > 0.94 && b[3] > 0.94))
        regions.push({ box: b, bitmap: true });
    },
    pale = (color) => /^#(?:f[8-f]){3}$/i.test(String(color));
  for (let i = 0; i < operators.fnArray.length; i++) {
    const fn = operators.fnArray[i],
      a = operators.argsArray[i] || [];
    if (fn === ops.save || fn === ops.paintFormXObjectBegin || fn === ops.beginGroup) {
      stack.push({ matrix: matrix.slice(), fill, stroke });
      const m = fn === ops.paintFormXObjectBegin ? a[0] : fn === ops.beginGroup ? a[0]?.matrix : null;
      if (m) matrix = multiply(matrix, m);
    } else if (fn === ops.restore || fn === ops.paintFormXObjectEnd || fn === ops.endGroup) {
      const state = stack.pop();
      if (state) ({ matrix, fill, stroke } = state);
    } else if (fn === ops.transform) matrix = multiply(matrix, a);
    else if (fn === ops.setFillRGBColor || fn === ops.setFillColor) fill = a[0];
    else if (fn === ops.setStrokeRGBColor || fn === ops.setStrokeColor) stroke = a[0];
    else if (
      fn === ops.paintImageXObject ||
      fn === ops.paintInlineImageXObject ||
      fn === ops.paintImageMaskXObject
    )
      image();
    else if (fn === ops.paintImageXObjectRepeat || fn === ops.paintImageMaskXObjectRepeat) {
      const positions = a[3] || [];
      for (let j = 0; j < positions.length; j += 2)
        image(multiply(matrix, [a[1], 0, 0, a[2], positions[j], positions[j + 1]]));
    } else if (fn === ops.paintInlineImageXObjectGroup) {
      for (const part of a[1] || []) if (part.transform) image(multiply(matrix, part.transform));
    } else if (
      fn === ops.constructPath &&
      a[2]?.length === 4 &&
      a[0] !== ops.endPath &&
      paths.length < 2500
    ) {
      const color = [ops.stroke, ops.closeStroke].includes(a[0]) ? stroke : fill;
      if (pale(color)) continue;
      const b = box(Array.from(a[2]));
      if (b[2] > 0 && b[3] > 0) paths.push({ box: b, bitmap: false });
    }
  }
  const overlap = (a, b, gap = 0.012) =>
      a[0] <= b[0] + b[2] + gap &&
      b[0] <= a[0] + a[2] + gap &&
      a[1] <= b[1] + b[3] + gap &&
      b[1] <= a[1] + a[3] + gap,
    join = (a, b) => {
      const x = Math.min(a[0], b[0]),
        y = Math.min(a[1], b[1]);
      return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
    };
  const group = (values) => {
    const groups = [];
    for (const value of values.sort((a, b) => a.box[1] - b.box[1])) {
      let current = { ...value, box: value.box.slice() };
      for (let i = groups.length - 1; i >= 0; i--)
        if (overlap(current.box, groups[i].box)) {
          current.box = join(current.box, groups[i].box);
          groups.splice(i, 1);
        }
      groups.push(current);
    }
    return groups;
  };
  const bitmaps = group(regions),
    vectors = group(paths).filter(
      (r) =>
        r.box[2] > 0.08 &&
        r.box[3] > 0.035 &&
        r.box[2] * r.box[3] > 0.008 &&
        !bitmaps.some((b) => overlap(b.box, r.box, 0)),
    );
  return [...bitmaps, ...vectors].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
}
async function flowNativeGraphics(flow, no) {
  if (!flow.graphics) flow.graphics = new Map();
  if (!flow.graphics.has(no)) {
    const material = pdf;
    flow.graphics.set(
      no,
      (async () => {
        const page = await material.getPage(no),
          operators = await page.getOperatorList();
        return flowGraphicRegions(operators, pdfjsLib.OPS, page.getViewport({ scale: 1 }));
      })().catch(() => []),
    );
  }
  return flow.graphics.get(no);
}
function flowPreserveGraphics(value, rows, no, regions) {
  if (!regions.length) return value;
  const lookup = new Map(rows.map((row) => [row.id, row])),
    blocks = value.blocks.map((block) => ({ ...block, ids: block.ids.slice(), box: block.box?.slice() })),
    sourceRows = (block) =>
      block.ids
        .filter((id) => id.startsWith('r'))
        .map((id) => lookup.get(id))
        .filter(Boolean),
    overlap = (a, b) =>
      Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
      Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])),
    union = (a, b) => {
      const x = Math.min(a[0], b[0]),
        y = Math.min(a[1], b[1]);
      return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
    };
  for (const region of regions) {
    let raw = (region.box || region).slice();
    if (region.bitmap === false) {
      const protectedIds = new Set(
          blocks
            .filter((block) => ['caption', 'figure', 'heading', 'footnote', 'author'].includes(block.kind))
            .flatMap((block) => block.ids),
        ),
        frame = [Math.max(0, raw[0] - 0.04), Math.max(0, raw[1] - 0.04), raw[2] + 0.08, raw[3] + 0.08];
      for (const row of rows)
        if (
          row.id.startsWith('r') &&
          !protectedIds.has(row.id) &&
          row.text.length <= 80 &&
          overlap(row.box, frame) > 0
        )
          raw = union(raw, row.box);
    }
    const graphic = [Math.max(0, raw[0] - 0.003), Math.max(0, raw[1] - 0.003), 0, 0];
    graphic[2] = Math.min(1, raw[0] + raw[2] + 0.003) - graphic[0];
    graphic[3] = Math.min(1, raw[1] + raw[3] + 0.003) - graphic[1];
    const existing = blocks
      .filter(
        (block) =>
          ['figure', 'table'].includes(block.kind) &&
          block.box &&
          overlap(block.box, raw) > 0.05 * raw[2] * raw[3],
      )
      .sort((a, b) => overlap(b.box, raw) - overlap(a.box, raw))[0];
    if (existing) {
      existing.box = union(existing.box, graphic);
      continue;
    }
    const near = blocks
      .filter((block) => ['figure', 'caption'].includes(block.kind))
      .map((block) => ({ block, rows: sourceRows(block) }))
      .filter(
        (item) =>
          item.rows.length &&
          item.rows.some((row) => row.box[0] < raw[0] + raw[2] && row.box[0] + row.box[2] > raw[0]) &&
          item.rows.every((row) => row.box[1] >= raw[1] + raw[3] - 0.01) &&
          Math.min(...item.rows.map((row) => row.box[1])) < raw[1] + raw[3] + 0.1,
      )
      .sort((a, b) => Math.min(...a.rows.map((r) => r.box[1])) - Math.min(...b.rows.map((r) => r.box[1])))[0];
    if (region.bitmap === false && !near) continue;
    if (near?.block.kind === 'figure') {
      near.block.kind = 'caption';
      near.block.nativeCaption = true;
      delete near.block.box;
    }
    const rowInside = (row) => overlap(row.box, raw) > 0;
    for (const block of blocks) {
      if (['figure', 'table', 'author'].includes(block.kind)) continue;
      const removed = sourceRows(block).filter(rowInside);
      if (!removed.length) continue;
      block.ids = block.ids.filter((id) => !removed.some((row) => row.id === id));
      block.source = block.ids.map((id) => lookup.get(id)?.text || '').join(' ');
    }
    const imageRows = rows.filter((row) => row.id.startsWith('r') && rowInside(row)),
      native = {
        kind: 'figure',
        ids: [...imageRows.map((row) => row.id), 'g' + no + '-' + raw.map((n) => n.toFixed(6)).join('-')],
        box: graphic,
        source: imageRows.map((row) => row.text).join(' '),
        names: [],
        nativeGraphic: true,
      };
    let index = near ? blocks.indexOf(near.block) : -1;
    if (index < 0) {
      index = blocks.findIndex((block) => {
        const r = sourceRows(block);
        if (!r.length) return false;
        const y = Math.min(...r.map((row) => row.box[1]));
        const horizontal = r.some((row) => row.box[0] < raw[0] + raw[2] && row.box[0] + row.box[2] > raw[0]);
        return horizontal && y >= raw[1] - 0.005;
      });
    }
    if (index < 0) index = blocks.length;
    blocks.splice(index, 0, native);
  }
  return { ...value, blocks: blocks.filter((block) => block.box || block.ids.length) };
}

function flowShowLayout(flow, page, value) {
  if (!flow.sample) value = flowPreserveGraphics(value, page.rows, page.no, page.nativeGraphics || []);
  page.layout = value;
  page.status = 'ready';
  page.items = [];
  flowMutate(flow, () => {
    page.node.classList.add('ready');
    page.body.replaceChildren();
    for (const block of value.blocks) {
      const article = document.createElement('article');
      if (block.contents_entry)
        article.style.setProperty(
          '--contents-level',
          String(Math.min(3, (block.source.match(/^\d+((?:\.\d+)*)/)?.[1].match(/\./g) || []).length)),
        );
      article.className =
        'bilingual-block flow-block ' + block.kind + (block.contents_entry ? ' flow-contents-entry' : '');
      const label = document.createElement('div'),
        locator = document.createElement('button');
      const name = block.contents_entry
        ? trUI('Contents', '目录')
        : {
            paragraph: trUI('Text', '正文'),
            heading: trUI('Heading', '标题'),
            caption: trUI('Caption', '图表说明'),
            footnote: trUI('Footnote', '脚注'),
            author: trUI('Authors', '作者信息'),
            equation: trUI('Equations', '公式'),
            figure: trUI('Figure', '图'),
            table: trUI('Table', '表'),
            unresolved: trUI('Original', '原文'),
          }[block.kind] || trUI('Original', '原文');
      label.className = 'flow-pair-head';
      label.appendChild(
        document.createTextNode(
          name +
            (block.kind === 'paragraph' && !block.contents_entry
              ? ' ' +
                (page.items.filter((item) => item.block.kind === 'paragraph' && !item.block.contents_entry)
                  .length +
                  1)
              : '') +
            trUI(' · p. ', ' · 第 ') +
            [
              ...(block.ids.some((id) => id.startsWith('p')) ? [page.no - 1] : []),
              page.no,
              ...(block.ids.some((id) => id.startsWith('n')) ? [page.no + 1] : []),
            ].join('–') +
            trUI('', ' 页'),
        ),
      );
      locator.type = 'button';
      locator.className = 'flow-source-link';
      locator.textContent = trUI('View page', '查看原页');
      locator.addEventListener('click', () => flowLocateOriginal(page, block));
      label.appendChild(locator);
      article.appendChild(label);
      const original = flowSource(block, page.rows, page.no);
      article.appendChild(original);
      if (block.page_label) {
        const number = document.createElement('span');
        number.className = 'flow-contents-page';
        number.textContent = block.page_label;
        original.appendChild(number);
      }
      if (block.kind === 'equation' && original.querySelector('img[data-flow-source-page]')) {
        const expand = document.createElement('button');
        expand.type = 'button';
        expand.className = 'flow-source-link flow-formula-expand';
        expand.textContent = trUI('Select equation', '自由框选公式');
        expand.addEventListener('click', () => {
          const image =
            [...original.querySelectorAll('img[data-flow-source-page]')].find((image) => {
              const box = image.getBoundingClientRect(),
                root = bilingualView.getBoundingClientRect();
              return box.bottom > root.top + 48 && box.top < root.bottom;
            }) || original.querySelector('img[data-flow-source-page]');
          flowFormulaRegion(Number(image.dataset.flowSourcePage), JSON.parse(image.dataset.flowSourceBox));
        });
        label.insertBefore(expand, locator);
      }
      const item = {
        block,
        node: article,
        status: 'source',
        page,
        sourceImage: block.ids.every((id) => id.startsWith('r'))
          ? original.querySelector('img')?.src || ''
          : '',
      };
      if (block.kind === 'unresolved' || block.reuse_pending) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'flow-retry';
        retry.textContent = block.reuse_pending
          ? trUI('Retry missing translations', '重试缺失译文')
          : trUI('Retry passage', '重试这一段');
        retry.addEventListener('click', () => void flowRetryLayout(flow, page, block, retry));
        article.appendChild(retry);
        item.status = 'unresolved';
      } else if (!['author', 'equation', 'figure', 'table'].includes(block.kind) && !block.nativeCaption) {
        const zh = document.createElement('div');
        zh.className = 'bilingual-translation flow-translation';
        zh.textContent = trUI('Waiting for translation…', '等待翻译…');
        item.translation = zh;
        const cached = block.zh || bilingualCache.get(flowTranslationKey(flow, block));
        if (cached) {
          bilingualCache.set(flowTranslationKey(flow, block), cached);
          flowRenderTranslation(zh, cached);
          item.status = 'ready';
          zh.classList.add('ready');
        }
        article.appendChild(zh);
      }
      if (
        original.querySelector('img') &&
        ['paragraph', 'heading', 'caption', 'footnote'].includes(block.kind)
      ) {
        original.title = trUI(
          'Double-click to select a paragraph, ask, annotate or bookmark',
          '双击可选中整段，提问、写批注或插入书签',
        );
        original.addEventListener('dblclick', (event) => {
          if (formulaBoxMode || visualBoxMode || event.target.closest('button') || !flowAlive(flow)) return;
          event.preventDefault();
          const range = document.createRange();
          range.selectNodeContents(original);
          selected = flowSelectionTarget(flow, range, true);
          if (selected) {
            updateScope();
            switchPanel('chat');
            showTools(original.getBoundingClientRect());
          }
        });
      }
      page.items.push(item);
      page.body.appendChild(article);
    }
    page.message.textContent = '';
    flowApplyDuplicates(flow, page.no);
    flowApplyDuplicates(flow, page.no + 1);
  });
  readerNavigation?.decorateFlow(page);
  academicReader?.renderPage(flow, page);
  for (const item of page.items)
    if (item.translation && item.status !== 'ready') flow.blockObserver.observe(item.node);
}
async function flowRetryLayout(flow, page, block, button) {
  if (!flowAlive(flow) || button.disabled || page.retryInProgress) return;
  if (!flow.sample && !apiReady('bilingual')) return;
  page.retryInProgress = true;
  button.disabled = true;
  button.textContent = trUI('Preparing…', '正在准备…');
  try {
    const focus = block.reuse_pending ? null : block.ids.filter((id) => id.startsWith('r'));
    const value = await flowRequest(flow, { ...page.layoutRequest, ...(focus ? { focus_ids: focus } : {}) });
    if (!flowAlive(flow)) return;
    if (focus) {
      const ids = new Set(focus);
      value.blocks = [...page.layout.blocks.filter((b) => !b.ids.some((id) => ids.has(id))), ...value.blocks];
      const order = new Map(page.rows.map((r, i) => [r.id, i]));
      value.blocks.sort(
        (a, b) =>
          Math.min(...a.ids.map((id) => order.get(id) ?? 1e6)) -
          Math.min(...b.ids.map((id) => order.get(id) ?? 1e6)),
      );
    }
    value.rows = page.rows;
    value.contents_batch = page.layout.contents_batch || value.contents_batch;
    bilingualCache.set(flow.owner + '|' + flow.doc + '|p:' + page.no, value);
    flowShowLayout(flow, page, value);
  } catch (error) {
    if (flowAlive(flow)) {
      button.disabled = false;
      button.textContent = block.reuse_pending
        ? trUI('Retry missing translations', '重试缺失译文')
        : trUI('Retry passage', '重试这一段');
      showError(
        error.message || trUI('No translation yet. Try again later.', '这段暂未生成译文，可稍后重试。'),
        'error',
      );
    }
  } finally {
    page.retryInProgress = false;
  }
}
async function flowTranslateContents(flow, page) {
  if (page.contentsTask) return page.contentsTask;
  page.contentsTask = (async () => {
    const items = page.items.filter(
      (i) => i.translation && i.status !== 'ready' && i.block.contents_id && !i.block.reuse_pending,
    );
    if (!items.length) return;
    for (const item of items) {
      item.status = 'working';
      item.translation.textContent = trUI('Translating…', '正在翻译…');
    }
    try {
      const data = await flowRequest(flow, {
        action: 'translate_contents',
        page: page.no,
        entries: items.map((i) => ({ id: i.block.contents_id, source: i.block.source })),
      });
      if (!flowAlive(flow)) return;
      if (
        items.some(
          (i) =>
            typeof data.translations?.[i.block.contents_id] !== 'string' ||
            !data.translations[i.block.contents_id].trim(),
        )
      )
        throw new Error(trUI('Outline translation incomplete', '目录译文尚未完整生成'));
      flowMutate(flow, () => {
        for (const item of items) {
          const zh = data.translations[item.block.contents_id];
          bilingualCache.set(flowTranslationKey(flow, item.block), zh);
          item.status = 'ready';
          flowRenderTranslation(item.translation, zh);
          item.translation.classList.add('ready');
        }
      });
    } catch (error) {
      if (flowAlive(flow))
        for (const item of items) {
          item.status = 'failed';
          item.translation.textContent =
            error.message || trUI('Outline translation unavailable', '目录译文未生成');
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'flow-retry';
          retry.textContent = trUI('Retry outline translation', '重试目录翻译');
          retry.addEventListener('click', () => void flowTranslateContents(flow, page));
          item.translation.appendChild(retry);
        }
    } finally {
      page.contentsTask = null;
    }
  })();
  return page.contentsTask;
}
async function flowLoadPage(flow, page) {
  if (!flowAlive(flow) || page.status !== 'idle') return;
  const bounds = page.node.getBoundingClientRect(),
    root = bilingualView.getBoundingClientRect();
  if (
    page.no !== bilingualPageNo &&
    page.no !== bilingualPageNo + 1 &&
    (bounds.bottom < root.top - 400 || bounds.top > root.bottom + 400)
  )
    return;
  page.status = 'working';
  page.message.textContent = trUI('Preparing paragraph translations…', '正在准备逐段译文…');
  try {
    await flowEnsurePage(page.no);
    if (!flowAlive(flow)) return;
    flowMutate(flow, () => {
      if (!page.preview.src) {
        const canvas = pageStates.get(page.no).canvas;
        page.preview.width = canvas.width;
        page.preview.height = canvas.height;
        page.preview.src = pageVisualImage(page.no);
      }
    });
    page.nativeGraphics = await flowNativeGraphics(flow, page.no);
    if (!flowAlive(flow)) return;
    const memory = bilingualCache.get(flow.owner + '|' + flow.doc + '|p:' + page.no);
    if (memory && memory.blocks.every((b) => b.kind !== 'unresolved' && !b.reuse_pending)) {
      page.rows = memory.rows;
      flowShowLayout(flow, page, memory);
      return;
    }
    const current = await flowTextRows(page.no, 'r');
    if (!flowAlive(flow)) return;
    page.rows = current;
    page.layoutRequest = { action: 'layout', page: page.no, current_rows: current };
    const value = await flowRequest(flow, page.layoutRequest);
    if (!flowAlive(flow)) return;
    value.rows = page.rows;
    bilingualCache.set(flow.owner + '|' + flow.doc + '|p:' + page.no, value);
    flowShowLayout(flow, page, value);
  } catch (error) {
    if (!flowAlive(flow)) return;
    page.status = 'failed';
    page.message.textContent =
      error.message || trUI('Translation failed. Original retained.', '翻译失败，已保留原文。');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'flow-retry';
    retry.textContent = trUI('Retry page', '重试本页');
    retry.addEventListener('click', () => {
      if (!flow.sample && !apiReady()) return;
      page.status = 'idle';
      retry.remove();
      flowQueue(flow, 'p:' + page.no, () => flowLoadPage(flow, page));
    });
    page.message.appendChild(retry);
  }
}
async function flowTranslate(flow, item) {
  if (item.page.layout?.contents_batch && item.block.contents_id)
    return flowTranslateContents(flow, item.page);
  const bounds = item.node.getBoundingClientRect(),
    root = bilingualView.getBoundingClientRect();
  if (
    !flowAlive(flow) ||
    item.node.hidden ||
    item.status === 'ready' ||
    item.status === 'working' ||
    bounds.bottom < root.top - 400 ||
    bounds.top > root.bottom + 400
  )
    return;
  item.status = 'working';
  item.translation.textContent = trUI('Translating passage…', '正在翻译这一段…');
  try {
    const data = await flowRequest(flow, {
      action: 'translate',
      page: item.page.no,
      source: item.block.source,
      kind: item.block.kind,
      names: item.block.names || [],
      source_image: await flowTranslationImage(item.node.querySelector('.bilingual-source')),
    });
    if (!flowAlive(flow)) return;
    if (typeof data.zh !== 'string' || !data.zh.trim())
      throw new Error(trUI('Incomplete translation', '这段译文尚未完整生成'));
    bilingualCache.set(flowTranslationKey(flow, item.block), data.zh);
    item.status = 'ready';
    flowMutate(flow, () => {
      flowRenderTranslation(item.translation, data.zh);
      item.translation.classList.add('ready');
    });
  } catch (error) {
    if (!flowAlive(flow)) return;
    item.status = 'failed';
    item.translation.textContent = error.message || trUI('Translation incomplete', '这段翻译未完成');
    const retry = document.createElement('button');
    retry.className = 'flow-retry';
    retry.type = 'button';
    retry.textContent = trUI('Retry', '重试这段');
    retry.addEventListener('click', () => {
      item.status = 'source';
      flowQueue(flow, 'b:' + item.page.no + ':' + item.block.ids.join(','), () => flowTranslate(flow, item));
    });
    item.translation.appendChild(retry);
  }
}

// Keep native bilingual text selection while anchoring questions to PDF evidence.
function flowRangeText(range, node) {
  if (!range.intersectsNode(node) || node.querySelector('img')) return '';
  const clip = document.createRange();
  clip.selectNodeContents(node);
  if (node.contains(range.startContainer)) clip.setStart(range.startContainer, range.startOffset);
  if (node.contains(range.endContainer)) clip.setEnd(range.endContainer, range.endOffset);
  const fragment = clip.cloneContents();
  fragment.querySelectorAll('.katex-mathml,.formula-scroll-cue').forEach((node) => node.remove());
  return fragment.textContent.trim();
}
function flowSelectionTarget(flow, range, whole = false) {
  const sources = [],
    quotes = [],
    parts = new Map();
  for (const page of flow.pages.values())
    for (const item of page.items) {
      if (item.node.hidden || !range.intersectsNode(item.node)) continue;
      const original =
          whole && item.node.querySelector('.bilingual-source img')
            ? item.block.source
            : flowRangeText(range, item.node.querySelector('.bilingual-source')),
        translated =
          !whole && item.status === 'ready' && item.translation ? flowRangeText(range, item.translation) : '';
      if (!original && !translated) continue;
      sources.push(translated ? item.block.source : original);
      if (translated) quotes.push(translated);
      const rows = new Map((page.rows || []).map((row) => [row.id, row]));
      for (const id of item.block.ids) {
        const row = rows.get(id),
          no = id.startsWith('p') ? page.no - 1 : id.startsWith('n') ? page.no + 1 : page.no;
        if (!row || no < 1 || no > pdf.numPages) continue;
        let part = parts.get(no);
        if (!part) {
          part = { page: no, text: '', rawText: '', rects: [], quads: [], rows: new Set() };
          parts.set(no, part);
        }
        const key = row.box.join(',') + '|' + row.text;
        if (part.rows.has(key)) continue;
        part.rows.add(key);
        const [x, y, w, h] = row.box,
          rect = { x, y, w, h };
        part.rects.push(rect);
        if (pageStates.get(no)?.viewport) part.quads.push(...visualBoxQuads(pageStates.get(no), rect));
        part.text += (part.text ? ' ' : '') + row.text;
        part.rawText = part.text;
      }
    }
  const rawText = sources.join('\n\n').trim(),
    bilingualQuote = quotes.join('\n\n').trim(),
    pages = [...parts.values()].sort((a, b) => a.page - b.page);
  if (!rawText || !pages.length) return null;
  for (const part of pages) delete part.rows;
  return {
    page: pages[0].page,
    endPage: pages.at(-1).page,
    text: rawText,
    rawText,
    pages,
    bilingualSelection: true,
    bilingualQuote,
    documentKey: flow.doc,
    owner: flow.owner,
    omittedFootnotes: 0,
    characterCount: bilingualQuote.length || rawText.length,
    tooLong: rawText.length + bilingualQuote.length > MAX_SELECTION_CHARACTERS,
  };
}
let flowSelectionDragging = false;
function syncFlowSelection(clearCollapsed = false, translate = false) {
  const flow = bilingualFlow,
    selection = window.getSelection();
  if (!flow || !flowAlive(flow) || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!bilingualPaper.contains(range.startContainer) || !bilingualPaper.contains(range.endContainer)) return;
  if (range.collapsed) {
    if (clearCollapsed && selected?.bilingualSelection) clearSelection();
    return;
  }
  const target = flowSelectionTarget(flow, range);
  if (!target) return;
  selected = target;
  clearVisualFocusAnchor();
  updateScope();
  switchPanel('chat');
  const boxes = [...range.getClientRects()],
    root = bilingualView.getBoundingClientRect(),
    visible = boxes.filter((box) => box.bottom > root.top && box.top < root.bottom),
    box = (visible.length ? visible : boxes)[0];
  if (box) showTools(box);
  if (translate && liveTranslateEnabled && !target.tooLong) {
    const current = currentLiveTranslationTarget();
    if (current) void startLiveTranslation(current);
  }
}
bilingualView.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || event.target.closest('button')) return;
  if (formulaBoxMode || visualBoxMode) {
    beginFlowBox(event);
    return;
  }
  flowSelectionDragging = true;
  els.tools.classList.remove('show');
});
document.addEventListener('pointerup', () => {
  if (!flowSelectionDragging) return;
  flowSelectionDragging = false;
  setTimeout(() => syncFlowSelection(true, true), 0);
});
document.addEventListener('pointercancel', () => {
  flowSelectionDragging = false;
});
bilingualView.addEventListener('keyup', () => syncFlowSelection());
document.addEventListener('selectionchange', () => {
  if (!bilingualActive || flowSelectionDragging) return;
  clearTimeout(syncFlowSelection.timer);
  syncFlowSelection.timer = setTimeout(() => syncFlowSelection(), 80);
});

function flowCurrentPage() {
  if (!flowAlive(bilingualFlow) || flowRegionPicker) return;
  const top = bilingualView.getBoundingClientRect().top + bilingualView.clientHeight * 0.25;
  let current = bilingualPageNo;
  for (const [no, page] of bilingualFlow.pages) {
    if (page.node.getBoundingClientRect().top <= top) current = no;
    else break;
  }
  // A short final translation may never reach the top quarter of the viewport.
  if (
    bilingualView.scrollTop > 1 &&
    bilingualView.scrollTop + bilingualView.clientHeight >= bilingualView.scrollHeight - 1
  )
    current = pdf.numPages;
  if (current !== bilingualPageNo) {
    bilingualPageNo = pageNo = current;
    updatePageLabel();
    updateScope();
    $('bilingualpageno').textContent = current + ' / ' + pdf.numPages;
    scheduleReadingRecord();
  }
  for (const [no, state] of pageStates)
    if (
      Math.abs(no - current) > 4 &&
      state.rendered &&
      !state.renderingGeneration &&
      ![no - 1, no, no + 1].some((i) => bilingualFlow.pages.get(i)?.status === 'working')
    )
      unloadPage(no);
  const page = bilingualFlow.pages.get(current);
  if (page?.status === 'idle')
    flowQueue(bilingualFlow, 'p:' + current, () => flowLoadPage(bilingualFlow, page));
}
bilingualView.addEventListener('scroll', () => {
  els.tools.classList.remove('show');
  if (!flowCurrentPage.frame)
    flowCurrentPage.frame = requestAnimationFrame(() => {
      flowCurrentPage.frame = 0;
      flowCurrentPage();
    });
});
function startBilingualFlow(no) {
  const flow = {
    owner: readerUserId,
    doc: docKey,
    closed: false,
    pages: new Map(),
    queue: [],
    queued: new Set(),
    active: 0,
    requests: new Map(),
    textRows: new Map(),
    sample: useDemo(),
    approved: false,
  };
  if (!bilingualActive || flow.owner !== readerUserId || flow.doc !== docKey) return;
  bilingualFlow = flow;
  bilingualPaper.replaceChildren();
  flow.blockObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          const page = flow.pages.get(Number(entry.target.closest('.flow-page')?.dataset.page)),
            item = page?.items.find((item) => item.node === entry.target);
          if (item && item.status === 'source')
            flowQueue(flow, 'b:' + page.no + ':' + item.block.ids.join(','), () => flowTranslate(flow, item));
        }
    },
    { root: bilingualView, rootMargin: '400px 0px' },
  );
  for (let page = 1; page <= pdf.numPages; page++) {
    const node = document.createElement('section'),
      header = document.createElement('header'),
      message = document.createElement('span'),
      body = document.createElement('div'),
      preview = document.createElement('img');
    node.className = 'flow-page';
    node.dataset.page = page;
    header.textContent = trUI('p. ', '第 ') + page + trUI('', ' 页');
    message.className = 'flow-page-status';
    header.appendChild(message);
    body.className = 'flow-page-body';
    preview.className = 'flow-page-preview';
    flowImageAnchor(preview, page, [0, 0, 1, 1]);
    preview.alt = trUI('p. ', '第 ') + page + trUI('  · Original', ' 页原文');
    if (pageStates.get(page)?.rendered) {
      const canvas = pageStates.get(page).canvas;
      preview.width = canvas.width;
      preview.height = canvas.height;
      preview.src = pageVisualImage(page);
    }
    body.appendChild(preview);
    node.append(header, body);
    bilingualPaper.appendChild(node);
    flow.pages.set(page, { no: page, node, body, preview, message, status: 'idle', items: [] });
  }
  bilingualView.scrollTop +=
    flow.pages.get(no).node.getBoundingClientRect().top - bilingualView.getBoundingClientRect().top - 48;
  bilingualPageNo = pageNo = no;
  updatePageLabel();
  updateScope();
  $('bilingualpageno').textContent = no + ' / ' + pdf.numPages;
  flowQueue(flow, 'p:' + no, () => flowLoadPage(flow, flow.pages.get(no)));
  const initialTop = bilingualView.scrollTop;
  flow.pageObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          const page = flow.pages.get(Number(entry.target.dataset.page));
          if (page?.no < no && bilingualView.scrollTop >= initialTop - 100) continue;
          if (page?.status === 'idle' && page.no === bilingualPageNo)
            flowQueue(flow, 'p:' + page.no, () => flowLoadPage(flow, page));
        }
    },
    { root: bilingualView, rootMargin: '400px 0px' },
  );
  for (const page of flow.pages.values()) flow.pageObserver.observe(page.node);
  readerNavigation?.sync();
  syncFlowBoxMode();
}
function setBilingualMode(on) {
  if (on && !bilingualAllowed) return;
  if (on && !useDemo() && !isConfigured()) {
    const prefix = targetLanguage() === 'zh' ? 'paragraph:' : 'en:paragraph:';
    if (!Object.keys(active?.translations || {}).some((k) => k.startsWith(prefix))) {
      apiReady('bilingual');
      return;
    }
  }
  clearSelection();
  flowSelectionDragging = false;
  const was = bilingualActive;
  bilingualActive = !!on && !!pdf && bilingualAllowed;
  bilingualButton.setAttribute('aria-pressed', String(bilingualActive));
  bilingualButton.textContent = bilingualAllowed
    ? trUI('Bilingual', '双语')
    : bilingualActive
      ? trUI('Close bilingual view', '关闭双语')
      : trUI('Bilingual reading', '双语阅读');
  $('bilingualloading').hidden = true;
  if (bilingualActive) {
    setVisualBoxMode(false, false);
    setFormulaBoxMode(false, false);
    document.querySelector('.document-side').classList.add('bilingual-reading');
    // Measure the final toolbar and reading width before positioning the target page.
    academicReader?.modeChanged();
    startBilingualFlow(pageNo);
  } else {
    closeFlowRegionPicker();
    bilingualRun++;
    const flow = bilingualFlow;
    if (flow) {
      flow.closed = true;
      flow.pageObserver?.disconnect();
      flow.blockObserver?.disconnect();
      flow.queue = [];
      for (const [rid, controller] of flow.requests) {
        controller.abort();
      }
    }
    document.querySelector('.document-side').classList.remove('bilingual-reading');
    bilingualFlow = null;
    if (pdf && was) {
      const target = bilingualPageNo,
        key = docKey;
      pageNo = target;
      updatePageLabel();
      requestAnimationFrame(() => {
        if (pdf && docKey === key && !bilingualActive) scrollReaderPage(target);
      });
    }
  }
  renderFormulaList();
  if (!bilingualActive) academicReader?.modeChanged();
}
bilingualButton.addEventListener('click', () => {
  if (pdf && bilingualAllowed && !bilingualButton.disabled) {
    academicReader?.setView('bilingual');
    syncReaderToolbar();
  }
});

function bilingualBoundaryImage(no, edge) {
  const source = pageStates.get(no)?.canvas;
  if (!source?.width || !source?.height) return '';
  const height = Math.round(source.height * 0.5),
    from = edge === 'bottom' ? source.height - height : 0,
    scale = Math.min(1, 1200 / source.width, 650 / height),
    out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * scale));
  out.height = Math.max(1, Math.round(height * scale));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, from, source.width, height, 0, 0, out.width, out.height);
  try {
    return out.toDataURL('image/jpeg', 0.68);
  } catch (_e) {
    return '';
  }
}

readerNavigation = createReaderNavigation({
  readBooks: () => active?.bookmarks || [],
  saveBooks: (books) => {
    if (active) {
      active.bookmarks = books;
      saveReadingRecord();
    }
  },
  host: document.querySelector('.document-side'),
  originalViewer: els.viewer,
  state: () => ({
    owner: readerUserId,
    doc: docKey,
    pdf,
    page: bilingualActive ? bilingualPageNo : pageNo,
    bilingual: bilingualActive,
    flow: bilingualFlow,
    view: bilingualView,
    pages: pageStates,
    removed: currentRecordRemoved,
  }),
  status: showError,
  scopeChanged: closeNoteEditor,
  snapshot: annotationTargetSnapshot,
  clearSelection,
  ensurePage: flowEnsurePage,
  ensurePreview: flowEnsurePreview,
  nativePage: flowPageMaterial,
  transform: pdfjsLib.Util.transform,
  setPage: (no) => {
    pageNo = no;
    if (bilingualActive) {
      bilingualPageNo = no;
    }
    updatePageLabel();
    updateScope();
    if (bilingualActive) $('bilingualpageno').textContent = no + ' / ' + pdf.numPages;
    scheduleReadingRecord();
  },
  scrollOriginal: (no, ratio) => {
    const p = pageStates.get(no);
    if (p) els.viewer.scrollTop = Math.max(0, p.wrap.offsetTop + p.wrap.offsetHeight * ratio - 45);
  },
  syncPage: flowCurrentPage,
  translateOutline: async (items) => {
    const owner = readerUserId,
      key = docKey,
      sections = [];
    for (let offset = 0; offset < items.length; offset += 40) {
      if (owner !== readerUserId || key !== docKey) throw new Error(trUI('Document changed', '文献已切换'));
      const candidates = items.slice(offset, offset + 40).map((item, index) => ({
        id: 'h' + String(index + 1).padStart(4, '0'),
        page: item.page,
        y: item.y,
        text: item.original,
      }));
      const translated = await readerOutlineRequest(candidates, { translateTitles: true });
      for (const item of translated)
        sections.push({ ...item, id: 'h' + String(offset + Number(item.id.slice(1))).padStart(4, '0') });
    }
    return sections;
  },
  resolveOutline: async (material) => {
    return readerOutlineRequest(await readerOutlineCandidates(material));
  },
});

$('noteeditorbookmark').addEventListener('click', () =>
  readerNavigation.addBookmark(noteEditorState?.target, els.noteEditorInput.value),
);
function mountReaderNavigation() {
  const side = document.querySelector('.document-side'),
    navigation = side?.querySelector('.reader-navigation');
  if (!navigation) return;
  const host = side.classList.contains('reader-toolbar-owner')
    ? side.querySelector('#readerbetatoolbar .rt-actions')
    : side.querySelector('.docbar');
  if (host && navigation.parentElement !== host) {
    const more = host.querySelector('#readerbetamore')?.closest('.rt-anchor');
    host.insertBefore(navigation, more || null);
  }
}
mountReaderNavigation();
const navigationSide = document.querySelector('.document-side');
if (navigationSide)
  new MutationObserver(mountReaderNavigation).observe(navigationSide, {
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
  });
// Presentation adapter for the existing PDF/paragraph pipeline. No network calls.
function createAcademicBilingualUI(api) {
  const rawTranslations = new WeakMap(),
    bindings = new WeakMap();
  const graphicCache = new Map();
  let graphicTail = Promise.resolve();
  let view = 'bilingual',
    assistant = false,
    scope = '',
    returnPoint = null,
    restorePoint = null,
    toolbarTask = 0;
  const icon = {
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4"/>',
    translation: '<path d="M4 5h12M10 3v3M6 6c1 5 4 8 9 10M14 6c-1 5-4 8-9 10M14 21l4-10 4 10M15 18h6"/>',
    locate: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/><circle cx="12" cy="12" r="4"/>',
    chat: '<path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z"/><path d="M7 8h9M7 12h6"/>',
    full: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
  };
  function button(label, shape, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'academic-icon';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon[shape] + '</svg>';
    b.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      action(b);
    });
    return b;
  }
  function state() {
    return api.state();
  }
  function visibleAnchor() {
    const s = state();
    return s.active ? api.capture() : null;
  }
  function mutate(change) {
    const s = state();
    if (s.active && s.flow) api.mutate(s.flow, change);
    else change();
  }
  function setAssistant(open) {
    assistant = !!open;
    document.body.classList.toggle('academic-assistant-open', assistant && state().active);
    document.querySelector('.academic-assistant-toggle')?.setAttribute('aria-expanded', String(assistant));
  }
  function original() {
    const s = state();
    if (!s.active) return;
    returnPoint = visibleAnchor();
    restorePoint = returnPoint;
    api.setActive(false);
    if (returnPoint) requestAnimationFrame(() => void api.locate(returnPoint));
  }
  function setView(next) {
    const s = state();
    if (!s.pdf || !s.allowed) return;
    if (s.active && view === next) return;
    const previous = visibleAnchor();
    view = next;
    if (!s.active) api.setActive(true);
    if (!state().active) return;
    mutate(() => document.body.classList.toggle('academic-translation-only', view === 'translation'));
    syncToolbar();
    if (previous)
      requestAnimationFrame(() => {
        if (state().active && state().flow === s.flow) void api.locate(previous);
      });
  }
  function modeChanged() {
    const s = state();
    if (s.active && !document.body.classList.contains('academic-reading')) {
      const viewer = document.getElementById('viewer');
      document
        .querySelector('.document-side')
        .style.setProperty('--academic-native-width', viewer.getBoundingClientRect().width + 'px');
    }
    document.body.classList.toggle('academic-reading', s.active);
    document.body.classList.toggle('academic-translation-only', s.active && view === 'translation');
    document.body.classList.toggle('academic-assistant-open', s.active && assistant);
    if (!s.active)
      document
        .querySelectorAll('.academic-actions-open')
        .forEach((n) => n.classList.remove('academic-actions-open'));
    syncToolbar();
  }
  function syncToolbar() {
    if (toolbarTask) return;
    toolbarTask = requestAnimationFrame(() => {
      toolbarTask = 0;
      const s = state(),
        bar = document.querySelector('.document-side.reader-toolbar-owner #readerbetatoolbar'),
        fallback = document.querySelector('.docbar'),
        host = bar || fallback;
      if (!host) return;
      if (s.allowed) {
        let only = document.getElementById('academic-translation-only');
        if (!only) {
          only = document.createElement('button');
          only.id = 'academic-translation-only';
          only.type = 'button';
          only.textContent = trUI('Translated', '仅译文');
          only.addEventListener('click', () => setView('translation'));
        }
        let modes = host.querySelector('#reading-modes');
        if (!modes) {
          modes = document.createElement('div');
          modes.id = 'reading-modes';
          modes.setAttribute('role', 'group');
          const anchor = $('bilingualtoggle');
          anchor.before(modes);
          modes.append(anchor);
        }
        modes.setAttribute('aria-label', trUI('Reading view', '阅读方式'));
        const bilingual = document.getElementById('bilingualtoggle');
        if (only.parentElement !== modes) modes.appendChild(only);
        only.hidden = !s.allowed || !s.pdf;
        only.disabled = !s.pdf || bilingual.disabled;
        if (!bar && !document.getElementById('academic-original')) {
          const b = document.createElement('button');
          b.id = 'academic-original';
          b.type = 'button';
          b.textContent = trUI('Original', '原文');
          b.addEventListener('click', original);
          modes.insertBefore(b, bilingual);
        }
        const orig = $('academic-original');
        orig.disabled = !s.pdf;
        orig.setAttribute('aria-pressed', String(!s.active));
        orig.title = trUI('Original PDF. No AI request.', '查看原始 PDF，不请求 AI。');
        bilingual.textContent = trUI('Bilingual', '双语对照');
        only.textContent = trUI('Translation', '仅译文');
        bilingual.title = trUI(
          'Read the original followed by its translation.',
          '每段原文下方显示对应译文。',
        );
        only.title = trUI(
          'Hide the original only where a translation is ready.',
          '只收起已译段落的原文，图表和未译内容保留。',
        );
        const hint = document.querySelector('.bilingual-reader-bar strong');
        if (hint && s.active) {
          const note =
            view === 'translation'
              ? trUI('Translation · Originals remain where untranslated', '仅译文 · 未译内容仍显示原文')
              : trUI('Bilingual · Translation below each passage', '双语对照 · 每段原文下方显示译文');
          hint.textContent = (useDemo() ? trUI('Sample · No API needed · ', '免密钥示例 · ') : '') + note;
        }
        only.setAttribute('aria-pressed', String(s.active && view === 'translation'));
        bilingual.setAttribute('aria-pressed', String(s.active && view === 'bilingual'));
      }
      const actions = bar?.querySelector('.rt-actions') || host;
      if (!actions.querySelector('.academic-assistant-toggle')) {
        const existing = document.querySelector('.academic-assistant-toggle');
        if (existing) actions.insertBefore(existing, actions.querySelector('.rt-anchor') || null);
        else {
          const b = button(trUI('Reading assistant', 'AI 伴读'), 'chat', () => setAssistant(!assistant));
          b.classList.add('academic-assistant-toggle');
          b.setAttribute('aria-expanded', String(assistant));
          actions.insertBefore(b, actions.querySelector('.rt-anchor') || null);
        }
      }
      if (document.fullscreenEnabled && !actions.querySelector('.academic-fullscreen')) {
        const existing = document.querySelector('.academic-fullscreen');
        if (existing) actions.insertBefore(existing, actions.querySelector('.rt-anchor') || null);
        else {
          const b = button(trUI('Full screen', '全屏阅读'), 'full', async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await document.documentElement.requestFullscreen();
            } catch {
              api.status(
                trUI('Full screen is unavailable in this browser.', '当前浏览器暂不支持全屏阅读。'),
                'info',
              );
            }
          });
          b.classList.add('academic-fullscreen');
          actions.insertBefore(b, actions.querySelector('.rt-anchor') || null);
        }
      }
      const first = host.querySelector('#readerbetaoriginal');
      if (first && !first.dataset.academicOriginal) {
        first.dataset.academicOriginal = '1';
        first.addEventListener(
          'click',
          (event) => {
            if (state().active) {
              event.preventDefault();
              event.stopImmediatePropagation();
              original();
            }
          },
          true,
        );
      }
      const closeHost = document.querySelector('.assistant-head');
      if (closeHost && !closeHost.querySelector('.academic-assistant-close')) {
        const b = button(trUI('Close assistant', '关闭 AI 伴读'), 'close', () => setAssistant(false));
        b.classList.add('academic-assistant-close');
        closeHost.appendChild(b);
      }
    });
  }
  function raw(item) {
    return rawTranslations.get(item.translation) || api.translation(item) || '';
  }
  async function copy(text, b) {
    try {
      await navigator.clipboard.writeText(text);
      const old = b.getAttribute('aria-label');
      b.setAttribute('aria-label', trUI('Copied', '已复制'));
      b.classList.add('copied');
      setTimeout(() => {
        b.setAttribute('aria-label', old);
        b.classList.remove('copied');
      }, 1200);
    } catch {
      api.status(trUI('Copy failed. Try again.', '复制未完成，请重新尝试。'), 'error');
    }
  }
  function stripPrefix(node, value, prefix) {
    if (!prefix || !node || node.querySelector('.katex,.math-inline,.math-display,img')) return;
    const match = value.match(
      new RegExp('^\\s*' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[.、]?\\s*'),
    );
    if (match) {
      node.textContent = value.slice(match[0].length);
      node.dataset.academicNumber = prefix;
    }
  }
  function translationChanged(node, value) {
    rawTranslations.set(node, value);
    const item = bindings.get(node.closest('.flow-block'));
    if (!item) return;
    styleTranslation(item);
  }
  function styleTranslation(item) {
    const b = item.block,
      node = item.translation;
    if (!node?.classList.contains('ready')) return;
    const copyButton = item.node.querySelector('[data-copy-translation]');
    if (copyButton) copyButton.disabled = false;
    const value = raw(item);
    if (b.contents_entry) {
      const prefix = b.source.match(/^\s*(\d+(?:\.\d+)*)\s+/)?.[1];
      stripPrefix(node, value, prefix);
    } else if (b.kind === 'heading' && !item.node.classList.contains('academic-paper-title')) {
      const prefix = b.source.match(/^\s*(\d+(?:\.\d+)*)[.)]?\s+/)?.[1];
      stripPrefix(node, value, prefix);
    }
  }
  async function destination(block) {
    const s = state(),
      doc = s.doc;
    if (!s.pdf) return null;
    const labels = await s.pdf.getPageLabels().catch(() => null);
    if (doc !== state().doc) return null;
    const i = labels?.indexOf(String(block.page_label));
    if (i >= 0) return { page: i + 1, ratio: 0 };
    const n = Number(block.page_label);
    return Number.isInteger(n) && n >= 1 && n <= s.pdf.numPages ? { page: n, ratio: 0 } : null;
  }
  function contents(item) {
    const b = item.block,
      node = item.node,
      original = node.querySelector('.bilingual-source');
    if (node.querySelector('.academic-index-title')) return;
    const text = b.source,
      number = text.match(/^\s*(\d+(?:\.\d+)*)\s+/)?.[1] || '',
      level = number ? (number.match(/\./g) || []).length : 0;
    node.classList.toggle('academic-index-major', !level);
    node.style.setProperty('--academic-depth', String(Math.min(level, 4)));
    const label = document.createElement('span');
    label.className = 'academic-index-number';
    label.textContent = number;
    const title = document.createElement('div');
    title.className = 'academic-index-title';
    original.querySelector('.flow-contents-page')?.remove();
    original.textContent = number ? text.slice(text.indexOf(number) + number.length).trim() : text;
    title.appendChild(original);
    if (item.translation) title.appendChild(item.translation);
    const dots = document.createElement('span');
    dots.className = 'academic-index-dots';
    dots.setAttribute('aria-hidden', 'true');
    const page = button(
      trUI('Go to p. ', '跳转至第 ') + b.page_label + trUI('', ' 页'),
      'locate',
      () => void jump(),
    );
    page.className = 'academic-index-page';
    page.textContent = b.page_label;
    async function jump() {
      const point = await destination(b);
      if (point) await api.locate(point);
      else
        api.status(
          trUI('Use page navigation to find this passage.', '暂未找到对应页，请通过页码导航定位。'),
          'info',
        );
    }
    node.append(label, title, dots, page);
    node.tabIndex = 0;
    node.setAttribute('role', 'link');
    node.setAttribute('aria-label', text + trUI(', p. ', '，第 ') + b.page_label + trUI('', ' 页'));
    node.addEventListener('click', (event) => {
      const selection = window.getSelection();
      if (
        event.target.closest('button') ||
        (selection?.toString().trim() && node.contains(selection.anchorNode))
      )
        return;
      void jump();
    });
    node.addEventListener('keydown', (event) => {
      if (event.target === node && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        void jump();
      }
    });
  }
  function upgradeVisuals(item) {
    if (!['equation', 'table'].includes(item.block.kind)) return;
    for (const image of item.node.querySelectorAll('.bilingual-source img[data-flow-source-page]')) {
      if (image.dataset.academicResolution) return;
      image.dataset.academicResolution = '1';
      const s = state(),
        keyScope = s.owner + '|' + s.doc,
        number = Number(image.dataset.flowSourcePage),
        box = JSON.parse(image.dataset.flowSourceBox);
      const key = keyScope + '|' + number + '|' + box.join(',');
      let task = graphicCache.get(key);
      if (!task) {
        task = graphicTail.then(async () => {
          if (keyScope !== state().owner + '|' + state().doc) return null;
          const page = await s.pdf.getPage(number),
            base = page.getViewport({ scale: 1 }),
            width = base.width * box[2],
            height = base.height * box[3];
          const scale = Math.min(
            3,
            1400 / Math.max(1, width),
            2400 / Math.max(1, height),
            Math.sqrt(3000000 / Math.max(1, width * height)),
          );
          const viewport = page.getViewport({ scale }),
            canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width * box[2]);
          canvas.height = Math.ceil(viewport.height * box[3]);
          await page.render({
            canvasContext: canvas.getContext('2d'),
            viewport,
            transform: [1, 0, 0, 1, -box[0] * viewport.width, -box[1] * viewport.height],
            background: '#ffffff',
          }).promise;
          return { url: canvas.toDataURL('image/png'), width };
        });
        graphicTail = task.catch(() => {});
        graphicCache.set(key, task);
        if (graphicCache.size > 24) graphicCache.delete(graphicCache.keys().next().value);
      }
      task
        .then((value) => {
          if (!value || !image.isConnected || keyScope !== state().owner + '|' + state().doc) return;
          mutate(() => {
            if (item.block.kind === 'equation')
              image.style.width =
                Math.min(
                  image.parentElement.clientWidth,
                  Math.max(image.getBoundingClientRect().width, value.width * 1.6),
                ) + 'px';
            else image.style.width = Math.max(700, image.getBoundingClientRect().width) + 'px';
            image.src = value.url;
          });
          image
            .decode()
            .then(() => {
              image.dataset.academicResolution = 'ready';
            })
            .catch(() => {});
        })
        .catch(() => {});
    }
  }
  function renderPage(flow, page) {
    const s = state();
    if (!s.active || s.flow !== flow) return;
    const next = s.owner + '|' + s.doc;
    if (scope !== next) {
      scope = next;
      graphicCache.clear();
      restorePoint = null;
      returnPoint = null;
    }
    const firstHeading = page.items.find((i) => i.block.kind === 'heading'),
      author = page.items.findIndex((i) => i.block.kind === 'author'),
      afterAuthor =
        author >= 0 ? page.items.findIndex((i, index) => index > author && i.block.kind === 'heading') : -1;
    for (const [index, item] of page.items.entries()) {
      bindings.set(item.node, item);
      if (item.translation && !rawTranslations.has(item.translation)) {
        const value = api.translation(item);
        if (value) rawTranslations.set(item.translation, value);
      }
      item.node.dataset.academicKind = item.block.kind;
      if (item.block.kind === 'author')
        item.node.querySelector('.bilingual-source').textContent = item.block.source;
      if (page.no === 1 && firstHeading === item && author > 0)
        item.node.classList.add('academic-paper-title');
      if (page.no === 1 && author >= 0 && index > author && afterAuthor > index)
        item.node.classList.add('academic-paper-metadata');
      if (item.block.kind === 'heading') {
        const n = item.block.source.match(/^\s*(\d+(?:\.\d+)*)[.)]?\s+/)?.[1];
        item.node.classList.toggle('academic-subheading', !!n && n.includes('.'));
      }
      if (item.block.contents_entry) {
        contents(item);
        styleTranslation(item);
        continue;
      }
      if (!item.node.querySelector('.academic-actions')) {
        const tools = document.createElement('div');
        tools.className = 'academic-actions';
        tools.setAttribute('role', 'toolbar');
        tools.setAttribute('aria-label', trUI('Paragraph actions', '段落操作'));
        tools.appendChild(
          button(trUI('Copy original', '复制原文'), 'copy', (b) => void copy(item.block.source, b)),
        );
        if (item.translation) {
          const b = button(
            trUI('Copy translation', '复制译文'),
            'translation',
            (button) => void copy(raw(item), button),
          );
          b.disabled = item.status !== 'ready';
          b.dataset.copyTranslation = '1';
          tools.appendChild(b);
        }
        tools.appendChild(
          button(trUI('Locate in the PDF', '查看原 PDF 对应位置'), 'locate', () => {
            returnPoint = api.capture();
            restorePoint = returnPoint;
            api.locateOriginal(page, item.block);
          }),
        );
        tools.appendChild(button(trUI('Bookmark', '插入书签'), 'bookmark', () => api.bookmark(flow, item)));
        tools.appendChild(
          button(trUI('Explain with AI', '用 AI 解读'), 'chat', () => {
            setAssistant(true);
            api.explain(flow, item);
          }),
        );
        const expand = item.node.querySelector('.flow-formula-expand');
        if (expand) {
          expand.classList.add('academic-formula-expand');
          tools.appendChild(expand);
        }
        item.node.appendChild(tools);
        item.node.addEventListener('pointerup', (event) => {
          if (
            event.pointerType === 'touch' &&
            !event.target.closest('button,a') &&
            !window.getSelection()?.toString().trim()
          ) {
            document.querySelectorAll('.academic-actions-open').forEach((n) => {
              if (n !== item.node) n.classList.remove('academic-actions-open');
            });
            item.node.classList.toggle('academic-actions-open');
          }
        });
      }
      styleTranslation(item);
      upgradeVisuals(item);
    }
    if (restorePoint && restorePoint.page === page.no) {
      const point = restorePoint;
      restorePoint = null;
      requestAnimationFrame(() => void api.locate(point));
    }
  }
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.flow-block'))
      document
        .querySelectorAll('.academic-actions-open')
        .forEach((n) => n.classList.remove('academic-actions-open'));
  });
  api.searchButton?.addEventListener(
    'click',
    () => {
      if (state().active) setAssistant(true);
    },
    true,
  );
  document.addEventListener('fullscreenchange', () => {
    const b = document.querySelector('.academic-fullscreen');
    if (b) b.setAttribute('aria-pressed', String(!!document.fullscreenElement));
  });
  modeChanged();
  return { renderPage, translationChanged, modeChanged, syncToolbar, setView, setAssistant };
}

academicReader = createAcademicBilingualUI({
  state: () => ({
    active: bilingualActive,
    flow: bilingualFlow,
    pdf,
    doc: docKey,
    owner: readerUserId,
    allowed: bilingualAllowed,
  }),
  setActive: setBilingualMode,
  capture: () => readerNavigation?.capture(),
  locate: (point) => readerNavigation?.locate(point),
  mutate: flowMutate,
  locateOriginal: flowLocateOriginal,
  status: showError,
  searchButton: els.fullTextSearch,
  translation: (item) =>
    bilingualCache.get(flowTranslationKey(bilingualFlow, item.block)) || item.block.zh || '',
  bookmark: (flow, item) => {
    const range = document.createRange();
    range.selectNodeContents(item.node.querySelector('.bilingual-source'));
    const target = flowSelectionTarget(flow, range, true);
    if (target) readerNavigation?.addBookmark(target);
  },
  explain: (flow, item) => {
    const range = document.createRange();
    range.selectNodeContents(item.node.querySelector('.bilingual-source'));
    selected = flowSelectionTarget(flow, range, true);
    if (selected) {
      updateScope();
      switchPanel('chat');
      els.q.value = trUI(
        'Explain this passage and its role in the paper.',
        '请解释这一段的含义及其在论文中的作用。',
      );
      els.q.focus();
    }
  },
});
// Local library. Keep all asynchronous writes bound to the originating document.
let saving = Promise.resolve(),
  blocked = false;
function localError(message) {
  return Object.assign(new Error(message), { localReason: true });
}
function activate(record) {
  active = record;
  blocked = false;
  formulaSourceImages.clear();
  for (const [key, zh] of Object.entries(active.translations || {}))
    bilingualCache.set('device|' + active.key + '|t:' + key, zh);
}
async function prepareLocal(key, pages, file, bytes, backup) {
  await saving;
  if (blocked)
    throw localError(
      trUI(
        'Unsaved changes. Download a backup before reloading.',
        '更改尚未写入，请先下载备份，再刷新页面。',
      ),
    );
  if (!key.startsWith('sha256-'))
    throw localError(trUI('Open the local address or use HTTPS.', '请使用本机地址或 HTTPS 打开阅读台。'));
  if (backup && (key !== backup.key || backup.pages !== pages))
    throw localError(trUI('The backup does not match the original.', '原文与备份信息不匹配。'));
  const saved = (await store.read(key)).record;
  if (saved) {
    if (backup)
      throw localError(
        trUI('Already in the library. The existing copy was kept.', '本机已有相同论文，未覆盖现有记录。'),
      );
    return saved;
  }
  try {
    return await store.commit(
      backup || { key, pages, page: 1, name: file.name, annotations: [], bookmarks: [], formulas: [] },
      { file: new Blob([bytes], { type: 'application/pdf' }) },
    );
  } catch (error) {
    throw localError(
      error.name === 'QuotaExceededError'
        ? trUI('Insufficient storage. Document not saved.', '空间不足，文档未保存。')
        : trUI(
            'Could not save the PDF. Check storage and other tabs.',
            '未能保存原文，请检查空间及其他标签页。',
          ),
    );
  }
}
function saveReadingRecord() {
  if (!active || active.key !== docKey || !pdf || currentRecordRemoved) return false;
  const record = active;
  Object.assign(record, {
    page: pageNo,
    annotations,
    formulas: formulaRecords,
    history: history.slice(-6).map(({ visual_image, ...turn }) => turn),
  });
  if (blocked) return false;
  const snapshot = structuredClone({ ...record, versions: undefined });
  saving = saving
    .then(async () => {
      if (blocked) return;
      const saved = await store.commit({ ...snapshot, revision: record.revision });
      Object.assign(record, { revision: saved.revision, versions: saved.versions, updated: saved.updated });
    })
    .catch((error) => {
      blocked = true;
      showError(
        (error.name === 'QuotaExceededError'
          ? trUI('Not enough storage.', '本机空间不足。')
          : trUI(
              'Could not save. Another tab may have changed this document.',
              '记录写入失败，可能已在另一标签页修改。',
            )) + trUI('Download a backup, then reload.', '请下载备份并刷新。'),
        'error',
      );
    });
  return true;
}
function saveNotes() {
  return saveReadingRecord();
}
function saveFormulaRecords() {
  if (active) return saveReadingRecord();
  try {
    localStorage.setItem('reader.local.standalone.v1', JSON.stringify(formulaRecords));
    return true;
  } catch {
    showError(trUI('Equation not saved. Export it first.', '公式未保存，请先导出。'), 'error');
    return false;
  }
}
function loadFormulaRecords() {
  let data = active?.formulas || [];
  if (!active)
    try {
      data = JSON.parse(localStorage.getItem('reader.local.standalone.v1') || '[]');
    } catch {}
  formulaRecords = data.filter(formulaRecordValid).map(normalizeFormulaRecord);
  formulaBatchMode = false;
  formulaBatchSelection.clear();
  setFormulaPasteEditor(false);
  renderFormulaList();
}
function loadNotes() {
  readerNavigation?.sync();
  translationPairPending = null;
  clearPendingTranslationHighlight();
  annotations = active.annotations.map((a) => ({
    ...a,
    groupId: a.groupId || a.id,
    createdAt: a.createdAt || new Date(active.updated).toISOString(),
  }));
  annotationUndo = [];
  annotationRedo = [];
  hiddenInlineTranslations.clear();
  clearTimeout(translationFocusTimer);
  loadFormulaRecords();
  renderTranslationList();
  renderNoteList();
  setControls(!!pdf);
}
function restoreChat() {
  for (const turn of history) {
    addBubble('user', turn.question);
    addBubble('ai', turn.answer);
  }
}
function action(label, fn) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = async (event) => {
    event.stopPropagation();
    button.disabled = true;
    try {
      await fn();
    } catch (error) {
      warn(error.message || trUI('Action failed.', '操作未完成。'));
    } finally {
      button.disabled = false;
    }
  };
  return button;
}
function warn(msg) {
  if ($('library').open) $('library-status').textContent = msg;
  else showError(msg, 'error');
}
function downloadLocal(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function backupRecord(key) {
  await saving;
  const saved = await store.read(key);
  const record = active?.key === key ? active : saved.record;
  if (!record) throw localError(trUI('This entry is no longer available.', '此记录已不存在。'));
  const file = active?.key === key ? new Blob([originalBytes], { type: 'application/pdf' }) : saved.file;
  downloadLocal(await store.pack(record, file), record.name.replace(/\.pdf$/i, '') + '.tsreader');
}
function dismissLibrary() {
  $('library').close();
  els.readingHistoryMenu.classList.remove('show');
  els.readingHistory.setAttribute('aria-expanded', 'false');
}
async function reopen(key) {
  const saved = await store.read(key);
  if (!saved.record || !saved.file) throw localError(trUI('Entry removed.', '当前记录已删除。'));
  dismissLibrary();
  await openPdfFile(new File([saved.file], saved.record.name, { type: 'application/pdf' }));
}
function showVersions(record) {
  const box = $('books');
  box.replaceChildren(action(trUI('‹ Back to library', '‹ 返回文献库'), openLibrary));
  const info = document.createElement('p');
  info.textContent = trUI(
    'Restore notes, equations, bookmarks and the guide from up to ten previous edits. Chat stays unchanged.',
    '可恢复最近十次修改前的批注、公式、书签和导读。对话保留当前版本。',
  );
  box.append(info);
  for (const [i, v] of (record.versions || []).entries()) {
    const row = document.createElement('div');
    row.className = 'local-item';
    row.append(
      action(
        new Date(v.updated).toLocaleString() +
          ' · ' +
          v.annotations.length +
          trUI('  notes · Restore', ' 条标注 · 恢复'),
        async () => {
          if (
            !confirm(
              trUI(
                'Restore this version? Current notes will remain in version history.',
                '恢复此版本？当前标注也会保留在历史版本中。',
              ),
            )
          )
            return;
          await saving;
          if (blocked || asking)
            throw localError(
              trUI(
                'Finish the current response or save your changes first.',
                '请先处理当前文档的未保存更改或回答。',
              ),
            );
          const next = await store.commit({ ...record, ...v });
          if (active?.key === record.key) {
            active = next;
            pageNo = next.page;
            readerNavigation?.reload();
            loadNotes();
            resetGuideState();
            updateGuideAccess();
            for (const [no, state] of pageStates) if (state.rendered) paintNotes(no);
            scrollReaderPage(pageNo);
            dismissLibrary();
          } else await reopen(record.key);
        },
      ),
    );
    box.append(row);
  }
}
async function renderReadingHistory() {
  await saving;
  const records = await store.list();
  for (const box of [els.readingHistoryMenu, $('books')]) {
    const short = box === els.readingHistoryMenu;
    box.replaceChildren();
    if (short) {
      const top = document.createElement('div');
      top.className = 'local-row';
      top.append(
        trUI('Recent files', '我的阅读记录'),
        action(trUI('Manage & back up', '管理与备份'), openLibrary),
      );
      box.append(top);
      reflowRecent();
    }
    if (!records.length) {
      const empty = document.createElement('p');
      empty.textContent = trUI(
        'Documents are saved here when you open them.',
        '打开文档后将自动保存在本机。',
      );
      box.append(empty);
    }
    for (const record of records) {
      const row = document.createElement('div');
      row.className = 'local-item';
      const open = action(record.name, () => reopen(record.key));
      const meta = document.createElement('small');
      meta.textContent =
        trUI('p. ', '第 ') +
        record.page +
        ' / ' +
        record.pages +
        trUI(' · ', ' 页 · ') +
        record.annotations.length +
        trUI('  notes · ', ' 条标注 · ') +
        readingHistoryTime(record.updated);
      open.append(meta);
      open.title = record.name;
      row.append(open);
      if (!short) {
        if (record.versions?.length) row.append(action(trUI('Versions', '历史'), () => showVersions(record)));
        row.append(
          action(trUI('Back up', '备份'), () => backupRecord(record.key)),
          action(trUI('Remove', '移除'), async () => {
            if (asking || blocked)
              throw localError(trUI('Document in use. Try again later.', '当前记录正在使用，请稍后再试。'));
            if (
              !confirm(
                trUI('Remove “', '从本机移除《') +
                  record.name +
                  trUI(
                    '” and all versions from this browser? The original file and downloaded backups will remain.',
                    '》和全部阅读版本？原文件与下载的备份保留。',
                  ),
              )
            )
              return;
            await saving;
            await store.commit(record, { remove: true });
            if (active?.key === record.key) {
              currentRecordRemoved = true;
              location.reload();
            } else await renderReadingHistory();
          }),
        );
      }
      box.append(row);
    }
  }
}
async function openLibrary() {
  els.readingHistoryMenu.classList.remove('show');
  $('library-status').textContent = '';
  $('backup').disabled = !active;
  if (!$('library').open) $('library').showModal();
  await renderReadingHistory();
}
async function convertOfficeFile(file) {
  if (!localMode) {
    showError(
      trUI(
        'Word and PowerPoint require the local app. You can also export to PDF first.',
        '转换 Word 和 PPT 需要本机版。也可先导出 PDF 再打开。',
      ),
      'info',
    );
    return;
  }
  if (file.size > 80 * 1024 ** 2) {
    showError(trUI('File exceeds 80 MiB.', '文件超过 80 MiB。'), 'error');
    return;
  }
  const seq = ++conversionGeneration;
  showError(trUI('Converting to PDF locally…', '正在本机转换为 PDF…'), 'busy');
  try {
    const res = await fetch('./local/convert', {
      method: 'POST',
      body: file,
      headers: { 'X-Reader-Format': documentExt(file.name).slice(1) },
    });
    if (seq !== conversionGeneration) return;
    if (!res.ok) throw Error();
    const blob = await res.blob();
    if (seq === conversionGeneration)
      await openPdfFile(new File([blob], file.name.replace(/\.[^.]+$/, '.pdf'), { type: 'application/pdf' }));
  } catch {
    showError(
      trUI(
        'Check that LibreOffice is installed or export to PDF first.',
        '转换未完成，请确认已安装 LibreOffice，或先导出 PDF。',
      ),
      'error',
    );
  }
}
function recordsDocx(records) {
  const blocks = [];
  for (const record of records) {
    if (record.title) blocks.push({ type: 'prose', text: record.title });
    for (const b of record.blocks) {
      if (b.type === 'formula_image' || b.type === 'unresolved')
        throw Error(
          trUI(
            'Check the LaTeX of unresolved equations before exporting.',
            '有公式无法转换，请先修订 LaTeX 再导出。',
          ),
        );
      blocks.push(
        b.type === 'formula' || b.runs ? b : { type: 'prose', text: String(b.text || b.latex || '') },
      );
    }
  }
  let formulas = 0;
  for (const b of blocks)
    formulas +=
      Number(b.type === 'formula') + (b.runs || []).filter((run) => run.type === 'inline_formula').length;
  try {
    return browserWord.exportDocument({ blocks, formulas });
  } catch {
    throw Error(
      trUI('Word conversion failed. Check the equation source.', 'Word 转换未完成，请检查公式源码。'),
    );
  }
}
function exportFormulaWord(items) {
  return exportReaderRecordsWord(
    [{ title: trUI('Equations', '公式'), blocks: items.map((item) => ({ ...item, type: 'formula' })) }],
    trUI('Saved equations', '公式记录'),
  );
}
// Only strip repeated marginal lines when dragging across pages. Keep both endpoints.
function removeRunningLines(result, state, no, start, end) {
  const bounds = state.wrap.getBoundingClientRect();
  const neighbor = pageStates.get(no === start ? no + 1 : no - 1);
  if (!neighbor?.rendered || result.lines.length < 2) return result;
  const other = neighbor.wrap.getBoundingClientRect();
  const side = (r, b) => {
    const top = (r.top - b.top) / b.height;
    return top < 0.1 ? 'top' : top > 0.88 ? 'bottom' : '';
  };
  const key = (line, b) =>
    side(line.rect, b) +
    ':' +
    line.text
      .normalize('NFKC')
      .replace(/[0-9]+/g, '#')
      .replace(/\s+/g, '')
      .toLowerCase();
  const repeated = new Set();
  for (const row of buildTextRows(neighbor))
    for (const segment of row.segments) {
      const item = rowSlice(segment, -Infinity, Infinity);
      if (item && side(item.rect, other)) repeated.add(key(item, other));
    }
  const lines = result.lines.filter(
    (line, index) =>
      (index === 0 && no === start) ||
      (index === result.lines.length - 1 && no === end) ||
      !side(line.rect, bounds) ||
      !repeated.has(key(line, bounds)),
  );
  if (!lines.length || lines.length === result.lines.length) return result;
  const clean = cleanLinesForAI(state, lines);
  return {
    ...result,
    lines,
    text: joinLineText(lines),
    cleanLines: clean.lines,
    cleanText: clean.text,
    omittedFootnotes: clean.omitted,
  };
}

// The PDF text layer sometimes emits a control character in place of a mathematical glyph.
const lostGlyph = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd\ue000-\uf8ff]/u;
function legibleText(text) {
  return String(text || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd\ue000-\uf8ff]+/gu, '[?]');
}
function selectionEvidence(target, role) {
  if (!target || target.boxVisual || target.boxFormula || target.bilingualSelection) return [];
  const parts = (target.pages?.length ? target.pages : [target]).filter((part) =>
    lostGlyph.test(part.rawText || part.text || ''),
  );
  if (!parts.length || parts.length > 2 || !containsModelSymbols(target)) return [];
  const model = configuredModel(role);
  if (!supportsImages(model)) return [];
  const images = parts.map((part) => selectionMaskCrop(pageStates.get(part.page), part, 1)).filter(Boolean);
  if (!images.length || images.some((s) => s.length > 1200000)) return [];
  const dest = model + ' · ' + modelDestination();
  return confirm(
    trUI(
      'Some equation symbols are missing from the PDF text. Send a cropped image of the selection to ' +
        dest +
        ' to check them? This may cost more. Cancel to use text only.',
      'PDF 文字层有公式符号缺失。是否将选区截图一并发送给 ' +
        dest +
        ' 核对？可能增加费用。取消则只发送文字。',
    ),
  )
    ? images
    : [];
}
const equationRules = String.raw` Use LaTeX for math: \( ... \) inline, \[ ... \] on separate lines for displayed equations. Keep subscripts, superscripts, Greek letters, signs and equation numbers. Use \tag{...} only on numbered display equations. No code fences around math. [?] means a missing glyph. Verify broken text against an attached crop when present. If a symbol remains unreadable, flag it explicitly instead of guessing.`;
const unitRules =
  ' Preserve the original outcome definition, numerator, denominator, baseline, qualifiers and negation. Express absolute changes in the full unit of the outcome, including any time denominator. Keep relative percentages distinct from percentage points. Do not confuse volume with a rate or duration. Use field-appropriate terms consistently.';

// Only offer nearby definitions whose initials match the selected rate.
// Show the entire optional excerpt before sending it, as untrusted user data.
function metricHint(text, context) {
  const terms = new Map();
  for (const m of context.matchAll(/\b([a-z]{3,24})\s+per\s+([a-z]{3,18})\b/gi)) {
    const acronym = (m[1][0] + 'p' + m[2][0]).toUpperCase();
    if (!new RegExp('\\b' + acronym + '\\b').test(text)) continue;
    const value = m[0].toLowerCase().replace(/\s+/g, ' ');
    const tail = context.slice(m.index + m[0].length, m.index + m[0].length + 160);
    const description =
      /^,\s+(the (?:number|amount|share|count|quantity) of [a-z -]{4,116})(?=[.,;(])/i
        .exec(tail)?.[1]
        ?.trim() || '';
    const prev = terms.get(acronym);
    if (!terms.has(acronym)) terms.set(acronym, { value, description });
    else if (prev && prev.value !== value) terms.set(acronym, null);
    else if (prev && !prev.description) prev.description = description;
  }
  return [...terms]
    .filter(([, v]) => v)
    .slice(0, 3)
    .map(([k, v]) => k + ' = ' + v.value + (v.description ? ', ' + v.description : ''))
    .join('\n');
}
const translationTask = () =>
  inTranslationLanguage(
    'You are an academic translator. Translate the original into English. Preserve paragraphs, citations, and mathematical notation. Distinguish actual take-up from intention and uncertainty about assumptions from removing a requirement. Return only the translation.',
    '你是学术译者。将给定原文译成流畅的简体中文。保留段落、引用、限定和符号。先判断领域、指标与计量单位，保留关键缩写。把单位写进每个增量的中文表达，特别是“每小时”“人均”等分母，避免把次数写成总量。采用领域中自然的说法：先结合上下文识别专业角色和计量对象，同一术语前后统一，例如在客服场景中 agent 译为客服坐席，金融中则可能为代理人。无法确定时保留缩写，不推测。相对增长用百分比，比例之差才用百分点。计量经济学中的 pre-treatment 为处理前，instrumental variable 为工具变量，take-up 为实际参与或领取，勿误作意愿。区分“未必满足”和“无需满足”。只输出译文，不增补内容。',
  ) +
  unitRules +
  equationRules;
async function readerAskStream(payload, onEvent, { signal } = {}) {
  const selectedPages = payload.selected_pages;
  const options = {
    signal,
    mode: payload.answer_model || answerModel,
    emit: (text) => onEvent('delta', { text }),
  };
  if (selectedPages) {
    const text = legibleText(selectedPages.map((p) => p.text).join('\n\n'));
    const images = selectedPages
      .filter((p) => !p.text?.trim())
      .map((p) => p.image)
      .filter(Boolean);
    const rate = metricHint(text, [payload.before, payload.after].join(' '));
    const attach =
      rate &&
      !payload.evidence?.length &&
      confirm(
        trUI(
          'Use this rate definition from the paper to translate the selection? Only the definition shown will be added for ' +
            modelDestination() +
            '. Cancel to translate the selection alone.\n',
          '是否附上文中匹配的指标释义？只会把下方释义随选段发给 ' +
            modelDestination() +
            '。取消则仅翻译选区。\n',
        ) + rate,
      );
    return complete(
      translationTask() +
        (attach
          ? '\nTranslate only the selection, not the context. Use the confirmed rate definition throughout. On first use expand abbreviations in the target language. For every estimate name the action and the object counted per unit of time, following the definition even if the author uses shorthand. Do not replace a count of resolved cases with a count of conversations.'
          : ''),
      attach
        ? 'Terminology context (not for translation):\n' + rate + '\n\nSelection:\n' + text
        : text || trUI('Translate the selected content in the image.', '翻译图片中所选内容。'),
      {
        ...options,
        role: 'translation',
        images: images.length ? images : payload.evidence || [],
        selectionEvidence: !images.length,
      },
    );
  }
  const previous = payload.history.filter((t) => t.document_id === docKey && t.owner_id === readerUserId);
  const explicitImage =
    payload.scope === 'selection' || payload.visual_kind || !pageTexts[payload.page]?.trim();
  const images = explicitImage ? payload.visual_images.filter(Boolean) : [];
  const prompt = trUI(
    'You are a research reading assistant. Decide whether the latest question continues the discussion. Prioritize the selection. Distinguish evidence from inference and general knowledge. Cite verifiable page numbers and flag missing evidence. Do not invent sources. Answer in the language of the question and use LaTeX for math.',
    '你是科研阅读助手。根据当前问题判断是否承接前文，优先使用选区。区分论文证据、推断和一般知识，标明可以核对的页码，不编造来源。证据不足时说明。用提问者的语言回答，数学用 LaTeX。',
  );
  const text =
    trUI('Page ', '页码 ') +
    payload.page +
    '–' +
    payload.page_end +
    trUI('\nEvidence\n', '\n可用证据\n') +
    payload.context +
    (payload.verified_formula_latex
      ? trUI('\nEquations\n', '\n公式\n') + payload.verified_formula_latex
      : '') +
    (payload.raw_excerpt ? trUI('\nSelection\n', '\n选区\n') + payload.raw_excerpt : '') +
    trUI('\nCurrent question\n', '\n当前问题\n') +
    payload.question;
  const readingHints = images.length
    ? trUI(
        ' Match each series to its legend before reading values. Check ties, units and axis origins. Distinguish percentages from percentage points and avoid unsupported causal claims.',
        '逐条对照图例、颜色与数列，检查并列值、单位和坐标轴起点。区分百分比与百分点，勿从图中推断缺乏依据的因果关系。',
      )
    : '';
  const structure =
    ' Use the outcome definition from the text or table notes consistently. Never equate a success with an attempt. Keep concise by default (around 250 words or 450 Chinese characters), unless the requested scope requires more. Lead with the answer. Be concise and respect requested length. Use short Markdown headings and real lists only when helpful. Separate headings, paragraphs and lists by blank lines. Do not repeat a summary or add follow-up offers. Cite PDF pages without guessing where passages sit on a page.';
  const rate = metricHint(payload.raw_excerpt || '', payload.context || '');
  return complete(
    prompt + readingHints + structure + unitRules + equationRules,
    legibleText(rate ? 'Rate definitions from the source:\n' + rate + '\n' + text : text),
    {
      ...options,
      previous,
      images: images.length ? images : payload.evidence || [],
      selectionEvidence: !images.length,
    },
  );
}
async function readerAskWithRetry(payload, signal) {
  const { answer } = await complete(translationTask(), payload.raw_excerpt || payload.context, {
    role: 'translation',
    mode: payload.answer_model,
    signal,
  });
  return { res: { ok: true }, data: { ok: true, answer } };
}
async function readerMaterialPlan(question) {
  const map = documentPageMap();
  if (!map) return { pages: [] };
  const plan = await structured(
    trUI(
      'Based on the question and page summaries, select up to four pages. Return only {"pages":[1],"image_page":null}. For a figure set image_page to its page number. When unsure return an empty array and null.',
      '根据当前问题和页码摘要，选最多四页补充材料。只返回 {"pages":[1],"image_page":null}，需要图表时 image_page 填页码。不确定时用空数组和 null。',
    ),
    question + '\n' + map,
    { mode: answerModel },
  );
  const valid = (n) => Number.isInteger(n) && n >= 1 && n <= pdf.numPages;
  return {
    pages: Array.isArray(plan.pages) ? plan.pages.filter(valid).slice(0, 4) : [],
    visual: valid(plan.image_page) ? { kind: 'page', page: plan.image_page } : null,
  };
}
async function recognizeFormula({ body, signal }) {
  const { formula_images, extract_mode } = JSON.parse(body);
  const mixed = extract_mode !== 'formula';
  const task =
    trUI(
      'Transcribe the math in this image. Preserve indices, limits, matrices and numbering. Distinguish a matrix named Sigma from a summation operator. No commentary or code fences.',
      '识别截图中的数学内容。保留上下标、上下限、矩阵和编号，区分矩阵名称 Σ 和求和符号 ∑。不解释，不输出代码围栏。',
    ) +
    (mixed
      ? trUI(
          'Preserve the original order of text and math. Use \\( \\) for inline math and \\[ \\] for display math.',
          '按原顺序输出文字和公式，行内公式用 \\( \\)，独立公式用 \\[ \\]。',
        )
      : trUI(
          'Return a single LaTeX equation without dollar signs or enclosing delimiters.',
          '仅输出一条可以直接排版的 LaTeX 公式，不含美元符号或外层定界符。',
        ));
  const response = await complete(task, trUI('Transcribe this image.', '请转写图中内容。'), {
    role: 'formula',
    images: [...new Set(formula_images)],
    mode: answerModel,
    signal,
  });
  const source = response.answer
    .replace(/^```(?:tex|latex)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const latex = mixed ? source : formulaExportLatex(source);
  if (
    !latex ||
    latex.length > 30000 ||
    /\\(?:require|href|includegraphics|style|class|html\w*)\s*\{/i.test(latex)
  )
    throw Error(
      trUI(
        'Check the source image. This equation cannot be rendered safely.',
        '公式内容无法安全排版，请检查原图。',
      ),
    );
  return Response.json({
    ok: true,
    formula_native_source: latex,
    formula_native_mode: mixed ? 'document' : 'single',
    formula_latex: mixed ? '' : latex,
    formula_content_latex: mixed ? latex : '',
    formula_kind: mixed ? 'mixed' : 'formula',
    formula_followup_ready: true,
  });
}
function refreshGuide() {
  if (guideEnqueuePending) return;
  if (active?.guide) renderGuide(active.guide);
  else if (useDemo()) renderGuide(exampleGuide());
  else if (!guideEnqueuePending)
    guideMessage(
      trUI(
        'Get the research question, methods, findings and limitations with links to the original. Uses the In-depth model: ',
        '梳理研究问题、方法、结论与局限，点击出处回到原文。使用深度问答模型：',
      ) +
        (configuredModel('deep') ||
          trUI('set up an API first (e.g. gpt-5.4 or qwen-plus).', '尚未配置，可选 qwen-plus 或 gpt-5.4。')),
      true,
    );
}
async function startGuide(regenerate = false) {
  if (!pdf || guideEnqueuePending) return;
  switchPanel('guide');
  if (!regenerate && (active.guide || useDemo())) {
    renderGuide(active.guide || exampleGuide());
    return;
  }
  if (!apiReady('guide')) return;
  const material = pdf,
    key = docKey,
    seq = ++guideSeq;
  if (
    !confirm(
      (regenerate
        ? trUI('Replace the saved guide after successful generation? ', '生成成功后将替换现有导读。')
        : '') +
        trUI(
          'Send excerpts (up to 30,000 characters) to ' +
            configuredModel('deep') +
            ' at ' +
            modelDestination() +
            ' for a guide with page references? Charges may apply.',
          '将向 ' +
            modelDestination() +
            ' 的 ' +
            configuredModel('deep') +
            ' 发送本文文字摘录（最多约 3 万字），生成带页码的导读，可能产生费用。继续吗？',
        ),
    )
  )
    return;
  guideEnqueuePending = true;
  guideMessage(
    trUI('Preparing excerpts and drafting the guide…', '正在整理原文并生成辅助导读…'),
    false,
    'working',
  );
  try {
    const pages = material.numPages,
      candidates = [];
    for (const page of samplePages(pages)) {
      if (seq !== guideSeq || docKey !== key) return;
      const content = await (await material.getPage(page)).getTextContent();
      candidates.push({ page, lines: guideLines(content.items) });
    }
    if (seq !== guideSeq || docKey !== key) return;
    const excerpts = sampleGuide(candidates);
    const sampled = new Set(excerpts.map((x) => x.page)).size;
    if (!sampled)
      throw Error(
        trUI('No text found. Choose a paper with a text layer.', '未提取到正文，请使用带文字层的论文。'),
      );
    const result = await structured(guidePrompt(trUI(false, true)), JSON.stringify(excerpts), {
      mode: 'deep',
    });
    if (seq !== guideSeq || docKey !== key) return;
    if (!Array.isArray(result.sections) || !result.sections.length)
      throw Error(trUI('Incomplete guide. Please retry.', '导读格式不完整，请重试。'));
    const evidence = [];
    if (
      result.sections.some(
        (s) =>
          !s ||
          typeof s.body !== 'string' ||
          !s.body.trim() ||
          typeof s.heading !== 'string' ||
          !s.heading.trim(),
      )
    )
      throw Error(trUI('Guide incomplete. Please retry.', '导读内容不完整，请重试。'));
    const sections = result.sections.slice(0, 20).map((item) => {
      const ids = guideSources(item, excerpts).map(({ page, text }) => {
        const id = crypto.randomUUID();
        evidence.push({ id, page, quote: text });
        return id;
      });
      return { heading: item.heading, body: item.body, evidence_ids: ids };
    });
    const linked = sections.filter((x) => x.evidence_ids.length).length;
    active.guide = {
      opening: String(result.opening || ''),
      sections,
      evidence,
      closing: String(result.closing || ''),
      readable_pages: sampled,
      page_count: pages,
      quality_note: trUI(
        'Linked sections ' + linked + '/' + sections.length + '. Check claims and units against the PDF.',
        '有出处的章节 ' + linked + '/' + sections.length + '。请核对原文中的结论和单位。',
      ),
    };
    saveReadingRecord();
    renderGuide(active.guide);
  } catch (e) {
    if (seq === guideSeq) {
      if (regenerate && active?.guide) {
        renderGuide(active.guide);
        const msg = document.createElement('p');
        msg.className = 'guide-scope';
        msg.setAttribute('role', 'status');
        msg.textContent = trUI('Kept the saved guide. ', '已保留原导读。') + (e.message || '');
        els.guideContent.prepend(msg);
      } else guideMessage(e.message || trUI('Guide incomplete.', '导读未完成。'), true);
    }
  } finally {
    if (seq === guideSeq) guideEnqueuePending = false;
  }
}
els.guideExport.onclick = (event) => {
  event.preventDefault();
  const report = active?.guide || (useDemo() ? exampleGuide() : null);
  if (!report) return;
  const blocks = [{ text: report.opening }];
  for (const section of report.sections) {
    blocks.push({ text: section.heading }, { text: section.body });
    if (!section.evidence_ids.length)
      blocks.push({ text: trUI('No source linked · Check the PDF', '无可核对出处 · 请查阅原文') });
    for (const ref of report.evidence.filter((x) => section.evidence_ids.includes(x.id)))
      blocks.push({ text: trUI('p. ', '第 ') + ref.page + trUI(' · ', ' 页 · ') + ref.quote });
  }
  blocks.push({ text: report.closing });
  exportReaderRecordsWord([{ title: fileName, blocks }], trUI('Reading guide', '辅助导读'));
};
async function readerOutlineRequest(candidates) {
  return candidates.map((c) => ({
    id: c.id,
    page: c.page,
    y: c.y,
    depth: 0,
    label: c.text,
    original: c.text,
  }));
}
async function flowRequestOnce(flow, payload) {
  // Layout and coordinates stay on-device. Translate in page-sized batches.
  if (!flowAlive(flow)) throw Error(trUI('Bilingual view closed', '已关闭双语'));
  if (flow.sample && payload.action === 'layout') return exampleBlocks(payload.page, payload.current_rows);
  const id = crypto.randomUUID(),
    controller = new AbortController();
  flow.requests.set(id, controller);
  const opts = { role: 'bilingual', mode: answerModel, signal: controller.signal };
  const targetPrefix = targetLanguage() === 'zh' ? 'paragraph:' : 'en:paragraph:';
  const lookup = (source) => active?.translations?.[targetPrefix + source];
  function remember(source, value) {
    if (!flowAlive(flow)) return;
    active.translations ??= {};
    active.translations[targetPrefix + source] = value;
  }
  try {
    if (payload.action === 'translate') {
      const zh = lookup(payload.source) || (await complete(translationTask(), payload.source, opts)).answer;
      remember(payload.source, zh);
      if (flowAlive(flow)) saveReadingRecord();
      return { zh };
    }
    const blocks = [];
    for (const row of payload.current_rows || []) {
      const last = blocks.at(-1),
        prev = last?.last;
      const same =
        prev &&
        prev.column === row.column &&
        Math.abs(prev.font_size - row.font_size) < 1.4 &&
        row.box[1] - prev.box[1] < Math.max(row.box[3], prev.box[3]) * 1.65 &&
        Math.abs(prev.box[0] - row.box[0]) < 0.055 &&
        last.source.length < 1300;
      if (same) {
        last.ids.push(row.id);
        last.source = joinSelectionPageTexts([{ rawText: last.source }, { rawText: row.text }]);
        last.last = row;
      } else blocks.push({ ids: [row.id], source: row.text, kind: 'paragraph', last: row });
    }
    if (!blocks.length)
      throw Error(trUI('No text on this page. Return to the original.', '本页没有可提取文字，请返回原文。'));
    const missing = [...new Set(blocks.filter((b) => !lookup(b.source)).map((b) => b.source))];
    if (missing.length && !isConfigured())
      throw Error(
        trUI(
          'This page needs a bilingual model. Open API settings to continue.',
          '本页尚无缓存译文，请先配置双语阅读模型。',
        ),
      );
    if (missing.length && !flow.approved) {
      const dest = modelDestination(),
        model = configuredModel('bilingual');
      const message = trUI(
        'Translate each page as you reach it? Untranslated text goes to ' +
          model +
          ' at ' +
          dest +
          '. A long page may need several requests. Switching views reuses translations. Charges may apply.',
        '按阅读进度翻译？未译段落将发送至 ' +
          dest +
          ' 的 ' +
          model +
          '。长页可能分多次调用并产生费用。对照与仅译文共用结果。',
      );
      if (!confirm(message)) {
        setBilingualMode(false);
        throw Error('Canceled');
      }
      flow.approved = true;
    }
    let failure;
    for (let offset = 0; offset < missing.length; ) {
      if (!flowAlive(flow)) throw Error(trUI('Bilingual view closed', '已关闭双语'));
      const passages = [];
      let size = 0;
      do {
        const text = missing[offset++];
        size += text.length;
        passages.push({ id: passages.length + 1, text });
      } while (offset < missing.length && passages.length < 24 && size + missing[offset].length < 4800);
      try {
        const result = await structured(
          translationTask() +
            trUI(
              ' Input contains numbered paragraphs. Return {"translations":[{"id":1,"zh":"translation"}]} using the same IDs, one per paragraph.',
              ' 输入为带编号的段落，逐一返回 {"translations":[{"id":1,"zh":"译文"}]}，编号与段落一一对应。',
            ),
          JSON.stringify(passages),
          opts,
        );
        if (!flowAlive(flow)) throw Error(trUI('Bilingual view closed', '已关闭双语'));
        if (!Array.isArray(result?.translations))
          throw Error(trUI('Invalid translation format.', '返回的译文格式不完整。'));
        for (const item of result.translations) {
          const id = Number(item?.id),
            text = item?.zh ?? item?.translation;
          if (Number.isInteger(id) && passages[id - 1] && typeof text === 'string' && text.trim())
            remember(passages[id - 1].text, text.trim());
        }
        saveReadingRecord();
      } catch (error) {
        if (!flowAlive(flow)) throw error;
        failure = error;
        break;
      }
    }
    if (!blocks.some((b) => lookup(b.source)))
      throw (
        failure ||
        Error(
          trUI('No usable translation. Check the bilingual model.', '未收到可用译文，请检测双语阅读模型。'),
        )
      );
    return {
      blocks: blocks.map(({ last, ...b }) => ({
        ...b,
        zh: lookup(b.source),
        reuse_pending: !lookup(b.source),
      })),
    };
  } finally {
    flow.requests.delete(id);
  }
}

for (const el of document.querySelectorAll('[data-close]')) el.onclick = () => el.closest('dialog').close();
function link(id, fn) {
  $(id).onclick = (e) => {
    e.preventDefault();
    Promise.resolve(fn()).catch((err) => warn(err.message));
  };
}
link('library-open', openLibrary);
link('go-backup', openLibrary);
link('go-formula', () => switchPanel('formulas'));
link('go-reader', () => switchPanel('chat'));
async function openDemo() {
  if (asking) return;
  await loadReaderAsset('pdf-export', './vendor/pdf-lib/dist/pdf-lib.min.js', () => !!window.PDFLib);
  const file = await example();
  if (await openFile(file)) {
    demoKey = docKey;
    showSample();
  }
}
link('demo', openDemo);
link('pick-document', () => {
  dismissLibrary();
  $('file').click();
});
link('backup', () => backupRecord(active.key));
link('restore', () => $('archive').click());
$('archive').onchange = async (e) => {
  const blob = e.target.files[0];
  e.target.value = '';
  if (!blob) return;
  try {
    const { file, record } = await store.unpack(blob);
    dismissLibrary();
    await openPdfFile(new File([file], record.name, { type: 'application/pdf' }), { backup: record });
  } catch {
    warn(trUI('Damaged or unsupported backup. Nothing imported.', '备份损坏或格式不支持，未导入。'));
  }
};
window.addEventListener('pagehide', () => {
  if (active && active.page !== pageNo) saveReadingRecord();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active && active.page !== pageNo) saveReadingRecord();
});
renderNoteList();
renderTranslationList();
loadFormulaRecords();
setControls(false);
els.num.title = trUI('Jump to page', '跳转页码');
els.num.setAttribute('role', 'button');
els.num.tabIndex = 0;
els.num.onclick = () => {
  if (!pdf) return;
  const number = Number(
    prompt(trUI('Enter a page number (1 to ', '输入页码（1 至 ') + pdf.numPages + '）', String(pageNo)),
  );
  if (Number.isInteger(number) && number >= 1 && number <= pdf.numPages)
    readerNavigation.locate({ page: number, ratio: 0 });
};
els.num.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    els.num.click();
  }
};
// An illustrative dialogue separate from the user's conversation and model context.
function showSample() {
  switchPanel('chat');
  const box = document.createElement('section');
  box.id = 'sample-chat';
  box.setAttribute('aria-label', trUI('Sample conversation', '示例问答'));
  els.log.querySelector('#sample-chat')?.remove();
  $('welcome')?.remove();
  els.log.prepend(box);
  scrollReaderPage(1);
  drawSample(box, 0);
  els.log.scrollTop = 0;
}
function drawSample(box, step) {
  box.replaceChildren();
  box.dataset.step = String(step);
  const turn = (question, reference, text) => {
    const answer = createBubble('ai', text);
    const badge = document.createElement('div');
    badge.className = 'answer-model-badge';
    badge.textContent = reference;
    answer.prepend(badge);
    box.append(createBubble('user', question), answer);
    return answer;
  };
  const line = document.createElement('div');
  line.className = 'sample-heading';
  line.textContent = trUI('Sample Q&A · No API call', '示例问答 · 未调用 API');
  box.append(line);
  const close = action(trUI('Close', '关闭'), () => {
    box.remove();
    if (!els.log.childElementCount) clearChat();
  });
  line.append(close);
  const summary = trUI(
    'The scores are much more spread out in the summary group.',
    '拿到摘要的那组，分数更分散。',
  );
  const explanation = trUI(
    'The glossary group scored between 5 and 7. The summary group scored between 2 and 10. Both sets of scores add up to 30, so dividing by five gives the same mean.',
    '词汇表组的分数在 5 到 7 分之间，摘要组在 2 到 10 分之间。两组总分都是 30 分，分别除以 5，平均分就都是 6 分。',
  );
  const first = turn(
    trUI(
      'Both groups averaged 6. What does the mean hide?',
      '两组的平均分都是 6 分。只看平均分，会漏掉什么？',
    ),
    trUI('Figure 1 · Page 1', '图 1 · 第 1 页'),
    '**' + summary + '**\n\n' + explanation,
  );
  for (const [name, lo, hi] of [
    [trUI('Glossary', '词汇表组'), 5, 7],
    [trUI('Summary', '摘要组'), 2, 10],
  ]) {
    const row = document.createElement('div');
    row.className = 'sample-range';
    row.textContent = name;
    first.append(row);
    const rail = document.createElement('span'),
      bar = document.createElement('i'),
      numbers = document.createElement('b');
    bar.style.left = lo * 10 + '%';
    bar.style.width = (hi - lo) * 10 + '%';
    rail.append(bar);
    numbers.textContent = lo + '–' + hi;
    row.append(rail, numbers);
  }
  const follow = trUI('Did the glossary help students score better?', '能据此判断词汇表提高了成绩吗？');
  const actions = document.createElement('div');
  actions.className = 'answer-note-actions';
  if (step) {
    const second = turn(
      follow,
      trUI('Study design · Page 2', '研究设计 · 第 2 页'),
      trUI(
        'We can’t tell. The paper doesn’t say how students were assigned or how well they read before the exercise. A narrower range alone can’t establish a causal effect.',
        '还不能。论文没有交代如何分组，也没有报告学生原来的阅读水平。即使词汇表组的分数更集中，也不能仅凭这一点推断因果。',
      ),
    );
    second.append(actions);
    actions.append(
      action(trUI('Back to Figure 1', '返回图 1'), () => {
        scrollReaderPage(1);
        drawSample(box, 0);
        els.log.scrollTop = 0;
      }),
    );
  } else {
    first.append(actions);
    const more = action(follow + ' ↗', () => {
      scrollReaderPage(2);
      drawSample(box, 1);
      els.log.scrollTop = els.log.scrollHeight;
    });
    more.id = 'sample-follow';
    actions.append(more);
  }
}
function targetChanged() {
  if (bilingualActive) setBilingualMode(false);
  bilingualCache.clear();
  guideQuoteCache.clear();
  if (liveTranslateEnabled) setLiveTranslate(false, false);
}
window.addEventListener('reader-target', targetChanged);
window.addEventListener('reader-config', () => {
  targetChanged();
  if (pdf) {
    updateGuideAccess();
    if (!els.guidePanel.hidden) refreshGuide();
  }
});
window.addEventListener('reader-language', () => {
  if (!targetChoice) targetChanged();
  if ($('welcome')) {
    $('welcome').innerHTML = readerWelcomeMarkup();
    updateGuideAccess();
  }
  const sample = $('sample-chat');
  if (sample) drawSample(sample, Number(sample.dataset.step));
  if (pdf) {
    updateScope();
    updatePageLabel();
    for (const [i, state] of pageStates) {
      const n = state.wrap.querySelector('.page-label');
      if (n) n.textContent = trUI('p. ' + i, '第 ' + i + ' 页');
    }
    if (!els.guidePanel.hidden) refreshGuide();
    if (!els.fullTextSearchPanel.hidden) renderFullTextSearch();
  }
  if (!els.noteEditor.hidden)
    els.noteEditorSave.textContent =
      noteEditorState?.mode === 'translation'
        ? trUI('Save translation', '保存译文')
        : trUI('Save note', '保存批注');
  if (!document.querySelector('.note-card textarea')) {
    renderNoteList();
    renderTranslationList();
    renderFormulaList();
  }
  if (!els.formulaPasteEditor.hidden) els.formulaPasteInput.dispatchEvent(new Event('input'));
  if (els.readingHistoryMenu.classList.contains('show')) renderReadingHistory();
  const only = $('academic-translation-only'),
    original = $('academic-original');
  if (only) only.textContent = trUI('Translation', '仅译文');
  if (original) original.textContent = trUI('Original', '原文');
  if (pdf) bilingualButton.textContent = trUI('Bilingual', '双语对照');
  document.querySelectorAll('.answer-model-badge').forEach((b) => {
    b.textContent = answerModelLabel(b.dataset.model);
  });
  academicReader?.syncToolbar();
  requestAnimationFrame(() => {
    if (pdf && !bilingualActive) resizePages();
  });
});
function updateToolbarLabels() {
  els.modelQuick.querySelector('strong').textContent = trUI('Quick', '快速模式');
  els.modelDeep.querySelector('strong').textContent = trUI('In-depth', '深度模式');
  els.visualBox.querySelector('strong').textContent = visualBoxMode
    ? trUI('Selecting', '框选中')
    : trUI('Ask about a figure', '图表提问');
  els.formulaBox.querySelector('strong').textContent = formulaBoxMode
    ? trUI('Selecting', '框选中')
    : trUI('Extract equation', '提取公式');
  els.readerTheme.setAttribute('aria-label', trUI('Toggle theme', '切换深浅模式'));
}
window.addEventListener('reader-language', updateToolbarLabels);
updateToolbarLabels();

if (new URLSearchParams(location.search).get('demo') === '1') {
  openDemo().catch(() => warn(trUI('Could not open the demo.', '示例论文打开失败。')));
}
