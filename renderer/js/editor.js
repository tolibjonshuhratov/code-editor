// Muharrir: Monaco, tablar, saqlash, xatolar paneli
window.UZ = window.UZ || {};

(function () {
  let monaco, editor, diffEditor;
  const tabs = []; // { key, path, title, model, view, preview, type, savedVid, lang }
  let active = null;
  let untitledSeq = 0;
  const MEDIA = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'mp4', 'webm', 'mov', 'mp3', 'wav', 'ogg', 'pdf', 'ttf', 'woff', 'woff2', 'otf', 'zip', 'exe', 'dll', 'so', 'dylib', 'class', 'jar', 'pyc']);
  const IMAGES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);
  const VIDEO = new Set(['mp4', 'webm', 'mov']);
  const AUDIO = new Set(['mp3', 'wav', 'ogg']);
  const FORMATTABLE = new Set(['javascript', 'typescript', 'json', 'html', 'css', 'scss', 'less']);
  const norm = (p) => (p || '').replace(/\\/g, '/').toLowerCase();

  function defineThemes() {
    const rules = (c) => [
      { token: 'comment', foreground: c.comment, fontStyle: 'italic' },
      { token: 'keyword', foreground: c.keyword }, { token: 'keyword.flow', foreground: c.keyword },
      { token: 'string', foreground: c.string }, { token: 'string.escape', foreground: c.op },
      { token: 'number', foreground: c.number }, { token: 'regexp', foreground: c.number },
      { token: 'type', foreground: c.type }, { token: 'type.identifier', foreground: c.type },
      { token: 'identifier', foreground: c.fg }, { token: 'variable', foreground: c.fg }, { token: 'variable.predefined', foreground: c.fn },
      { token: 'predefined', foreground: c.fn }, { token: 'constant', foreground: c.number },
      { token: 'delimiter', foreground: c.op }, { token: 'operator', foreground: c.op }, { token: 'delimiter.bracket', foreground: c.fg },
      { token: 'tag', foreground: c.tag }, { token: 'metatag', foreground: c.tag }, { token: 'attribute.name', foreground: c.type },
      { token: 'attribute.value', foreground: c.string }, { token: 'attribute.value.number', foreground: c.number },
      { token: 'attribute.value.unit', foreground: c.number }, { token: 'attribute.value.hex', foreground: c.number },
      { token: 'keyword.json', foreground: c.keyword }, { token: 'string.key.json', foreground: c.fn }, { token: 'string.value.json', foreground: c.string },
      { token: 'decorator', foreground: c.fn }, { token: 'annotation', foreground: c.fn },
    ];
    const darkC = { fg: 'D7DCEF', comment: '5D6A8F', keyword: '5EA6FF', string: 'C3E88D', number: 'F78C6C', type: 'FFCB6B', fn: '7DCFFF', op: '89DDFF', tag: 'F07178' };
    monaco.editor.defineTheme('uz-dark', {
      base: 'vs-dark', inherit: true, rules: rules(darkC),
      colors: {
        'editor.background': '#0c0d10', 'editor.foreground': '#e6e8ee', 'editorLineNumber.foreground': '#3a3f4b', 'editorLineNumber.activeForeground': '#a8aebb',
        'editor.lineHighlightBackground': '#14161b', 'editor.lineHighlightBorder': '#00000000', 'editorCursor.foreground': '#60a5fa',
        'editor.selectionBackground': '#3b82f644', 'editor.inactiveSelectionBackground': '#3b82f622', 'editorIndentGuide.background1': '#1c1f26',
        'editorIndentGuide.activeBackground1': '#3a3f4b', 'editorWidget.background': '#14161b', 'editorWidget.border': '#2a2e38',
        'editorSuggestWidget.background': '#14161b', 'editorSuggestWidget.border': '#2a2e38', 'editorSuggestWidget.selectedBackground': '#3b82f633',
        'editorHoverWidget.background': '#14161b', 'editorHoverWidget.border': '#2a2e38', 'editorGutter.background': '#0c0d10',
        'minimap.background': '#0c0d10', 'scrollbarSlider.background': '#ffffff14', 'scrollbarSlider.hoverBackground': '#ffffff22',
        'editorBracketMatch.background': '#3b82f633', 'editorBracketMatch.border': '#3b82f6', 'focusBorder': '#3b82f6',
        'input.background': '#08090b', 'input.border': '#2a2e38', 'list.hoverBackground': '#ffffff0d', 'list.activeSelectionBackground': '#3b82f633',
        'editorStickyScroll.background': '#0c0d10', 'diffEditor.insertedTextBackground': '#34d39922', 'diffEditor.removedTextBackground': '#f8717122',
      },
    });
    monaco.editor.defineTheme('uz-midnight', {
      base: 'vs-dark', inherit: true, rules: rules({ ...darkC, comment: '6A6A6A' }),
      colors: { 'editor.background': '#111111', 'editor.lineHighlightBackground': '#1a1a1a', 'editorGutter.background': '#111111', 'minimap.background': '#111111', 'editorLineNumber.foreground': '#444444', 'editorWidget.background': '#1a1a1a', 'editorSuggestWidget.background': '#1a1a1a', 'editorStickyScroll.background': '#111111', 'focusBorder': '#3b82f6' },
    });
    const lightC = { fg: '1F2438', comment: '8B93AD', keyword: '1D4ED8', string: '15803D', number: 'C2410C', type: 'B45309', fn: '2563EB', op: '0E7490', tag: 'DC2626' };
    monaco.editor.defineTheme('uz-light', {
      base: 'vs', inherit: true, rules: rules(lightC),
      colors: { 'editor.background': '#ffffff', 'editor.lineHighlightBackground': '#f4f5fb', 'editor.lineHighlightBorder': '#00000000', 'editorLineNumber.foreground': '#b5bbd0', 'editorCursor.foreground': '#2563eb', 'editor.selectionBackground': '#2563eb33', 'focusBorder': '#2563eb' },
    });
  }
  const themeName = (t) => ({ dark: 'uz-dark', midnight: 'uz-midnight', light: 'uz-light', hc: 'hc-black' }[t] || 'uz-dark');

  function editorOptions() {
    const s = UZ.settings;
    return {
      fontSize: s.fontSize, fontFamily: s.fontFamily || getComputedStyle(document.body).getPropertyValue('--font-mono'), fontLigatures: !!s.ligatures,
      tabSize: s.tabSize, insertSpaces: true, wordWrap: s.wordWrap ? 'on' : 'off', minimap: { enabled: !!s.minimap, renderCharacters: false, scale: 1 },
      lineNumbers: s.lineNumbers === false ? 'off' : 'on', renderWhitespace: s.renderWhitespace ? 'all' : 'selection',
      cursorSmoothCaretAnimation: s.smoothCursor ? 'on' : 'off', cursorBlinking: 'smooth', smoothScrolling: true,
      bracketPairColorization: { enabled: s.bracketColors !== false }, guides: { bracketPairs: 'active', indentation: true },
      autoClosingBrackets: s.autoClose === false ? 'never' : 'languageDefined', autoClosingQuotes: s.autoClose === false ? 'never' : 'languageDefined',
      autoClosingTags: true, linkedEditing: true, formatOnPaste: false, stickyScroll: { enabled: true },
      quickSuggestions: { other: true, comments: false, strings: true }, suggestOnTriggerCharacters: true, acceptSuggestionOnEnter: 'on',
      tabCompletion: 'on', snippetSuggestions: 'inline', wordBasedSuggestions: 'currentDocument', parameterHints: { enabled: true },
      suggest: { preview: true, showStatusBar: true, insertMode: 'replace', showIcons: true }, inlineSuggest: { enabled: true },
      padding: { top: 8 }, scrollBeyondLastLine: true, mouseWheelZoom: true, automaticLayout: true, fixedOverflowWidgets: true,
      'semanticHighlighting.enabled': true, colorDecorators: true, folding: true, showFoldingControls: 'mouseover', dragAndDrop: true,
      renderLineHighlight: 'all', scrollbar: { verticalScrollbarSize: 12, horizontalScrollbarSize: 12, useShadows: false },
    };
  }

  // ---------- Tablar ----------
  function renderTabs() {
    const el = UZ.$('#tabs');
    el.innerHTML = '';
    tabs.forEach((t) => {
      const d = document.createElement('div');
      d.className = 'tab' + (t === active ? ' active' : '') + (isDirty(t) ? ' dirty' : '') + (t.preview ? ' preview' : '');
      d.innerHTML = `<img src="${t.type === 'diff' ? UZ.iconFor('x.diff', false) : UZ.iconFor(t.title, false)}"/><span class="nm"></span><span class="x">${UZ.ico('close')}</span>`;
      d.querySelector('.nm').textContent = t.title + (t.type === 'diff' ? ' (diff)' : '');
      d.title = t.path || t.title;
      d.draggable = true;
      d.onmousedown = (e) => { if (e.button === 1) { e.preventDefault(); close(t); } };
      d.onclick = (e) => { if (!e.target.closest('.x')) activate(t); };
      d.ondblclick = () => { t.preview = false; renderTabs(); };
      d.querySelector('.x').onclick = (e) => { e.stopPropagation(); close(t); };
      d.oncontextmenu = (e) => {
        e.preventDefault();
        UZ.showMenu([
          { label: UZ.t('closeTab'), key: 'Mod+W', run: () => close(t) },
          { label: UZ.lang === 'uz' ? 'Boshqalarini yopish' : 'Close Others', run: () => closeMany(tabs.filter((x) => x !== t)) },
          { label: UZ.lang === 'uz' ? 'O\'ngdagilarni yopish' : 'Close to the Right', run: () => closeMany(tabs.slice(tabs.indexOf(t) + 1)) },
          { label: UZ.lang === 'uz' ? 'Hammasini yopish' : 'Close All', run: () => closeMany([...tabs]) },
          '-',
          t.path ? { label: UZ.t('copyPath'), run: () => navigator.clipboard.writeText(t.path) } : null,
          t.path ? { label: UZ.t('reveal'), run: () => window.api.reveal(t.path) } : null,
        ], e.clientX, e.clientY);
      };
      d.ondragstart = (e) => { e.dataTransfer.setData('text/uzcode-tab', String(tabs.indexOf(t))); d.classList.add('dragging'); };
      d.ondragend = () => d.classList.remove('dragging');
      d.ondragover = (e) => { if (e.dataTransfer.types.includes('text/uzcode-tab')) e.preventDefault(); };
      d.ondrop = (e) => {
        const from = Number(e.dataTransfer.getData('text/uzcode-tab'));
        if (Number.isNaN(from)) return;
        e.preventDefault();
        const [m] = tabs.splice(from, 1);
        tabs.splice(tabs.indexOf(t) + (from <= tabs.indexOf(t) ? 1 : 0), 0, m);
        renderTabs();
      };
      el.appendChild(d);
      if (t === active) requestAnimationFrame(() => d.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    });
    updateRunButton();
    UZ.explorer && UZ.explorer.render();
  }

  function isDirty(t) { return t.type === 'text' && t.model && t.model.getAlternativeVersionId() !== t.savedVid; }

  function updateRunButton() {
    const b = UZ.$('#tab-run');
    const ext = active && active.path ? UZ.extOf(active.path) : (active && active.lang === 'python' ? 'py' : '');
    const web = UZ.WEB_EXT.has(ext);
    const can = active && active.type === 'text' && (UZ.RUNNERS[ext] || web);
    b.classList.toggle('hidden', !can);
    b.classList.toggle('web', web);
    b.innerHTML = web ? `${UZ.ico('globe')}<span>${UZ.t('openInBrowser')}</span>` : `${UZ.ico('play')}<span>${UZ.t('run')}</span>`;
  }

  function showSurface(type) {
    UZ.$('#editor').classList.toggle('hidden', type !== 'text');
    UZ.$('#diff-editor').classList.toggle('hidden', type !== 'diff');
    UZ.$('#media-view').classList.toggle('hidden', type !== 'media');
    UZ.$('#welcome').classList.toggle('hidden', type !== 'welcome');
  }

  function activate(t) {
    if (active && active.type === 'text' && active.model && editor.getModel() === active.model) active.view = editor.saveViewState();
    active = t;
    if (!t) {
      showSurface('welcome');
      UZ.app.renderWelcome();
      editor.setModel(null);
      renderTabs(); updateStatus(); renderBreadcrumbs(); UZ.app.updateTitle();
      return;
    }
    showSurface(t.type);
    if (t.type === 'text') {
      editor.setModel(t.model);
      if (t.view) editor.restoreViewState(t.view);
      setTimeout(() => editor.focus(), 0);
    } else if (t.type === 'diff') {
      if (!diffEditor) diffEditor = monaco.editor.createDiffEditor(UZ.$('#diff-editor'), { ...editorOptions(), readOnly: false, renderSideBySide: true, originalEditable: false, automaticLayout: true });
      diffEditor.setModel({ original: t.original, modified: t.model });
    } else if (t.type === 'media') {
      renderMedia(t);
    }
    renderTabs(); updateStatus(); renderBreadcrumbs(); UZ.app.updateTitle();
    if (t.path) UZ.explorer.reveal(t.path);
    UZ.app.saveSession();
  }

  function renderMedia(t) {
    const ext = UZ.extOf(t.path);
    const url = 'file://' + (t.path.startsWith('/') ? '' : '/') + t.path.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^\/([a-zA-Z])%3A/, '/$1:');
    const v = UZ.$('#media-view');
    if (IMAGES.has(ext) || ext === 'svg') v.innerHTML = `<img src="${url}"/>`;
    else if (VIDEO.has(ext)) v.innerHTML = `<video src="${url}" controls></video>`;
    else if (AUDIO.has(ext)) v.innerHTML = `<audio src="${url}" controls></audio>`;
    else v.innerHTML = `<div class="msg">${UZ.esc(UZ.t('binaryFile'))}</div>`;
  }

  function renderBreadcrumbs() {
    const el = UZ.$('#breadcrumbs');
    if (!active || !active.path) { el.innerHTML = ''; return; }
    let rel = active.path;
    const root = UZ.app.root;
    if (root && norm(rel).startsWith(norm(root))) rel = UZ.baseName(root) + rel.slice(root.length);
    const parts = rel.split(/[\\/]/).filter(Boolean);
    el.innerHTML = parts.map((p, i) => (i === parts.length - 1 ? `<img src="${UZ.iconFor(p, false)}"/><span class="last">${UZ.esc(p)}</span>` : `<span>${UZ.esc(p)}</span>${UZ.ico('chev')}`)).join('');
  }

  async function open(path, opts = {}) {
    let t = tabs.find((x) => norm(x.path) === norm(path) && x.type !== 'diff');
    if (t) {
      if (opts.pin) t.preview = false;
      activate(t);
      if (opts.line) reveal(opts.line, opts.col || 1, opts.endLine, opts.endCol);
      return t;
    }
    const ext = UZ.extOf(path);
    const isMedia = MEDIA.has(ext) || ext === 'svg' && opts.media;
    let type = isMedia ? 'media' : 'text';
    let model = null;
    if (!isMedia) {
      try {
        const r = await window.api.readFile(path);
        if (r.binary) type = 'media';
        else {
          const uri = monaco.Uri.file(path);
          model = monaco.editor.getModel(uri);
          if (model) { if (model.getValue() !== r.content) model.setValue(r.content); }
          else model = monaco.editor.createModel(r.content, UZ.langOf(path), uri);
          model.updateOptions({ tabSize: UZ.settings.tabSize, insertSpaces: !/^\t/m.test(r.content) || / {2,}\S/m.test(r.content) });
        }
      } catch (e) { UZ.toast(e.message, { type: 'error' }); return null; }
    }
    // Oldingi preview tabni almashtiramiz
    const prev = opts.preview ? tabs.find((x) => x.preview && !isDirty(x)) : null;
    t = { key: path, path, title: UZ.baseName(path), model, view: null, preview: !!opts.preview && !opts.pin, type, savedVid: model ? model.getAlternativeVersionId() : 0, lang: model ? model.getLanguageId() : null };
    if (prev) { const i = tabs.indexOf(prev); tabs.splice(i, 1, t); disposeTab(prev); }
    else { const i = active ? tabs.indexOf(active) + 1 : tabs.length; tabs.splice(i, 0, t); }
    if (model) hookModel(t);
    activate(t);
    if (opts.line) reveal(opts.line, opts.col || 1, opts.endLine, opts.endCol);
    return t;
  }

  function hookModel(t) {
    const m = t.model;
    if (m.getLanguageId() === 'python') { UZ.lsp.start('python', UZ.app.root).then(() => UZ.lsp.didOpen(m)); }
    UZ.lsp.didOpen(m);
    t.sub = m.onDidChangeContent(() => {
      if (t.preview) { t.preview = false; }
      UZ.lsp.didChange(m);
      scheduleRender();
      if (UZ.settings.autoSave === 'afterDelay' && t.path) { clearTimeout(t.asTimer); t.asTimer = setTimeout(() => isDirty(t) && save(t, { silent: true }), 1000); }
    });
  }
  const scheduleRender = UZ.debounce(() => renderTabs(), 60);

  function reveal(line, col, endLine, endCol) {
    const r = { startLineNumber: line, startColumn: col, endLineNumber: endLine || line, endColumn: endCol || col };
    editor.setSelection(r);
    editor.revealRangeInCenterIfOutsideViewport(r, 0);
    editor.focus();
  }

  function newUntitled(lang = 'plaintext', content = '') {
    const n = ++untitledSeq;
    const uri = monaco.Uri.parse('untitled:Untitled-' + n);
    const model = monaco.editor.createModel(content, lang, uri);
    const t = { key: uri.toString(), path: null, title: (UZ.lang === 'uz' ? 'Yangi-' : 'Untitled-') + n, model, view: null, type: 'text', savedVid: model.getAlternativeVersionId(), lang };
    tabs.splice(active ? tabs.indexOf(active) + 1 : tabs.length, 0, t);
    hookModel(t);
    activate(t);
    return t;
  }

  async function save(t = active, opts = {}) {
    if (!t || t.type !== 'text' && t.type !== 'diff') return false;
    if (!t.path) return saveAs(t);
    try {
      if (UZ.settings.formatOnSave && FORMATTABLE.has(t.model.getLanguageId()) && editor.getModel() === t.model) {
        try { await editor.getAction('editor.action.formatDocument').run(); } catch {}
      }
      await window.api.writeFile(t.path, t.model.getValue());
      t.savedVid = t.model.getAlternativeVersionId();
      t.preview = false;
      UZ.lsp.didSave(t.model);
      renderTabs();
      UZ.git && UZ.git.refreshSoon();
      return true;
    } catch (e) {
      if (!opts.silent) UZ.toast(e.message, { type: 'error' });
      return false;
    }
  }

  async function saveAs(t = active) {
    if (!t || !t.model) return false;
    const def = t.path || UZ.joinPath(UZ.app.root || (await window.api.info()).home, t.title + (t.lang && t.lang !== 'plaintext' ? '' : '.txt'));
    const p = await window.api.saveAsDialog(def);
    if (!p) return false;
    await window.api.writeFile(p, t.model.getValue());
    const content = t.model.getValue();
    const idx = tabs.indexOf(t);
    tabs.splice(idx, 1);
    disposeTab(t);
    if (active === t) active = null;
    const nt = await open(p, { pin: true });
    if (nt && nt.model.getValue() !== content) nt.model.setValue(content);
    UZ.explorer.refresh();
    return true;
  }

  async function saveAll() { for (const t of tabs) if (isDirty(t)) await save(t, { silent: true }); }

  function disposeTab(t) {
    if (t.sub) t.sub.dispose();
    if (t.model) {
      UZ.lsp.didClose(t.model);
      const usedElsewhere = tabs.some((x) => x !== t && x.model === t.model);
      if (!usedElsewhere) t.model.dispose();
    }
    if (t.original) t.original.dispose();
  }

  async function close(t = active, force = false) {
    if (!t) return true;
    if (!force && isDirty(t) && t.type === 'text') {
      const r = await window.api.confirm({ message: `${UZ.t('unsavedDetail')}\n"${t.title}"`, detail: '', buttons: [UZ.t('save'), UZ.t('dontSave'), UZ.t('cancel')] });
      if (r === 2) return false;
      if (r === 0 && !(await save(t))) return false;
    }
    const i = tabs.indexOf(t);
    if (i < 0) return true;
    tabs.splice(i, 1);
    if (active === t) { active = null; activate(tabs[Math.min(i, tabs.length - 1)] || null); }
    disposeTab(t);
    renderTabs();
    UZ.app.saveSession();
    return true;
  }
  async function closeMany(list) { for (const t of list) if (!(await close(t))) return false; return true; }

  // ---------- Holat paneli ----------
  function updateStatus() {
    const pos = UZ.$('#sb-pos'), ind = UZ.$('#sb-indent'), lang = UZ.$('#sb-lang');
    if (!active || active.type !== 'text') { pos.textContent = ''; ind.textContent = ''; lang.textContent = ''; return; }
    const p = editor.getPosition();
    const sel = editor.getSelection();
    const selLen = sel && !sel.isEmpty() ? active.model.getValueInRange(sel).length : 0;
    pos.textContent = p ? `${UZ.t('ln')} ${p.lineNumber}, ${UZ.t('col')} ${p.column}${selLen ? ` (${selLen})` : ''}` : '';
    const o = active.model.getOptions();
    ind.textContent = o.insertSpaces ? `${UZ.t('spaces')}: ${o.tabSize}` : `Tab: ${o.tabSize}`;
    const id = active.model.getLanguageId();
    const info = monaco.languages.getLanguages().find((l) => l.id === id);
    lang.textContent = (info && info.aliases && info.aliases[0]) || id;
  }

  // ---------- Muammolar paneli ----------
  const renderProblems = UZ.debounce(() => {
    const markers = monaco.editor.getModelMarkers({}).filter((m) => m.severity >= monaco.MarkerSeverity.Info || m.severity === monaco.MarkerSeverity.Info);
    const S = monaco.MarkerSeverity;
    let err = 0, warn = 0;
    const groups = new Map();
    for (const m of markers) {
      if (m.severity === S.Hint) continue;
      if (m.severity === S.Error) err++; else if (m.severity === S.Warning) warn++;
      const k = m.resource.toString();
      if (!groups.has(k)) groups.set(k, { resource: m.resource, list: [] });
      groups.get(k).list.push(m);
    }
    UZ.$('#sb-err').textContent = err;
    UZ.$('#sb-warn').textContent = warn;
    UZ.$('#problems-count').textContent = err + warn;
    const el = UZ.$('#problems');
    el.innerHTML = '';
    if (!groups.size) { el.innerHTML = `<div class="pl-empty">${UZ.lang === 'uz' ? 'Hech qanday muammo topilmadi ✓' : 'No problems detected ✓'}</div>`; return; }
    for (const { resource, list } of groups.values()) {
      const name = resource.scheme === 'file' ? UZ.baseName(resource.fsPath) : resource.path;
      const h = document.createElement('div');
      h.className = 'prob-file';
      h.innerHTML = `<img src="${UZ.iconFor(name, false)}"/><span></span><span class="count" style="margin-left:6px;color:var(--fg-mute)">${list.length}</span>`;
      h.querySelector('span').textContent = name;
      el.appendChild(h);
      list.sort((a, b) => a.startLineNumber - b.startLineNumber).forEach((m) => {
        const r = document.createElement('div');
        const cls = m.severity === S.Error ? 'e' : m.severity === S.Warning ? 'w' : 'i';
        r.className = 'prob ' + cls;
        r.innerHTML = `${UZ.ico(cls === 'e' ? 'error' : cls === 'w' ? 'warn' : 'bell')}<span class="m"></span><span class="src">${UZ.esc((m.source || '') + (m.code ? `(${typeof m.code === 'object' ? m.code.value : m.code})` : ''))} [${m.startLineNumber}, ${m.startColumn}]</span>`;
        r.querySelector('.m').textContent = m.message;
        r.onclick = () => {
          const t = tabs.find((x) => x.model && x.model.uri.toString() === resource.toString());
          if (t) { activate(t); reveal(m.startLineNumber, m.startColumn, m.endLineNumber, m.endColumn); }
          else if (resource.scheme === 'file') open(resource.fsPath, { line: m.startLineNumber, col: m.startColumn });
        };
        el.appendChild(r);
      });
    }
  }, 200);

  UZ.editor = {
    init(m) {
      monaco = m;
      defineThemes();
      monaco.editor.setTheme(themeName(UZ.settings.theme));
      // JS/TS sozlamalari
      const ts = monaco.languages.typescript;
      if (ts) {
        const co = { target: ts.ScriptTarget.ESNext, allowNonTsExtensions: true, allowJs: true, checkJs: false, moduleResolution: ts.ModuleResolutionKind.NodeJs, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React, esModuleInterop: true, lib: ['esnext', 'dom'] };
        ts.javascriptDefaults.setCompilerOptions(co);
        ts.typescriptDefaults.setCompilerOptions({ ...co, strict: false });
        ts.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
        ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false, diagnosticCodesToIgnore: [2307, 2792, 7016] });
        ts.javascriptDefaults.setEagerModelSync(true);
        ts.typescriptDefaults.setEagerModelSync(true);
        ts.javascriptDefaults.addExtraLib('declare var require: (id: string) => any; declare var module: any; declare var exports: any; declare var process: any; declare var __dirname: string; declare var __filename: string; declare var Buffer: any;', 'file:///node-globals.d.ts');
      }
      try {
        if (window.emmetMonaco) { window.emmetMonaco.emmetHTML(monaco, ['html', 'php', 'handlebars', 'twig']); window.emmetMonaco.emmetCSS(monaco, ['css', 'scss', 'less']); window.emmetMonaco.emmetJSX && window.emmetMonaco.emmetJSX(monaco, ['javascript', 'typescript']); }
      } catch (e) { console.warn('emmet', e); }
      UZ.registerCompletions(monaco);
      UZ.lsp.init(monaco);

      editor = monaco.editor.create(UZ.$('#editor'), { ...editorOptions(), model: null, theme: themeName(UZ.settings.theme) });
      editor.onDidChangeCursorPosition(updateStatus);
      editor.onDidChangeCursorSelection(updateStatus);
      monaco.editor.onDidChangeMarkers(renderProblems);
      editor.onDidChangeModelLanguage(() => { updateStatus(); updateRunButton(); });
      // Boshqa faylga o'tish (go to definition)
      monaco.editor.registerEditorOpener({
        openCodeEditor(_src, resource, sel) {
          if (resource.scheme !== 'file') return false;
          const line = sel ? (sel.startLineNumber || sel.lineNumber) : undefined;
          const col = sel ? (sel.startColumn || sel.column) : undefined;
          open(resource.fsPath, { pin: true, line, col });
          return true;
        },
      });
      // Ctrl+Enter/Mouse bilan run
      editor.addAction({ id: 'uz.run', label: UZ.t('runFile'), keybindings: [monaco.KeyCode.F5], contextMenuGroupId: 'navigation', contextMenuOrder: 0, run: () => UZ.app.runFile() });
      editor.addAction({ id: 'uz.live', label: UZ.t('openInBrowser'), contextMenuGroupId: 'navigation', contextMenuOrder: 0.1, precondition: undefined, run: () => UZ.app.goLive() });
      window.addEventListener('blur', () => { if (UZ.settings.autoSave === 'onFocusChange') saveAll(); });
      renderProblems();
      activate(null);
    },
    open, save, saveAs, saveAll, close, closeMany, newUntitled, activate,
    get active() { return active; },
    get tabs() { return tabs; },
    get monaco() { return monaco; },
    get instance() { return editor; },
    isDirty,
    dirtyPaths: () => tabs.filter((t) => isDirty(t) && t.path).map((t) => t.path),
    hasDirty: () => tabs.some(isDirty),
    focus: () => editor && active && active.type === 'text' && editor.focus(),
    reveal,
    applySettings() {
      monaco.editor.setTheme(themeName(UZ.settings.theme));
      editor.updateOptions(editorOptions());
      if (diffEditor) diffEditor.updateOptions(editorOptions());
      tabs.forEach((t) => t.model && t.model.updateOptions({ tabSize: UZ.settings.tabSize }));
      updateStatus(); updateRunButton();
    },
    setLanguage(id) { if (active && active.model) { monaco.editor.setModelLanguage(active.model, id); active.lang = id; if (id === 'python') { UZ.lsp.start('python', UZ.app.root); } updateStatus(); updateRunButton(); } },
    async openDiff(path, originalText, title) {
      const existing = tabs.find((x) => x.type === 'diff' && norm(x.path) === norm(path));
      if (existing) close(existing, true);
      let content = '';
      try { content = (await window.api.readFile(path)).content; } catch {}
      const original = monaco.editor.createModel(originalText, UZ.langOf(path));
      const model = monaco.editor.createModel(content, UZ.langOf(path));
      const t = { key: 'diff:' + path, path, title: title || UZ.baseName(path), model, original, type: 'diff', savedVid: model.getAlternativeVersionId() };
      tabs.push(t);
      activate(t);
    },
    async ensureModel(path) {
      const uri = monaco.Uri.file(path);
      if (monaco.editor.getModel(uri)) return;
      try { const r = await window.api.readFile(path); if (!r.binary) monaco.editor.createModel(r.content, UZ.langOf(path), uri); } catch {}
    },
    onRenamed(from, to) {
      const nf = norm(from);
      tabs.filter((t) => t.path && (norm(t.path) === nf || norm(t.path).startsWith(nf + '/'))).forEach(async (t) => {
        const np = to + t.path.slice(from.length);
        const content = t.model ? t.model.getValue() : null;
        const dirty = isDirty(t);
        const idx = tabs.indexOf(t);
        const wasActive = active === t;
        tabs.splice(idx, 1);
        disposeTab(t);
        if (wasActive) active = null;
        const nt = await open(np, { pin: true });
        if (nt && dirty && content !== null) nt.model.setValue(content);
      });
    },
    onDeleted(p) {
      const np = norm(p);
      tabs.filter((t) => t.path && (norm(t.path) === np || norm(t.path).startsWith(np + '/'))).forEach((t) => close(t, true));
    },
    // Fayl tashqaridan o'zgarganda (masalan git pull) qayta yuklash
    async reloadFromDisk() {
      for (const t of tabs) {
        if (t.type !== 'text' || !t.path || isDirty(t)) continue;
        try {
          const r = await window.api.readFile(t.path);
          if (!r.binary && r.content !== t.model.getValue()) {
            const view = editor.getModel() === t.model ? editor.saveViewState() : null;
            t.model.pushEditOperations([], [{ range: t.model.getFullModelRange(), text: r.content }], () => null);
            t.savedVid = t.model.getAlternativeVersionId();
            if (view) editor.restoreViewState(view);
          }
        } catch { /* fayl o'chirilgan bo'lishi mumkin */ }
      }
      renderTabs();
    },
    layout() { editor && editor.layout(); diffEditor && diffEditor.layout(); },
    trigger(id) {
      if (!editor || !active) return;
      editor.focus();
      const a = editor.getAction(id);
      if (a) a.run(); else editor.trigger('menu', id, null);
    },
    themeName,
  };
})();
