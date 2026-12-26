// Bind only interface literals. Never walk a loaded PDF, editor, answer or user's note.
const readerLocale = (() => {
  const key = 'topsight.reader.language';
  const labels = [
    ['Download local edition', '下载本机版'],
    ['GitHub · Source code · AGPL-3.0-only', 'GitHub · 项目源码 · AGPL-3.0-only'],
    ['TopSight Reader', 'TopSight Reader · 顶见文献阅读台'],
    ['TopSight PDF reader', '顶见文献阅读台'],
    ['TopSight', '顶见'],
    ['Main navigation', '主导航'],
    ['Library', '本地文献库'],
    ['Reader', '文献阅读台'],
    ['Equation OCR', '公式识别'],
    ['Backups', '备份与恢复'],
    ['Demo', '示例论文'],
    ['Light / dark mode', '深色 / 浅色模式'],
    ['Toggle light and dark modes', '切换深色或浅色模式'],
    ['API settings', 'API 设置'],
    ['No document open', '尚未打开文献'],
    ['Back to guide', '返回导读'],
    ['Bilingual reading', '双语阅读'],
    ['Undo highlight or note', '撤销上一步高亮或批注'],
    ['Undo highlight', '撤销高亮'],
    ['Redo highlight or note', '重做上一步高亮或批注'],
    ['Redo highlight', '重做高亮'],
    ['Zoom out', '缩小'],
    ['Zoom in', '放大'],
    ['Find text in this document', '在当前文献中搜索原句'],
    ['Search document', '搜索全文'],
    ['Find', '全文搜索'],
    ['Export PDF', '导出批注 PDF'],
    ['Recent files', '我的阅读记录'],
    ['Choose the original PDF again', '重新选择历史 PDF'],
    ['Open another file from this device', '从本机打开另一篇文献'],
    ['Open file', '换一篇'],
    ['Translating this page…', '正在生成这一页的逐段译文…'],
    ['Open a paper or slides', '打开 PDF、Word 或 PPT'],
    [
      'PDFs and notes stay in this browser. Word and PowerPoint files need the local app and LibreOffice.',
      'PDF 和批注保存在此浏览器。Word、PPT 需使用本机版并安装 LibreOffice。',
    ],
    ['Choose a file', '选择文档'],
    ['Continuous bilingual view', '连续双语阅读'],
    ['Resize the document and assistant panes', '调整 PDF 与 AI 边栏宽度'],
    ['Drag to resize. Double-click to reset.', '左右拖动调整宽度，双击恢复默认'],
    ['Reading assistant', 'AI 伴读'],
    ['Ask about this paper or start a discussion', '可围绕文献提问，也可自由讨论'],
    ['Reading tools', '伴读内容'],
    ['Chat', '伴读'],
    ['Guide', '导读'],
    ['Translations', '翻译'],
    ['Equations', '公式'],
    ['Notes', '批注'],
    ['Ask about', '当前提问对象'],
    ['Expand', '展开'],
    ['Clear selection', '取消选区'],
    [
      'Ask about the page or select a passage to focus your question.',
      '打开 PDF 后，可询问当前页；划中文字后，将只针对圈中部分提问。',
    ],
    ['GET STARTED', '阅读起点'],
    ['Read and ask side by side', '从全篇到一段'],
    [
      'Ask a question without losing your place in a paper or lecture.',
      '左侧读原文，右侧梳理思路、追问细节。',
    ],
    ['CLOSE READING', '选段细读'],
    ['Select a passage', '划选或提问'],
    [
      'Highlight a sentence, ask about a figure or turn on live translation to read a passage in another language.',
      '在左侧划中原文，即时翻译；也可以直接提问，读懂概念、公式和研究思路。',
    ],
    ['Select text on the left or ask a question below', '划中左侧原文，或在下方输入问题'],
    ['Reading guide', '辅助导读'],
    ['Export to Word ↗', '导出 Word ↗'],
    ['The guide is saved with this paper in your browser.', '导读与论文保存在此浏览器。'],
    ['Open a paper to generate a reading guide.', '打开论文后，可以从这里开始辅助导读。'],
    ['Create guide', '生成辅助导读'],
    ['Saved translations', '翻译记录'],
    ['Select translations to export to Word', '选择翻译记录并导出为 Word'],
    ['Export to Word', '导出 Word'],
    ['0 selected', '已选 0 条'],
    ['Select all', '全选'],
    ['Cancel', '取消'],
    ['Saved equations', '公式记录'],
    ['Select equations to export to Word', '选择公式记录并导出为 Word'],
    ['Extract another', '继续提取公式'],
    ['Copy selection', '复制所选'],
    ['Export selected', '导出所选 Word'],
    ['Upload image', '上传公式图片'],
    ['Paste LaTeX', '粘贴 LaTeX'],
    ['LaTeX source', 'LaTeX 源码'],
    ['Save equation', '保存公式'],
    ['Add note', '写批注'],
    ['Close note editor', '关闭批注编辑'],
    ['Write a note, question or revision…', '写下你的理解、疑问或修改后的观点……'],
    ['Bookmark', '插入书签'],
    ['Save note', '保存批注'],
    ['Search this document', '搜索当前文献'],
    ['Search the text and footnotes', '搜索正文或脚注中的原句'],
    ['Close search', '关闭全文搜索'],
    ['Type a word or phrase to search this PDF.', '输入词句后，在当前 PDF 中查找。'],
    ['Chat mode', '自由问答方式'],
    ['Quick reply', '自由问答·快速'],
    ['In-depth reply', '自由问答·深度'],
    ['Translate text as you select it', '开启后，划中原文即自动翻译'],
    ['Live translation', '实时划译'],
    ['Turn on to translate selections', '点击开启；划中即译'],
    [
      'Draw a box around a figure or table, then ask about it below',
      '点击开启后，框住图或表，再在下方自由提问',
    ],
    ['Select a figure', '框选图表提问'],
    ['Select all or part of it', '整图、局部都可框'],
    [
      'Draw a box around one equation or a vertical group of equations',
      '点击开启后，框住完整公式或纵向公式组即可提取',
    ],
    ['Extract equation', '提取公式'],
    ['Draw a box to extract an equation', '点击开启；框中即提取'],
    ['Ask about this document…', '围绕当前文献自由提问……'],
    ['Send', '发送'],
    ['Ask', '提问'],
    ['Highlight', '高亮'],
    ['Link translation', '确认配对译文'],
    ['Highlight sentence', '高亮整句'],
    ['Highlight selection', '高亮选中部分'],
    ['Read full note →', '展开完整批注 →'],
    ['Close', '关闭'],
    [
      'Use a Chat Completions compatible API. Reading and notes work without a key.',
      '支持 OpenAI Chat Completions 兼容接口。阅读和批注无需配置。',
    ],
    ['API endpoint', '接口地址'],
    ['Optional for a local model without authentication', '本地免密模型可留空'],
    ['Quick model', '快速模型'],
    ['Model ID', '模型 ID'],
    ['In-depth model', '深度模型'],
    ['Defaults to the quick model', '留空使用快速模型'],
    ['Vision model', '视觉模型'],
    ['For figures and equations. Defaults to the active model.', '图表、截图与公式识别，留空使用当前模型'],
    [
      'Questions may send relevant passages, page images and up to six recent exchanges. Live translation sends selected text. Bilingual mode requests pages as you read. Your provider may charge for these requests.',
      '开启 AI 后，提问可能发送本篇相关段落、页图与最近六轮对话。实时划译在选中时发送，双语阅读会逐页请求。调用费用由你的服务商收取。',
    ],
    ['Clear settings', '清除配置'],
    ['Test connection', '测试连接'],
    ['Save settings', '保存设置'],
    [
      'Files and notes live in this browser. Download a backup before clearing site data or switching devices. Backups include the original PDF and are unencrypted.',
      '当前浏览器保存原文与阅读记录。清除网站数据或换设备前，请下载备份。备份含原文，未加密。',
    ],
    ['Open document', '打开文档'],
    ['Import backup', '导入备份'],
    ['Back up this paper', '备份当前论文'],
    ['Delete this equation?', '删除这条公式记录？'],
    ['This will remove the equation from your local reading history.', '将从本地阅读记录中移除这条公式。'],
    ['Confirm deletion', '确认删除'],
    ['Ask about a figure', '图表提问'],
    ['Quick', '快速模式'],
    ['In-depth', '深度模式'],
    ['Outline and bookmarks', '目录与书签'],
    ['Jump to a section, view bookmarks or return to your place', '跳转章节、查看书签及返回阅读位置'],
    ['Outline', '目录·书签'],
    ['Contents', '目录'],
    ['Bookmarks', '书签'],
    ['Close outline and bookmarks', '关闭目录与书签'],
    ['Back to reading position', '返回阅读位置'],
    ['Introduction', '引言'],
    ['Literature review', '文献综述'],
    ['Abstract', '摘要'],
    ['Conclusion', '结论'],
    ['References', '参考文献'],
    ['Appendix', '附录'],
    ['Data', '数据'],
    ['Could not save bookmark. Check available storage.', '书签未能保存，请检查浏览器存储空间。'],
    ['Select the passage again to locate it.', '选区位置暂时不可读，请重新划选。'],
    ['Already bookmarked.', '这里已有书签。'],
    ['Remove some bookmarks before adding more.', '这篇文献的书签较多，请先删除不需要的书签。'],
    ['Select a shorter passage to bookmark.', '请缩小选区后插入书签。'],
    ['Reading position', '阅读位置'],
    ['Bookmark saved. Open Outline to return here.', '书签已插入，可从右侧“目录·书签”返回这里。'],
    ['bookmarks', '个书签'],
    ['Select text and click Bookmark.', '划中一段文字，点击“插入书签”。'],
    ['·', '页 ·'],
    ['Delete bookmark', '删除书签'],
    [
      'Bookmarks stay in this browser. Download a backup to keep a separate copy.',
      '书签随本机阅读记录保存。需要长期保留时，可在阅读记录里开启“长期”。',
    ],
    ['Collapse', '收起'],
    [' subsections', '的小节'],
    ['Could not load the outline. Click to retry.', '中文目录暂未整理完成，点击重试'],
    ['Loading outline…', '正在整理中文目录…'],
    ['Open the outline to see sections in this paper.', '打开目录后会显示论文实际章节。'],
    ['The outline is incomplete.', '中文目录尚未完成'],
    ['View bookmark', '查看书签'],
    ['Remove bookmark', '删除这个书签'],
    ['Back to text', '返回正文'],
    ['Return to the footnote reference', '返回刚才点击脚注的位置'],
    ['View footnote', '查看脚注'],
    ['Selected text', '圈中部分'],
    ['Edit', '编辑'],
    ['Selected passage', '选中部分'],
    ['Sentence', '整句'],
    ['Selected', '已选'],
    ['Select', '选择'],
    ['figure', '图表'],
    ['equations', '条公式'],
    ['Download', '下载'],
    ['Reading notes', '阅读记录'],
    ['Paper', '论文'],
    [' passages,', '段文字，'],
    ['Delete', '删除'],
    ['Equation group', '公式组'],
    ['Text', '正文'],
    ['Footnote', '脚注'],
    ['Original', '原文'],
    ['Bilingual', '双语'],
    ['Translated', '仅译文'],
    ['Full screen', '全屏阅读'],
    ['Close assistant', '关闭 AI 伴读'],
    ['Versions', '历史'],
    ['Back up', '备份'],
    ['Remove', '移除'],
    ['Selection', '选区'],
    ['Translate into', '翻译目标语言'],
    [' ·', ' ·'],
    ['See a sample question', '查看示例问答'],
  ];
  let language = 'en';
  try {
    if (localStorage.getItem(key) === 'zh') language = 'zh';
  } catch {}
  const requested = new URLSearchParams(location.search).get('lang');
  if (['en', 'zh'].includes(requested)) language = requested;
  const tr = (english, chinese) => (language === 'zh' ? chinese : english);
  const bindings = [];
  const reverse = new Map(labels.map((pair) => [pair[0], pair]));
  for (const pair of labels) reverse.set(pair[1], pair);
  function bind(root) {
    const elements = [root, ...root.querySelectorAll('*')];
    for (const el of elements) {
      if (el.matches('script,style,svg,option,#language')) continue;
      for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
        const pair = reverse.get(el.getAttribute(attr));
        if (pair)
          bindings.push(() => {
            if (el.isConnected) el.setAttribute(attr, tr(...pair));
          });
      }
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const value = node.data.trim(),
          pair = reverse.get(value);
        if (!pair) continue;
        const [prefix, suffix] = [node.data.match(/^\s*/)[0], node.data.match(/\s*$/)[0]];
        bindings.push(() => {
          if (node.isConnected) node.data = prefix + tr(...pair) + suffix;
        });
      }
    }
  }
  function render() {
    document.documentElement.lang = tr('en', 'zh-CN');
    const button = document.getElementById('language');
    if (!button) return;
    button.textContent = tr('中文', 'English');
    button.lang = tr('zh-CN', 'en');
    button.setAttribute('aria-label', tr('切换到中文', 'Switch to English'));
    for (const update of bindings) update();
  }
  document.documentElement.lang = tr('en', 'zh-CN');
  function start() {
    bind(document.documentElement);
    render();
    document.getElementById('language').addEventListener('click', () => {
      language = tr('zh', 'en');
      const next = new URL(location.href);
      next.searchParams.delete('lang');
      next.searchParams.delete('demo');
      window.history.replaceState(null, '', next);
      try {
        localStorage.setItem(key, language);
      } catch {}
      render();
      window.dispatchEvent(new Event('reader-language'));
    });
  }
  return { tr, bind, start, code: () => language };
})();
const trUI = readerLocale.tr;
// The interface and translation target can be changed independently.
let targetChoice = '';
try {
  targetChoice = localStorage.getItem('topsight.reader.translationTarget') || '';
} catch {}
function targetLanguage() {
  return targetChoice || readerLocale.code();
}
function chooseTarget(next) {
  const old = targetLanguage();
  targetChoice = next;
  try {
    if (next) localStorage.setItem('topsight.reader.translationTarget', next);
    else localStorage.removeItem('topsight.reader.translationTarget');
  } catch {}
  if (targetLanguage() !== old) window.dispatchEvent(new Event('reader-target'));
}
function inTranslationLanguage(en, zh) {
  return targetLanguage() === 'zh' ? zh : en;
}
