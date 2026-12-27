readerLocale.start();
(function () {
  const dialog = document.getElementById('formulaDeleteDialog'),
    cancel = document.getElementById('formulaDeleteCancel');
  let pending = null;
  function finish(confirmed) {
    const choice = pending;
    pending = null;
    if (dialog.open) dialog.close();
    choice?.resolve(Boolean(confirmed && choice.owner === choice.getOwner()));
  }
  window.TopsightRecordDelete = {
    confirm({ time, getOwner }) {
      if (pending) return Promise.resolve(false);
      document.getElementById('formulaDeleteTime').textContent = time;
      return new Promise((resolve) => {
        pending = { resolve, owner: getOwner(), getOwner };
        dialog.showModal();
        cancel.focus();
      });
    },
  };
  cancel.addEventListener('click', () => finish(false));
  document.getElementById('formulaDeleteConfirm').addEventListener('click', () => finish(true));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish(false);
  });
  dialog.addEventListener('close', () => {
    if (pending && !dialog.open) finish(false);
  });
})();

(() => {
  const side = document.querySelector('.chat-side'),
    composer = side.querySelector('.composer');
  const scope = side.querySelector('.scope'),
    quick = composer.querySelector('.quick'),
    original = composer.querySelector('.model-switch');
  side.querySelector('.assistant-head').prepend(scope);
  const tools = document.createElement('div');
  tools.className = 'compact-tools';
  tools.append(quick, original);
  composer.appendChild(tools);
  const chart = document.getElementById('visualbox');
  chart.querySelector('strong').textContent = trUI('Ask about a figure', '图表提问');
  chart.setAttribute('aria-label', trUI('Select a figure', '框选图表提问'));
  for (const [id, label, full] of [
    ['modelquick', trUI('Quick', '快速模式'), trUI('Quick reply', '自由问答·快速')],
    ['modeldeep', trUI('In-depth', '深度模式'), trUI('In-depth reply', '自由问答·深度')],
  ]) {
    const button = document.getElementById(id);
    button.querySelector('strong').textContent = label;
    button.setAttribute('aria-label', full);
  }
})();

(() => {
  const trigger = document.getElementById('nav-toggle');
  const links = document.getElementById('main-links');
  const close = () => trigger.setAttribute('aria-expanded', 'false');
  trigger.onclick = () =>
    trigger.setAttribute('aria-expanded', String(trigger.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', (e) => {
    if (!trigger.contains(e.target)) close();
  });
  document.addEventListener('focusin', (e) => {
    if (!trigger.contains(e.target) && !links.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
      close();
      trigger.focus();
    }
  });
  function label() {
    trigger.setAttribute('aria-label', trUI('Main menu', '主菜单'));
    close();
  }
  label();
  window.addEventListener('reader-language', label);
})();
