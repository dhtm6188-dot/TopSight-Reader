(function () {
  try {
    var t = localStorage.getItem('theme');
    document.documentElement.setAttribute(
      'data-theme',
      t === 'dark' || t === 'light'
        ? t
        : window.matchMedia && matchMedia('(prefers-color-scheme:dark)').matches
          ? 'dark'
          : 'light',
    );
  } catch (e) {}
})();
window.MathJax = {
  loader: {
    load: [
      '[tex]/ams',
      '[tex]/boldsymbol',
      '[tex]/braket',
      '[tex]/cancel',
      '[tex]/color',
      '[tex]/configmacros',
      '[tex]/mathtools',
      '[tex]/physics',
    ],
  },
  tex: {
    inlineMath: [
      ['\\(', '\\)'],
      ['$', '$'],
    ],
    displayMath: [
      ['\\[', '\\]'],
      ['$$', '$$'],
    ],
    packages: {
      '[-]': ['require', 'autoload', 'html'],
      '[+]': ['ams', 'boldsymbol', 'braket', 'cancel', 'color', 'configmacros', 'mathtools', 'physics'],
    },
    macros: {
      Perp: '\\perp\\!\\!\\!\\perp',
      Varangle: '\\angle',
      varangle: '\\sphericalangle',
      AA: '\\mathring{\\mathrm{A}}',
    },
  },
  svg: { fontCache: 'local' },
  startup: { typeset: false },
};
