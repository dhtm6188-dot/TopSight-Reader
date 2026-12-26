// Navigation and bookmarks stay local to the local document.
export function createReaderNavigation(api) {
  let scope = '',
    books = [],
    outline = [],
    outlineTask = null,
    returns = [],
    expanded = new Set(),
    activeTab = 'chapters',
    outlineError = false;
  const shell = document.createElement('div');
  shell.className = 'reader-navigation';
  shell.hidden = true;
  shell.innerHTML = trUI(
    '<button class="reader-nav-ball" type="button" aria-label="Outline and bookmarks" aria-expanded="false" title="Jump to a section, view bookmarks or return to your place"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/></svg><span>Outline</span><span class="reader-nav-count" hidden></span></button><div class="reader-nav-panel" hidden><div class="reader-nav-head"><button type="button" data-tab="chapters">Contents</button><button type="button" data-tab="bookmarks">Bookmarks</button><button type="button" class="reader-nav-close" aria-label="Close outline and bookmarks">×</button></div><button class="reader-nav-back" type="button" hidden>Back to reading position</button><div class="reader-nav-list"></div></div>',
    '<button class="reader-nav-ball" type="button" aria-label="目录与书签" aria-expanded="false" title="跳转章节、查看书签及返回阅读位置"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/></svg><span>目录·书签</span><span class="reader-nav-count" hidden></span></button><div class="reader-nav-panel" hidden><div class="reader-nav-head"><button type="button" data-tab="chapters">目录</button><button type="button" data-tab="bookmarks">书签</button><button type="button" class="reader-nav-close" aria-label="关闭目录与书签">×</button></div><button class="reader-nav-back" type="button" hidden>返回阅读位置</button><div class="reader-nav-list"></div></div>',
  );
  api.host.appendChild(shell);
  readerLocale.bind(shell);
  window.addEventListener('reader-language', () => {
    outline = [];
    sync();
    render();
  });
  const ball = shell.querySelector('.reader-nav-ball'),
    panel = shell.querySelector('.reader-nav-panel'),
    list = shell.querySelector('.reader-nav-list'),
    back = shell.querySelector('.reader-nav-back');
  const state = () => api.state(),
    key = (owner, doc) => 'topsight.reader.bookmarks.v1.' + owner + '.' + doc;
  const displayHeading = (text) => {
    if (readerLocale.code() === 'en') return text;
    const known = {
      Introduction: trUI('Introduction', '引言'),
      'Literature review': trUI('Literature review', '文献综述'),
      Abstract: trUI('Abstract', '摘要'),
      Conclusion: trUI('Conclusion', '结论'),
      Conclusions: trUI('Conclusion', '结论'),
      References: trUI('References', '参考文献'),
      Appendix: trUI('Appendix', '附录'),
      Data: trUI('Data', '数据'),
    };
    const m = text.match(/^(\d+(?:\.\d+)*[.]?\s+)(.*)$/),
      core = m?.[2] || text;
    return known[core] ? (m?.[1] || '') + known[core] : /[\u3400-\u9fff]/.test(core) ? text : null;
  };
  const svg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  function sync() {
    const s = state(),
      next = s.owner + '|' + s.doc;
    shell.hidden = !s.pdf || !s.owner;
    if (next !== scope) {
      api.scopeChanged?.();
      scope = next;
      books = [];
      outline = [];
      outlineTask = null;
      outlineError = false;
      returns = [];
      expanded.clear();
      panel.hidden = true;
      ball.setAttribute('aria-expanded', 'false');
      try {
        const saved = api.readBooks();
        if (Array.isArray(saved))
          books = saved
            .filter(
              (b) =>
                b &&
                typeof b.id === 'string' &&
                typeof b.label === 'string' &&
                b.label.length <= 24000 &&
                Number.isInteger(b.target?.page) &&
                b.target.page >= 1 &&
                b.target.page <= s.pdf?.numPages &&
                Array.isArray(b.target?.pages) &&
                b.target.pages.length > 0 &&
                b.target.pages.length <= 20 &&
                b.target.pages.every(
                  (p) =>
                    Number.isInteger(p.page) &&
                    p.page >= 1 &&
                    p.page <= s.pdf.numPages &&
                    Array.isArray(p.rects) &&
                    p.rects.length <= 1000 &&
                    p.rects.every((r) =>
                      ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(r[k]) && r[k] >= 0 && r[k] <= 1),
                    ),
                ),
            )
            .slice(0, 200);
      } catch (_e) {}
    }
    render();
    decorateOriginal();
  }
  function save(next) {
    const s = state();
    try {
      api.saveBooks(next);
      books = next;
      render();
      decorateOriginal();
      for (const p of s.flow?.pages.values() || []) decorateFlow(p);
      return true;
    } catch (_e) {
      api.status(
        trUI('Could not save bookmark. Check available storage.', '书签未能保存，请检查浏览器存储空间。'),
        'error',
      );
      return false;
    }
  }
  function addBookmark(target, hint = '') {
    const s = state();
    if (!target || !s.owner || !s.pdf || s.removed) return;
    const snapshot = api.snapshot(target);
    if (!snapshot.pages.some((p) => p.rects.length)) {
      api.status(trUI('Select the passage again to locate it.', '选区位置暂时不可读，请重新划选。'), 'info');
      return;
    }
    const signature = JSON.stringify(snapshot.pages.map((p) => [p.page, p.rects]));
    if (books.some((b) => b.signature === signature)) {
      api.status(trUI('Already bookmarked.', '这里已有书签。'), 'info');
      return;
    }
    if (books.length >= 200) {
      api.status(
        trUI('Remove some bookmarks before adding more.', '这篇文献的书签较多，请先删除不需要的书签。'),
        'info',
      );
      return;
    }
    const text = String(snapshot.rawText || snapshot.text || '').trim();
    if (text.length > 24000) {
      api.status(trUI('Select a shorter passage to bookmark.', '请缩小选区后插入书签。'), 'info');
      return;
    }
    const entry = {
      id: crypto.randomUUID(),
      label:
        String(hint || '').trim() || snapshot.bilingualQuote || text || trUI('Reading position', '阅读位置'),
      signature,
      target: snapshot,
      createdAt: new Date().toISOString(),
    };
    if (save([...books, entry]))
      api.status(
        trUI('Bookmark saved. Open Outline to return here.', '书签已插入，可从右侧“目录·书签”返回这里。'),
        'success',
      );
  }
  function capture() {
    const s = state();
    if (!s.bilingual) {
      const page = s.pages.get(s.page),
        bounds = page?.wrap.getBoundingClientRect(),
        root = api.originalViewer.getBoundingClientRect();
      return {
        page: s.page,
        ratio: bounds ? Math.max(0, Math.min(1, (root.top + 45 - bounds.top) / bounds.height)) : 0,
      };
    }
    const root = s.view.getBoundingClientRect(),
      p =
        [...(s.flow?.pages.values() || [])].find(
          (p) => p.node.getBoundingClientRect().bottom > root.top + 48,
        ) || s.flow?.pages.get(s.page);
    if (!p) return { page: s.page, ratio: 0 };
    const item = p.items.find((i) => !i.node.hidden && i.node.getBoundingClientRect().bottom > root.top + 48),
      row = item && p.rows?.find((r) => item.block.ids.includes(r.id) && r.id.startsWith('r'));
    if (item)
      return {
        page: p.no,
        ids: item.block.ids.join(','),
        offset: item.node.getBoundingClientRect().top - root.top,
        ratio: row?.box[1] || 0,
      };
    const b = p.preview.getBoundingClientRect();
    return { page: p.no, ratio: b.height ? Math.max(0, Math.min(1, (root.top + 45 - b.top) / b.height)) : 0 };
  }
  async function locate(point) {
    const before = scope,
      s = state();
    if (!s.pdf || !Number.isInteger(point.page) || point.page < 1 || point.page > s.pdf.numPages) return;
    api.clearSelection();
    api.setPage(point.page);
    if (!s.bilingual) {
      await api.ensurePage(point.page);
      if (before === scope) api.scrollOriginal(point.page, point.ratio || 0);
      api.originalViewer.scrollLeft = point.left || 0;
      return;
    }
    const p = s.flow?.pages.get(point.page);
    if (!p) return;
    await api.ensurePreview(p);
    if (before !== scope || s.flow !== state().flow) return;
    const root = s.view.getBoundingClientRect(),
      item = p.items.find(
        (i) =>
          !i.node.hidden &&
          (point.ids
            ? i.block.ids.join(',') === point.ids
            : (p.rows || []).some(
                (r) =>
                  r.id.startsWith('r') && i.block.ids.includes(r.id) && r.box[1] + r.box[3] >= point.ratio,
              )),
      );
    let top;
    if (item) {
      top =
        item.node.getBoundingClientRect().top -
        root.top -
        (Number.isFinite(point.offset) ? point.offset : 48);
    } else {
      const image = p.preview.getBoundingClientRect();
      top =
        (image.height ? image.top + image.height * (point.ratio || 0) : p.node.getBoundingClientRect().top) -
        root.top -
        48;
    }
    s.view.scrollTop += top;
    api.syncPage();
  }
  async function go(point, id) {
    if (returns.at(-1)?.id === id) {
      await goBack();
      return;
    }
    returns.push({ id, point: capture() });
    if (returns.length > 12) returns.shift();
    render();
    await locate(point);
  }
  async function goBack() {
    const item = returns.pop();
    render();
    if (item) await locate(item.point);
  }
  function button(text, action, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className = cls;
    b.addEventListener('click', action);
    return b;
  }
  function render() {
    const count = shell.querySelector('.reader-nav-count');
    count.hidden = !books.length;
    count.textContent = String(books.length);
    ball.setAttribute(
      'aria-label',
      trUI('Outline and bookmarks', '目录与书签') +
        (books.length ? '，' + books.length + trUI(' bookmarks', ' 个书签') : ''),
    );
    shell.querySelector('[data-tab=bookmarks]').textContent =
      trUI('Bookmarks', '书签') + (books.length ? ' (' + books.length + ')' : '');
    back.hidden = !returns.length;
    list.replaceChildren();
    shell
      .querySelectorAll('[data-tab]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === activeTab)));
    if (activeTab === 'bookmarks') {
      if (!books.length) {
        const p = document.createElement('p');
        p.textContent = trUI('Select text and click Bookmark.', '划中一段文字，点击“插入书签”。');
        list.appendChild(p);
      }
      for (const b of [...books].sort(
        (a, b) =>
          a.target.page - b.target.page ||
          (a.target.pages[0]?.rects[0]?.y || 0) - (b.target.pages[0]?.rects[0]?.y || 0),
      )) {
        const row = document.createElement('div');
        row.className = 'reader-bookmark-row';
        const open = button(
            trUI('p. ', '第 ') + b.target.page + trUI(' · ', ' 页 · ') + b.label.slice(0, 38),
            () => go({ page: b.target.page, ratio: b.target.pages[0]?.rects[0]?.y || 0 }, 'bookmark:' + b.id),
            'reader-bookmark-open',
          ),
          del = button('×', () => save(books.filter((x) => x.id !== b.id)), 'reader-bookmark-delete');
        del.setAttribute('aria-label', trUI('Delete bookmark ', '删除书签 ') + b.label.slice(0, 24));
        const number = document.createElement('span');
        number.className = 'reader-bookmark-number';
        number.textContent = trUI('Bookmarks ', '书签 ') + (books.indexOf(b) + 1);
        open.prepend(number);
        open.title = b.label;
        row.append(open, del);
        list.appendChild(row);
      }
      const hint = document.createElement('p');
      hint.className = 'reader-bookmark-lifetime';
      hint.textContent = trUI(
        'Bookmarks stay in this browser. Download a backup to keep a separate copy.',
        '书签随本机阅读记录保存。需要长期保留时，可在阅读记录里开启“长期”。',
      );
      list.appendChild(hint);
    } else if (outline.length) {
      for (const item of outline) {
        let ancestor = item.parent,
          visible = true;
        while (ancestor) {
          if (!expanded.has(ancestor)) {
            visible = false;
            break;
          }
          ancestor = outline.find((x) => x.id === ancestor)?.parent;
        }
        if (!visible) continue;
        const row = document.createElement('div');
        row.className = 'reader-chapter-row';
        row.style.paddingLeft = (item.depth || 0) * 10 + 'px';
        const jump = button(
          item.label,
          () => go({ page: item.page, ratio: item.y }, 'chapter:' + item.id),
          'reader-chapter',
        );
        jump.title = item.original || item.label;
        row.appendChild(jump);
        if (outline.some((x) => x.parent === item.id)) {
          const toggle = button(
            expanded.has(item.id) ? '−' : '+',
            () => {
              if (expanded.has(item.id)) expanded.delete(item.id);
              else expanded.add(item.id);
              render();
            },
            'reader-chapter-expand',
          );
          toggle.setAttribute(
            'aria-label',
            (expanded.has(item.id) ? trUI('Collapse', '收起') : trUI('Expand', '展开')) +
              item.label +
              trUI(' subsections', '的小节'),
          );
          row.appendChild(toggle);
        }
        list.appendChild(row);
      }
    } else {
      if (outlineError) {
        list.appendChild(
          button(
            trUI('Could not load the outline. Click to retry.', '中文目录暂未整理完成，点击重试'),
            () => {
              outlineError = false;
              void ensureOutline();
            },
          ),
        );
        return;
      }
      const p = document.createElement('p');
      p.textContent = outlineTask
        ? trUI('Loading outline…', '正在整理中文目录…')
        : trUI('Open the outline to see sections in this paper.', '打开目录后会显示论文实际章节。');
      list.appendChild(p);
    }
  }
  async function ensureOutline() {
    if (outline.length || outlineTask) return outlineTask;
    const s = state(),
      expected = scope;
    outlineError = false;
    outlineTask = (async () => {
      const embedded = await s.pdf.getOutline(),
        info = await s.pdf.getMetadata().catch(() => null),
        paperTitle = String(info?.info?.Title || '')
          .replace(/\s+/g, ' ')
          .trim(),
        items = [];
      async function visit(nodes, depth = 0, parent = null) {
        for (const n of nodes || []) {
          let current = parent;
          const root = depth === 0 && n.items?.length && n.title?.replace(/\s+/g, ' ').trim() === paperTitle;
          if (items.length >= 600 || depth > 12) break;
          let dest = typeof n.dest === 'string' ? await s.pdf.getDestination(n.dest) : n.dest;
          if (Array.isArray(dest) && !root) {
            const index = typeof dest[0] === 'number' ? dest[0] : await s.pdf.getPageIndex(dest[0]);
            if (index >= 0 && index < s.pdf.numPages && n.title?.trim()) {
              const page = await s.pdf.getPage(index + 1),
                v = page.getViewport({ scale: 1 }),
                top =
                  dest[1]?.name === 'XYZ'
                    ? dest[3]
                    : ['FitH', 'FitBH'].includes(dest[1]?.name)
                      ? dest[2]
                      : dest[1]?.name === 'FitR'
                        ? dest[5]
                        : null,
                y = Number.isFinite(top) ? v.convertToViewportPoint(0, top)[1] / v.height : 0;
              current = 'pdf-' + items.length;
              items.push({
                id: current,
                parent,
                depth: parent ? (items.find((x) => x.id === parent)?.depth || 0) + 1 : 0,
                original: n.title.trim(),
                page: index + 1,
                y: Math.max(0, Math.min(1, y)),
                label: displayHeading(n.title.trim()),
              });
            }
          }
          await visit(n.items, depth + 1, current);
        }
      }
      await visit(embedded);
      if (!items.length) items.push(...(await api.resolveOutline(s.pdf)));
      else if (items.some((item) => !item.label)) {
        const translated = await api.translateOutline(items);
        const labels = new Map(translated.map((item) => [item.id, item.label]));
        for (let i = 0; i < items.length; i++) {
          const label = labels.get('h' + String(i + 1).padStart(4, '0'));
          if (typeof label !== 'string' || !label.trim())
            throw new Error(trUI('The outline is incomplete.', '中文目录尚未完成'));
          items[i].label = label;
        }
      }
      if (expected === scope) outline = items;
    })()
      .catch(() => {
        if (expected === scope) outlineError = true;
      })
      .finally(() => {
        if (expected === scope) {
          outlineTask = null;
          render();
        }
      });
    render();
    return outlineTask;
  }
  function open(tab = 'chapters') {
    sync();
    activeTab = tab;
    panel.hidden = false;
    ball.setAttribute('aria-expanded', 'true');
    render();
    if (tab === 'chapters') void ensureOutline();
  }
  function flag(book) {
    const mark = document.createElement('span');
    mark.className = 'reader-bookmark-mark';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'reader-bookmark-flag';
    b.innerHTML = svg;
    const name = document.createElement('span');
    name.textContent = trUI('Bookmarks ', '书签 ') + (books.indexOf(book) + 1);
    b.appendChild(name);
    b.title = book.label.slice(0, 160);
    b.setAttribute(
      'aria-label',
      trUI('View bookmark ', '查看书签 ') + (books.indexOf(book) + 1) + ' ' + book.label.slice(0, 24),
    );
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      open('bookmarks');
    });
    const remove = button(
      '×',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        save(books.filter((x) => x.id !== book.id));
      },
      'reader-bookmark-remove',
    );
    remove.title = trUI('Remove bookmark', '删除这个书签');
    remove.setAttribute('aria-label', trUI('Delete bookmark ', '删除书签 ') + (books.indexOf(book) + 1));
    mark.append(b, remove);
    return mark;
  }
  function decorateOriginal(page) {
    const s = state();
    for (const [no, p] of s.pages) {
      if (page && page !== no) continue;
      p.ann.querySelectorAll('.reader-bookmark-mark,.reader-bookmark-range').forEach((n) => n.remove());
      for (const book of books) {
        const part = book.target.pages.find((p) => p.page === no);
        if (!part?.rects.length) continue;
        const marker = flag(book);
        marker.style.top = part.rects[0].y * 100 + '%';
        p.ann.appendChild(marker);
      }
    }
  }
  function decorateFlowBookmarks(page) {
    page.body.querySelectorAll('.reader-bookmark-mark').forEach((n) => n.remove());
    for (const item of page.items) item.node.classList.remove('has-reader-bookmark');
    for (const book of books) {
      let found = false;
      for (const part of book.target.pages) {
        const prefix =
          part.page === page.no
            ? 'r'
            : part.page === page.no - 1
              ? 'p'
              : part.page === page.no + 1
                ? 'n'
                : null;
        if (!prefix) continue;
        const box = part.rects[0];
        if (!box) continue;
        const item = page.items.find(
          (i) =>
            !i.node.hidden &&
            (page.rows || []).some(
              (r) =>
                r.id.startsWith(prefix) &&
                i.block.ids.includes(r.id) &&
                box.y >= r.box[1] - 0.02 &&
                box.y <= r.box[1] + r.box[3] + 0.02,
            ),
        );
        if (item) {
          item.node.querySelector('.flow-pair-head')?.prepend(flag(book));
          found = true;
          break;
        }
      }
      const part = book.target.pages.find((p) => p.page === page.no),
        box = part?.rects[0];
      if (!found && box && !page.items.length && page.preview.src) {
        const marker = flag(book),
          a = page.preview.getBoundingClientRect(),
          b = page.body.getBoundingClientRect();
        marker.classList.add('reader-preview-bookmark');
        marker.style.top = a.top - b.top + box.y * a.height + 'px';
        page.body.appendChild(marker);
      }
    }
  }
  function footnoteNumbers(page) {
    const notes = [];
    for (const item of page.items.filter((i) => i.block.kind === 'footnote')) {
      const rows = (page.rows || []).filter((r) => item.block.ids.includes(r.id) && r.id.startsWith('r')),
        firstX = rows[0]?.box[0];
      for (const row of rows) {
        const m = row.text.match(/^(\d{1,2})\s+/);
        if (m && Math.abs(row.box[0] - firstX) < 0.035) notes.push({ number: m[1], item, row });
      }
    }
    return notes;
  }
  async function decorateFootnotes(page) {
    page.node.querySelectorAll('.reader-footnote-hit,.reader-footnote-back').forEach((n) => n.remove());
    const expected = scope,
      s = state(),
      notes = footnoteNumbers(page);
    if (!notes.length) return;
    const material = await api.nativePage(page.no);
    if (expected !== scope || s.flow !== state().flow) return;
    const spans = material.content.items
        .filter((x) => x.str?.trim())
        .map((x) => {
          const m = api.transform(material.viewport.transform, x.transform),
            font = Math.hypot(m[2], m[3]);
          return {
            text: x.str.trim(),
            font,
            x: m[4] / material.viewport.width,
            y: (m[5] - font) / material.viewport.height,
            w: x.width / material.viewport.width,
            h: font / material.viewport.height,
            baseline: m[5] / material.viewport.height,
          };
        }),
      body = spans
        .filter((x) => x.text.length > 30)
        .map((x) => x.font)
        .sort((a, b) => a - b),
      base = body[Math.floor(body.length / 2)] || 12;
    for (const note of notes) {
      const label = note.item.node.querySelector('.flow-pair-head'),
        returnLink = button(
          trUI('Back to text ', '返回正文 ') + note.number,
          () => goBack(),
          'reader-footnote-back',
        );
      returnLink.title = trUI('Return to the footnote reference', '返回刚才点击脚注的位置');
      label?.appendChild(returnLink);
      for (const span of spans.filter((x) => x.text === note.number && x.font < base * 0.88)) {
        const prior = spans
          .filter(
            (x) =>
              x.text !== span.text &&
              x.font >= base * 0.88 &&
              x.x + x.w <= span.x + 0.005 &&
              span.x - (x.x + x.w) < 0.03 &&
              Math.abs(x.baseline - span.baseline) < 0.012,
          )
          .at(-1);
        if (!prior || !/(?:[A-Za-z]{2,}|[.!?,;:)])$/.test(prior.text)) continue;
        const item = page.items.find(
          (i) =>
            ['paragraph', 'caption'].includes(i.block.kind) &&
            (page.rows || []).some(
              (r) =>
                i.block.ids.includes(r.id) &&
                r.id.startsWith('r') &&
                span.x >= r.box[0] - 0.01 &&
                span.x <= r.box[0] + r.box[2] + 0.01 &&
                span.y >= r.box[1] - 0.02 &&
                span.y <= r.box[1] + r.box[3] + 0.02,
            ),
        );
        if (!item) continue;
        const source = item.node.querySelector('.bilingual-source'),
          action = () =>
            go(
              { page: page.no, ids: note.item.block.ids.join(','), ratio: note.row.box[1] },
              'footnote:' + page.no + ':' + note.number,
            );
        let linked = false;
        for (const image of source.querySelectorAll('img[data-flow-source-box]')) {
          const box = JSON.parse(image.dataset.flowSourceBox);
          if (
            Number(image.dataset.flowSourcePage) !== page.no ||
            span.x < box[0] ||
            span.x > box[0] + box[2] ||
            span.y < box[1] ||
            span.y > box[1] + box[3]
          )
            continue;
          const link = button('', action, 'reader-footnote-hit');
          link.setAttribute('aria-label', trUI('View footnote ', '查看脚注 ') + note.number);
          link.title = trUI('View footnote ', '查看脚注 ') + note.number;
          const a = image.getBoundingClientRect(),
            b = source.getBoundingClientRect();
          Object.assign(link.style, {
            left: a.left - b.left + ((span.x - box[0]) / box[2]) * a.width - 3 + 'px',
            top: a.top - b.top + ((span.y - box[1]) / box[3]) * a.height - 3 + 'px',
            width: Math.max(14, (span.w / box[2]) * a.width + 6) + 'px',
            height: Math.max(16, (span.h / box[3]) * a.height + 6) + 'px',
          });
          source.appendChild(link);
          linked = true;
        }
        if (!linked && !source.querySelector('img')) {
          const text = source.textContent,
            before = prior.text.slice(-20),
            at = text.indexOf(before);
          if (at >= 0) {
            const start = at + before.length,
              tail = text.slice(start),
              m = tail.match(new RegExp('^\\s*' + note.number + '(?![0-9])'));
            if (m) {
              const pos = start + m[0].length - note.number.length;
              if (source.childNodes.length === 1) {
                source.replaceChildren(
                  document.createTextNode(text.slice(0, pos)),
                  button(note.number, action, 'reader-footnote-text'),
                  document.createTextNode(text.slice(pos + note.number.length)),
                );
              }
            }
          }
        }
      }
    }
  }
  function decorateFlow(page) {
    decorateFlowBookmarks(page);
    void decorateFootnotes(page).catch(() => {});
  }
  ball.addEventListener('click', () => {
    if (panel.hidden) open(activeTab);
    else {
      panel.hidden = true;
      ball.setAttribute('aria-expanded', 'false');
    }
  });
  shell.querySelector('.reader-nav-close').addEventListener('click', () => {
    panel.hidden = true;
    ball.setAttribute('aria-expanded', 'false');
  });
  shell.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => open(b.dataset.tab)));
  back.addEventListener('click', () => goBack());
  document.addEventListener('pointerdown', (e) => {
    if (!shell.contains(e.target)) {
      panel.hidden = true;
      ball.setAttribute('aria-expanded', 'false');
    }
  });
  return {
    reload() {
      scope = '';
      sync();
    },
    sync,
    addBookmark,
    decorateOriginal,
    decorateFlow,
    open,
    goBack,
    capture,
    locate,
    deleteDocument: (owner, doc) => {
      const s = state();
      if (owner === s.owner && doc === s.doc) {
        books = [];
        returns = [];
        render();
        decorateOriginal();
      }
    },
  };
}
