// Code — asosiy ilova mantiqi
window.UZ = window.UZ || {};

(function () {
  const DEFAULTS = {
    theme: 'dark', lang: 'uz', fontSize: 14, fontFamily: '', tabSize: 4, wordWrap: false, minimap: true, autoSave: 'off',
    clearBeforeRun: true, formatOnSave: false, termFontSize: 13, ligatures: true, smoothCursor: true, bracketColors: true,
    autoClose: true, lineNumbers: true, renderWhitespace: false, sidebarWidth: 260, panelHeight: 260, panelOpen: false,
    sidebarOpen: true, zoom: 0, recent: [], session: null,
  };
  let info = {};
  let live = null; // { port, root }
  const tr = (uz, en) => (UZ.lang === 'uz' ? uz : en);

  const persist = UZ.debounce(() => window.api.setSettings(UZ.settings), 300);

  // ================== Ilova ==================
  UZ.app = {
    root: null,
    shellName: () => (info.platform === 'win32' ? 'powershell' : (info.shell || 'bash').split('/').pop()),

    async openFolder(p) {
      if (!p) p = await window.api.openFolderDialog();
      if (!p) return;
      if (UZ.editor.hasDirty()) {
        const r = await window.api.confirm({ message: UZ.t('unsaved'), detail: UZ.t('unsavedDetail'), buttons: [UZ.t('saveAll'), UZ.t('dontSave'), UZ.t('cancel')] });
        if (r === 2) return;
        if (r === 0) await UZ.editor.saveAll();
      }
      await UZ.editor.closeMany([...UZ.editor.tabs].map((t) => { t.savedVid = t.model ? t.model.getAlternativeVersionId() : 0; return t; }));
      await setRoot(p);
      UZ.editor.activate(null);
    },
    async closeFolder() {
      if (!(await UZ.editor.closeMany([...UZ.editor.tabs]))) return;
      await setRoot(null);
    },
    saveSession: UZ.debounce(() => {
      UZ.settings.session = {
        root: UZ.app.root,
        tabs: UZ.editor.tabs.filter((t) => t.path && t.type === 'text').map((t) => t.path),
        active: UZ.editor.active && UZ.editor.active.path,
        expanded: UZ.explorer.expandedList(),
      };
      persist();
    }, 400),

    updateTitle() {
      const a = UZ.editor.active;
      const parts = [a && a.title, UZ.app.root && UZ.baseName(UZ.app.root), 'Code'].filter(Boolean);
      document.title = parts.join(' — ');
      UZ.$('#cc-label').textContent = UZ.app.root ? UZ.baseName(UZ.app.root) : 'Code';
    },

    togglePanel(force) {
      const open = force !== undefined ? force : document.body.classList.contains('no-panel');
      document.body.classList.toggle('no-panel', !open);
      UZ.settings.panelOpen = open;
      persist();
      if (open) setTimeout(() => UZ.term.fit(), 30);
      if (open && force === undefined && !UZ.term.hasAny()) UZ.term.create();
      if (open && force === undefined) setTimeout(() => UZ.term.focus(), 50);
      if (!open) UZ.focusEditor();
    },
    showPanelTab(name) {
      UZ.$$('.ptab').forEach((b) => b.classList.toggle('active', b.dataset.ptab === name));
      UZ.$('#terminals').classList.toggle('active', name === 'terminal');
      UZ.$('#problems').classList.toggle('active', name === 'problems');
      UZ.$$('#term-list, #term-new, #term-clear, #term-kill').forEach((x) => (x.style.display = name === 'terminal' ? '' : 'none'));
      if (name === 'terminal') setTimeout(() => UZ.term.fit(), 10);
    },
    showView(name, toggle) {
      const btn = UZ.$(`.ab-btn[data-view="${name}"]`);
      if (toggle && btn.classList.contains('active') && !document.body.classList.contains('no-sidebar')) { toggleSidebar(false); return; }
      toggleSidebar(true);
      UZ.$$('.ab-btn[data-view]').forEach((b) => b.classList.toggle('active', b === btn));
      UZ.$$('.sb-view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
      if (name === 'git') UZ.git.refresh();
      if (name === 'packages') UZ.packages.load();
    },

    // ---------- Kodni ishga tushirish ----------
    async runFile(path) {
      let t = path ? UZ.editor.tabs.find((x) => x.path === path) : UZ.editor.active;
      if (path && !t) t = await UZ.editor.open(path, { pin: true });
      if (!t || t.type !== 'text') { UZ.toast(UZ.t('cannotRun'), { type: 'warn' }); return; }
      if (!t.path) {
        UZ.toast(UZ.t('saveFirst'), { type: 'warn' });
        if (!(await UZ.editor.saveAs(t))) return;
        t = UZ.editor.active;
      } else if (UZ.editor.isDirty(t)) {
        await UZ.editor.save(t);
      }
      const file = t.path, ext = UZ.extOf(file);
      if (UZ.WEB_EXT.has(ext)) return this.goLive(file);
      const runner = UZ.RUNNERS[ext];
      if (!runner) { UZ.toast(`${UZ.t('cannotRun')}: .${ext}`, { type: 'warn' }); return; }
      if (runner.tool) {
        const ok = await window.api.checkTool(runner.tool);
        if (!ok) {
          const tool = UZ.TOOLS[runner.tool] || { name: runner.tool };
          UZ.toast(`${tool.name} ${UZ.t('notInstalled')}`, {
            type: 'error',
            actions: [
              tool.url ? { label: UZ.t('download') + ' ' + tool.name, primary: true, run: () => window.api.openExternal(tool.url) } : null,
              { label: tr('Baribir urinib ko\'rish', 'Try anyway'), run: () => go() },
            ].filter(Boolean),
          });
          return;
        }
      }
      const go = () => {
        const dir = UZ.dirName(file);
        const name = UZ.baseName(file).replace(/\.[^.]+$/, '');
        const out = UZ.joinPath(dir, name) + (info.platform === 'win32' ? '.exe' : '');
        const steps = runner.steps.map((s) => s.replace(/\{file\}/g, file).replace(/\{name\}/g, name).replace(/\{out\}/g, out).replace(/\{python\}/g, info.python || 'python'));
        let cmd;
        if (info.platform === 'win32') {
          cmd = steps.map((s) => (s.startsWith('"') ? '& ' + s : s)).reduce((acc, s) => (acc ? `${acc}; if ($LASTEXITCODE -eq 0) { ${s} }` : s), '');
        } else cmd = steps.join(' && ');
        UZ.term.run(cmd, dir, UZ.baseName(file));
      };
      go();
    },
    stopRun() { UZ.term.stop(); },

    // ---------- Live Server ----------
    async goLive(path) {
      const t = path || (UZ.editor.active && UZ.editor.active.path);
      if (t && UZ.editor.active && UZ.editor.active.path === t && UZ.editor.isDirty(UZ.editor.active)) await UZ.editor.save();
      let root = UZ.app.root;
      if (!root || (t && !t.replace(/\\/g, '/').toLowerCase().startsWith(root.replace(/\\/g, '/').toLowerCase()))) root = t ? UZ.dirName(t) : null;
      if (!root) { UZ.toast(UZ.t('noFolder'), { type: 'warn' }); return; }
      try {
        const r = await window.api.liveStart(root);
        const isNew = !live || live.root !== root;
        live = { port: r.port, root };
        let rel = '';
        if (t && UZ.WEB_EXT.has(UZ.extOf(t))) rel = t.slice(root.length).replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');
        const url = `http://127.0.0.1:${r.port}${rel || '/'}`;
        window.api.openExternal(url);
        updateLive();
        if (isNew) UZ.toast(`${UZ.t('liveStarted')}: ${url}`, { type: 'ok' });
      } catch (e) { UZ.toast(e.message, { type: 'error' }); }
    },
    async stopLive() {
      await window.api.liveStop();
      live = null;
      updateLive();
      UZ.toast(UZ.t('liveStopped'));
    },
    async phpServe() {
      const t = UZ.editor.active;
      const root = UZ.app.root || (t && t.path && UZ.dirName(t.path));
      if (!root) return;
      if (!(await window.api.checkTool('php'))) { UZ.toast(`PHP ${UZ.t('notInstalled')}`, { type: 'error', actions: [{ label: UZ.t('download'), primary: true, run: () => window.api.openExternal(UZ.TOOLS.php.url) }] }); return; }
      await UZ.editor.saveAll();
      UZ.term.run(`php -S 127.0.0.1:8000 -t "${root}"`, root, 'PHP server');
      const rel = t && t.path ? t.path.slice(root.length).replace(/\\/g, '/') : '/';
      setTimeout(() => window.api.openExternal('http://127.0.0.1:8000' + rel), 900);
    },

    renderWelcome,
  };

  function updateLive() {
    const sb = UZ.$('#sb-live'), tb = UZ.$('#tb-live');
    sb.classList.toggle('on', !!live);
    tb.classList.toggle('active', !!live);
    sb.querySelector('span').textContent = live ? `${UZ.t('port')}: ${live.port}` : UZ.t('goLive');
    sb.title = live ? UZ.t('stopLive') : UZ.t('goLive');
    tb.title = live ? UZ.t('stopLive') : UZ.t('goLive');
  }

  async function setRoot(p) {
    UZ.app.root = p;
    UZ.palette.invalidate();
    const exp = (UZ.settings.session && UZ.settings.session.root === p && UZ.settings.session.expanded) || [];
    await UZ.explorer.setRoot(p, exp);
    window.api.watch(p, exp);
    if (p) {
      UZ.settings.recent = [p, ...UZ.settings.recent.filter((x) => x !== p)].slice(0, 10);
      UZ.lsp.stop('python');
    }
    UZ.app.updateTitle();
    UZ.git.refresh();
    UZ.app.saveSession();
    persist();
    if (UZ.editor.instance && !UZ.editor.active) renderWelcome();
  }

  function toggleSidebar(force) {
    const open = force !== undefined ? force : document.body.classList.contains('no-sidebar');
    document.body.classList.toggle('no-sidebar', !open);
    UZ.settings.sidebarOpen = open;
    if (!open) UZ.$$('.ab-btn[data-view]').forEach((b) => b.classList.remove('active'));
    else if (!UZ.$('.ab-btn[data-view].active')) UZ.$(`.ab-btn[data-view="${(UZ.$('.sb-view.active') || { id: 'view-explorer' }).id.slice(5)}"]`).classList.add('active');
    persist();
  }

  // ================== Xush kelibsiz sahifasi ==================
  function renderWelcome() {
    const el = UZ.$('#welcome');
    const recent = UZ.settings.recent.slice(0, 6);
    const k = (x) => `<kbd>${UZ.esc(UZ.keyLabel(x))}</kbd>`;
    el.innerHTML = `<div class="welcome-inner">
      <div class="welcome-hero"><img src="assets/logo.svg"/><div><h1>Code</h1><p>${UZ.t('welcomeSub')}</p></div></div>
      <div class="welcome-grid">
        <div>
          <h3>${UZ.t('start')}</h3>
          <div class="w-link" data-a="newFile">${UZ.ico('newfile')} ${UZ.t('newFile')}</div>
          <div class="w-link" data-a="openFolder">${UZ.ico('newfolder')} ${UZ.t('openFolder')}</div>
          <div class="w-link" data-a="openFile">${UZ.ico('files')} ${UZ.t('openFile')}</div>
          <div class="w-link" data-a="clone">${UZ.ico('git')} ${UZ.t('clone')}</div>
          <div class="w-keys">
            ${k('Mod+P')}<span>${UZ.t('quickOpen')}</span>
            ${k('Mod+Shift+P')}<span>${UZ.t('commandPalette')}</span>
            ${k('F5')}<span>${UZ.t('runFile')}</span>
            ${k('Alt+L')}<span>${UZ.t('goLive')}</span>
            ${k('Mod+`')}<span>${UZ.t('toggleTerminal')}</span>
            ${k('Mod+Shift+F')}<span>${UZ.t('findInFiles')}</span>
          </div>
        </div>
        <div>
          <h3>${UZ.t('recent')}</h3>
          ${recent.length ? recent.map((r, i) => `<div class="w-link" data-recent="${i}">${UZ.ico('newfolder')} <span>${UZ.esc(UZ.baseName(r))}</span><span class="p">${UZ.esc(UZ.dirName(r))}</span></div>`).join('') : `<p style="color:var(--fg-mute)">${UZ.t('noRecent')}</p>`}
          <div class="w-card">${tr(
            '<b>Maslahat:</b> Python, JavaScript, PHP, C/C++, Java, Go va boshqa tillarni <b>F5</b> bilan ishga tushiring. HTML fayllar <b>Live Server</b> orqali brauzerda ochiladi va saqlaganingizda avtomatik yangilanadi. Kutubxona yetishmasa, Code o\'zi o\'rnatishni taklif qiladi.',
            '<b>Tip:</b> Run Python, JavaScript, PHP, C/C++, Java, Go and more with <b>F5</b>. HTML files open in the browser via <b>Live Server</b> and reload automatically on save. If a package is missing, Code offers to install it.')}</div>
        </div>
      </div></div>`;
    el.querySelectorAll('[data-a]').forEach((a) => (a.onclick = () => runCmd(a.dataset.a)));
    el.querySelectorAll('[data-recent]').forEach((a) => (a.onclick = () => UZ.app.openFolder(recent[+a.dataset.recent])));
  }

  // ================== Buyruqlar ==================
  async function openFile() {
    const p = await window.api.openFileDialog();
    if (p) UZ.editor.open(p, { pin: true });
  }
  async function pickTheme() {
    const r = await UZ.palette.pick([['dark', UZ.t('dark') + ' (Code)'], ['midnight', UZ.t('midnight')], ['light', UZ.t('light')], ['hc', UZ.t('hc')]].map(([id, label]) => ({ id, label, checked: UZ.settings.theme === id })), UZ.t('theme'));
    if (r) setSetting('theme', r.id);
  }
  async function pickLanguageMode() {
    if (!UZ.editor.active || !UZ.editor.active.model) return;
    const langs = UZ.editor.monaco.languages.getLanguages().map((l) => ({ id: l.id, label: (l.aliases && l.aliases[0]) || l.id, desc: l.id }));
    const r = await UZ.palette.pick(langs.sort((a, b) => a.label.localeCompare(b.label)), UZ.t('selectLanguage'));
    if (r) UZ.editor.setLanguage(r.id);
  }
  async function pickUiLang() {
    const r = await UZ.palette.pick([{ id: 'uz', label: 'O\'zbekcha', checked: UZ.lang === 'uz' }, { id: 'en', label: 'English', checked: UZ.lang === 'en' }], UZ.t('sLang'));
    if (r) setSetting('lang', r.id);
  }
  function zoom(d) {
    UZ.settings.zoom = d === 0 ? 0 : Math.max(-3, Math.min(5, UZ.settings.zoom + d));
    window.api.setZoom(UZ.settings.zoom);
    persist();
  }

  UZ.commands = [];
  const C = (id, labelKey, key, run, extra = {}) => UZ.commands.push({ id, get label() { return extra.label ? extra.label() : UZ.t(labelKey); }, key, run, ...extra });
  C('newFile', 'newFile', 'Mod+N', () => (UZ.app.root ? UZ.explorer.newFile() : UZ.editor.newUntitled()));
  C('newUntitled', 'newFile', null, () => UZ.editor.newUntitled(), { label: () => tr('Yangi bo\'sh fayl (nomsiz)', 'New Untitled File') });
  C('newFolder', 'newFolder', null, () => UZ.explorer.newFolder());
  C('openFolder', 'openFolder', 'Mod+O', () => UZ.app.openFolder());
  C('openFile', 'openFile', 'Mod+Shift+O', openFile);
  C('save', 'save', 'Mod+S', () => UZ.editor.save());
  C('saveAs', 'saveAs', 'Mod+Shift+S', () => UZ.editor.saveAs());
  C('saveAll', 'saveAll', 'Mod+Alt+S', () => UZ.editor.saveAll());
  C('closeTab', 'closeTab', 'Mod+W', () => UZ.editor.close());
  C('closeFolder', 'closeFolder', null, () => UZ.app.closeFolder());
  C('settings', 'settings', 'Mod+,', openSettings);
  C('palette', 'commandPalette', 'Mod+Shift+P', () => UZ.palette.open('>'));
  C('quickOpen', 'quickOpen', 'Mod+P', () => UZ.palette.open(''));
  C('goToLine', 'goToLine', 'Ctrl+G', () => UZ.palette.open(':'));
  C('findInFiles', 'findInFiles', 'Mod+Shift+F', () => { const ed = UZ.editor.instance; const sel = ed && ed.getModel() && ed.getModel().getValueInRange(ed.getSelection()); UZ.search.focus(sel && !sel.includes('\n') ? sel : ''); });
  C('find', 'find', 'Mod+F', () => UZ.editor.trigger('actions.find'));
  C('replace', 'replace', 'Mod+H', () => UZ.editor.trigger('editor.action.startFindReplaceAction'));
  C('format', 'formatDoc', 'Shift+Alt+F', () => UZ.editor.trigger('editor.action.formatDocument'));
  C('comment', 'commentLine', 'Mod+/', () => UZ.editor.trigger('editor.action.commentLine'));
  C('explorer', 'explorer', 'Mod+Shift+E', () => UZ.app.showView('explorer'));
  C('search', 'search', null, () => UZ.app.showView('search'));
  C('git', 'git', 'Mod+Shift+G', () => UZ.app.showView('git'));
  C('packages', 'packages', 'Mod+Shift+X', () => UZ.app.showView('packages'));
  C('toggleSidebar', 'toggleSidebar', 'Mod+B', () => toggleSidebar());
  C('toggleTerminal', 'toggleTerminal', 'Mod+`', () => UZ.app.togglePanel());
  C('newTerminal', 'newTerminal', 'Mod+Shift+`', () => UZ.term.create());
  C('clearTerminal', 'clearTerminal', null, () => UZ.term.clear());
  C('killTerminal', 'killTerminal', null, () => UZ.term.kill());
  C('run', 'runFile', 'F5', () => UZ.app.runFile());
  C('stop', 'stopRun', 'Shift+F5', () => UZ.app.stopRun());
  C('goLive', 'goLive', 'Alt+L', () => UZ.app.goLive());
  C('stopLive', 'stopLive', null, () => UZ.app.stopLive());
  C('phpServe', 'phpServe', null, () => UZ.app.phpServe(), { label: () => tr('PHP serverni ishga tushirish (brauzerda)', 'Start PHP server (in browser)') });
  C('toggleMinimap', 'toggleMinimap', null, () => setSetting('minimap', !UZ.settings.minimap));
  C('toggleWrap', 'toggleWrap', 'Alt+Z', () => setSetting('wordWrap', !UZ.settings.wordWrap));
  C('theme', 'theme', null, pickTheme);
  C('uiLang', 'sLang', null, pickUiLang);
  C('langMode', 'selectLanguage', null, pickLanguageMode);
  C('zoomIn', 'zoomIn', 'Mod+=', () => zoom(1));
  C('zoomOut', 'zoomOut', 'Mod+-', () => zoom(-1));
  C('zoomReset', 'zoomReset', 'Mod+0', () => zoom(0));
  C('commit', 'commit', null, () => { UZ.app.showView('git'); setTimeout(() => UZ.$('#g-msg') && UZ.$('#g-msg').focus(), 100); }, { label: () => 'Git: ' + UZ.t('commit') });
  C('push', 'push', null, () => UZ.git.push(), { label: () => 'Git: ' + UZ.t('push') });
  C('pull', 'pull', null, () => UZ.git.pull(), { label: () => 'Git: ' + UZ.t('pull') });
  C('clone', 'clone', null, () => UZ.git.clone(), { label: () => 'Git: ' + UZ.t('clone') });
  C('nextTab', 'nextTab', 'Ctrl+Tab', () => cycleTab(1), { label: () => tr('Keyingi tab', 'Next Tab') });
  C('prevTab', 'prevTab', 'Ctrl+Shift+Tab', () => cycleTab(-1), { label: () => tr('Oldingi tab', 'Previous Tab') });
  C('devtools', 'devtools', 'Mod+Shift+I', () => window.api.toggleDevTools());
  C('reload', 'reload', null, () => location.reload(), { label: () => tr('Oynani qayta yuklash', 'Reload Window') });
  C('about', 'about', null, openAbout);
  C('shortcuts', 'shortcuts', null, openShortcuts);
  C('exit', 'exit', null, () => window.close());

  function runCmd(id) { const c = UZ.commands.find((x) => x.id === id); if (c) c.run(); }
  function cycleTab(d) {
    const tabs = UZ.editor.tabs;
    if (!tabs.length) return;
    const i = tabs.indexOf(UZ.editor.active);
    UZ.editor.activate(tabs[(i + d + tabs.length) % tabs.length]);
  }

  // ================== Klaviatura yorliqlari ==================
  function keyOf(e) {
    const parts = [];
    const mod = UZ.isMac ? e.metaKey : e.ctrlKey;
    if (mod) parts.push('Mod');
    if (UZ.isMac && e.ctrlKey) parts.push('Ctrl');
    if (!UZ.isMac && e.metaKey) parts.push('Meta');
    if (e.shiftKey) parts.push('Shift');
    if (e.altKey) parts.push('Alt');
    let k = e.code;
    if (k.startsWith('Key')) k = k.slice(3);
    else if (k.startsWith('Digit')) k = k.slice(5);
    else k = { Backquote: '`', Comma: ',', Equal: '=', Minus: '-', Slash: '/', NumpadAdd: '=', NumpadSubtract: '-' }[k] || k;
    parts.push(k);
    return parts.join('+');
  }
  const bindings = new Map();
  UZ.commands.forEach((c) => { if (c.key) bindings.set(c.key.replace(/^Ctrl\+/, UZ.isMac ? 'Ctrl+' : 'Mod+'), c); });
  bindings.set('F1', UZ.commands.find((c) => c.id === 'palette'));
  bindings.set(UZ.isMac ? 'Ctrl+`' : 'Mod+J', UZ.commands.find((c) => c.id === 'toggleTerminal'));
  bindings.set('Ctrl+PageDown', UZ.commands.find((c) => c.id === 'nextTab'));
  bindings.set('Ctrl+PageUp', UZ.commands.find((c) => c.id === 'prevTab'));
  const EDITOR_KEYS = new Set(['Mod+F', 'Mod+H', 'Mod+/', 'Shift+Alt+F', 'Alt+Z']); // Monaco o'zi bajaradi

  window.addEventListener('keydown', (e) => {
    if (!UZ.$('#modal').classList.contains('hidden')) return;
    const k = keyOf(e);
    const c = bindings.get(k);
    if (!c) return;
    const inEditor = document.activeElement && document.activeElement.closest && document.activeElement.closest('.monaco-editor');
    if (EDITOR_KEYS.has(k) && inEditor) return;
    if (EDITOR_KEYS.has(k) && document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    e.stopPropagation();
    UZ.closeMenu();
    c.run();
  }, true);

  UZ.focusEditor = () => { if (UZ.editor && UZ.editor.active) UZ.editor.focus(); };

  // ================== Menyu paneli ==================
  const MENUS = () => [
    ['file', [
      ['newFile'], ['newUntitled'], ['newFolder'], '-', ['openFile'], ['openFolder'],
      ...(UZ.settings.recent.length ? ['-', ...UZ.settings.recent.slice(0, 5).map((r) => ({ label: '↺ ' + UZ.baseName(r), run: () => UZ.app.openFolder(r) }))] : []),
      '-', ['save'], ['saveAs'], ['saveAll'], '-', ['settings'], ['theme'], ['uiLang'], '-', ['closeTab'], ['closeFolder'], '-', ['exit'],
    ]],
    ['edit', [
      { label: UZ.t('undo'), key: 'Mod+Z', run: () => UZ.editor.trigger('undo') }, { label: UZ.t('redo'), key: 'Mod+Y', run: () => UZ.editor.trigger('redo') }, '-',
      { label: UZ.t('cut'), key: 'Mod+X', run: () => document.execCommand('cut') }, { label: UZ.t('copy'), key: 'Mod+C', run: () => document.execCommand('copy') },
      { label: UZ.t('paste'), key: 'Mod+V', run: () => { UZ.editor.focus(); document.execCommand('paste'); } }, '-',
      ['find'], ['replace'], ['findInFiles'], '-', ['comment'], ['format'], { label: UZ.t('selectAll'), key: 'Mod+A', run: () => UZ.editor.trigger('editor.action.selectAll') },
    ]],
    ['view', [
      ['palette'], ['quickOpen'], '-', ['explorer'], ['search'], ['git'], ['packages'], '-', ['toggleSidebar'], ['toggleTerminal'],
      { label: UZ.t('problems'), run: () => { UZ.app.togglePanel(true); UZ.app.showPanelTab('problems'); } }, '-',
      { label: UZ.t('toggleMinimap'), checked: UZ.settings.minimap, run: () => setSetting('minimap', !UZ.settings.minimap) },
      { label: UZ.t('toggleWrap'), key: 'Alt+Z', checked: UZ.settings.wordWrap, run: () => setSetting('wordWrap', !UZ.settings.wordWrap) }, '-',
      ['zoomIn'], ['zoomOut'], ['zoomReset'],
    ]],
    ['runMenu', [['run'], ['stop'], '-', ['goLive'], live ? ['stopLive'] : null, ['phpServe']].filter(Boolean)],
    ['terminal', [['newTerminal'], ['toggleTerminal'], ['clearTerminal'], ['killTerminal']]],
    ['help', [
      ['palette'], ['shortcuts'], '-',
      { label: tr('Python yuklab olish', 'Download Python'), run: () => window.api.openExternal(UZ.TOOLS.python.url) },
      { label: tr('Node.js yuklab olish', 'Download Node.js'), run: () => window.api.openExternal(UZ.TOOLS.node.url) },
      { label: tr('Git yuklab olish', 'Download Git'), run: () => window.api.openExternal(UZ.TOOLS.git.url) }, '-',
      ['devtools'], ['reload'], '-', ['about'],
    ]],
  ];
  function menuItems(list) {
    return list.map((it) => {
      if (it === '-' || !it) return it;
      if (Array.isArray(it)) { const c = UZ.commands.find((x) => x.id === it[0]); return c ? { label: c.label, key: c.key, run: c.run } : null; }
      return it;
    });
  }
  let openMenuName = null;
  function buildMenubar() {
    const bar = UZ.$('#menubar');
    bar.innerHTML = '';
    MENUS().forEach(([name]) => {
      const b = document.createElement('button');
      b.textContent = UZ.t(name);
      b.dataset.menu = name;
      b.onmousedown = (e) => { e.preventDefault(); if (openMenuName === name) { UZ.closeMenu(); } else showMenuFor(name); };
      b.onmouseenter = () => { if (openMenuName && openMenuName !== name) showMenuFor(name); };
      bar.appendChild(b);
    });
  }
  function showMenuFor(name) {
    const btn = UZ.$(`#menubar button[data-menu="${name}"]`);
    const def = MENUS().find((m) => m[0] === name);
    UZ.$$('#menubar button').forEach((x) => x.classList.toggle('open', x === btn));
    const r = btn.getBoundingClientRect();
    openMenuName = name;
    UZ.showMenu(menuItems(def[1]), r.left, r.bottom + 4, { el: UZ.$('#menu-pop'), onClose: () => { openMenuName = null; UZ.$$('#menubar button').forEach((x) => x.classList.remove('open')); } });
    const st = UZ.menuState();
    if (st) st.onArrow = (d) => { const names = MENUS().map((m) => m[0]); showMenuFor(names[(names.indexOf(name) + d + names.length) % names.length]); };
  }

  // ================== Sozlamalar ==================
  function setSetting(key, value) {
    UZ.settings[key] = value;
    persist();
    applySettings();
  }
  function applySettings() {
    const s = UZ.settings;
    document.body.classList.remove('theme-dark', 'theme-midnight', 'theme-light', 'theme-hc');
    document.body.classList.add('theme-' + s.theme);
    if (UZ.lang !== s.lang) { UZ.lang = s.lang; UZ.applyI18n(); buildMenubar(); updateLive(); if (!UZ.editor.active) renderWelcome(); }
    if (UZ.editor.instance) UZ.editor.applySettings();
    UZ.term.applyTheme();
    const cs = getComputedStyle(document.body);
    window.api.setTitleBarColors({ color: cs.getPropertyValue('--bg-3').trim(), symbolColor: cs.getPropertyValue('--fg-dim').trim() });
  }

  function openSettings() {
    const s = UZ.settings;
    const sw = (k) => `<label class="switch"><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}/><span></span></label>`;
    const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${UZ.esc(l)}</option>`).join('')}</select>`;
    const num = (k, min, max) => `<input type="number" data-k="${k}" value="${s[k]}" min="${min}" max="${max}"/>`;
    UZ.openModal(`<h2>${UZ.ico('gear')} ${UZ.t('settings')}</h2>
      <div class="row"><label>${UZ.t('sTheme')}</label>${sel('theme', [['dark', UZ.t('dark') + ' (Code)'], ['midnight', UZ.t('midnight')], ['light', UZ.t('light')], ['hc', UZ.t('hc')]])}</div>
      <div class="row"><label>${UZ.t('sLang')}</label>${sel('lang', [['uz', 'O\'zbekcha'], ['en', 'English']])}</div>
      <div class="row"><label>${UZ.t('sFont')}</label>${num('fontSize', 8, 40)}</div>
      <div class="row"><label>${UZ.t('sFontFamily')}</label><input type="text" data-k="fontFamily" value="${UZ.esc(s.fontFamily)}" placeholder="JetBrains Mono, Consolas…"/></div>
      <div class="row"><label>${UZ.t('sTab')}</label>${sel('tabSize', [[2, '2'], [4, '4'], [8, '8']])}</div>
      <div class="row"><label>${UZ.t('sAutosave')}</label>${sel('autoSave', [['off', UZ.t('off')], ['afterDelay', UZ.t('afterDelay')], ['onFocusChange', UZ.t('onFocusChange')]])}</div>
      <div class="row"><label>${UZ.t('sWrap')}</label>${sw('wordWrap')}</div>
      <div class="row"><label>${UZ.t('sMinimap')}</label>${sw('minimap')}</div>
      <div class="row"><label>${UZ.t('sLigatures')}</label>${sw('ligatures')}</div>
      <div class="row"><label>${UZ.t('sBracket')}</label>${sw('bracketColors')}</div>
      <div class="row"><label>${UZ.t('sAutoClose')}</label>${sw('autoClose')}</div>
      <div class="row"><label>${UZ.t('sLineNumbers')}</label>${sw('lineNumbers')}</div>
      <div class="row"><label>${UZ.t('sRenderWs')}</label>${sw('renderWhitespace')}</div>
      <div class="row"><label>${UZ.t('sCursor')}</label>${sw('smoothCursor')}</div>
      <div class="row"><label>${UZ.t('sFormatOnSave')}</label>${sw('formatOnSave')}</div>
      <div class="row"><label>${UZ.t('sClearRun')}</label>${sw('clearBeforeRun')}</div>
      <div class="row"><label>${UZ.t('sTermFont')}</label>${num('termFontSize', 8, 32)}</div>
      <div class="actions"><button class="btn primary" id="st-close">${UZ.t('ok')}</button></div>`, (box, close) => {
      box.querySelectorAll('[data-k]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const k = inp.dataset.k;
          let v = inp.type === 'checkbox' ? inp.checked : inp.value;
          if (inp.type === 'number' || k === 'tabSize') v = Number(v);
          setSetting(k, v);
          if (k === 'lang') { close(); openSettings(); }
        });
      });
      box.querySelector('#st-close').onclick = close;
    });
  }

  function openAbout() {
    UZ.openModal(`<h2><img src="assets/logo.svg"/> Code</h2>
      <p>${tr('Versiya', 'Version')}: <b>${UZ.esc(info.version || '')}</b><br/>Electron ${UZ.esc(info.electron || '')} · Node ${UZ.esc(info.node || '')} · ${UZ.esc(info.platform || '')} ${UZ.esc(info.arch || '')}</p>
      <p>${tr('Tez, yengil va kuchli kod muharriri. Monaco Editor, xterm.js va Pyright asosida qurilgan.', 'A fast, lightweight and powerful code editor, built on Monaco Editor, xterm.js and Pyright.')}</p>
      <div class="actions"><button class="btn primary" id="ab-ok">${UZ.t('ok')}</button></div>`, (box, close) => { box.querySelector('#ab-ok').onclick = close; });
  }
  function openShortcuts() {
    const rows = UZ.commands.filter((c) => c.key).map((c) => `<span>${UZ.esc(c.label)}</span><kbd>${UZ.esc(UZ.keyLabel(c.key))}</kbd>`).join('');
    UZ.openModal(`<h2>${UZ.ico('gear')} ${UZ.t('shortcuts')}</h2><div class="keys-table">${rows}
      <span>${tr('Autocomplete', 'Trigger Suggest')}</span><kbd>Ctrl+Space</kbd><span>${tr('Ko\'p kursor', 'Add Cursor')}</span><kbd>Alt+Click</kbd>
      <span>${tr('Qatorni ko\'chirish', 'Move Line')}</span><kbd>Alt+↑/↓</kbd><span>${tr('Qatorni nusxalash', 'Copy Line')}</span><kbd>Shift+Alt+↓</kbd>
      <span>${tr('Ta\'rifga o\'tish', 'Go to Definition')}</span><kbd>F12</kbd><span>${tr('Nomini o\'zgartirish', 'Rename Symbol')}</span><kbd>F2</kbd></div>
      <div class="actions"><button class="btn primary" id="sh-ok">${UZ.t('ok')}</button></div>`, (box, close) => { box.querySelector('#sh-ok').onclick = close; });
  }

  // ================== Hodisalar ==================
  function wireUi() {
    UZ.$$('.ab-btn[data-view]').forEach((b) => (b.onclick = () => UZ.app.showView(b.dataset.view, true)));
    UZ.$('#ab-settings').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      UZ.showMenu([
        { label: UZ.t('commandPalette'), key: 'Mod+Shift+P', run: () => UZ.palette.open('>') },
        { label: UZ.t('settings'), key: 'Mod+,', run: openSettings },
        { label: UZ.t('theme'), run: pickTheme },
        { label: UZ.t('sLang'), run: pickUiLang },
        { label: UZ.t('shortcuts'), run: openShortcuts },
        '-', { label: UZ.t('about'), run: openAbout },
      ], r.right + 4, r.bottom - 200);
    };
    UZ.$$('#view-explorer [data-act], #no-folder [data-act]').forEach((b) => {
      b.onclick = () => ({ newFile: () => UZ.explorer.newFile(), newFolder: () => UZ.explorer.newFolder(), refresh: () => UZ.explorer.refreshNow(), collapse: () => UZ.explorer.collapseAll(), openFolder: () => UZ.app.openFolder() }[b.dataset.act]());
    });
    UZ.$('#command-center').onclick = () => UZ.palette.open('');
    UZ.$('#tb-run').onclick = () => UZ.app.runFile();
    UZ.$('#tab-run').onclick = () => UZ.app.runFile();
    UZ.$('#tb-stop').onclick = () => UZ.app.stopRun();
    UZ.$('#tb-live').onclick = () => (live ? UZ.app.stopLive() : UZ.app.goLive());
    UZ.$('#sb-live').onclick = () => (live ? UZ.app.stopLive() : UZ.app.goLive());
    UZ.$('#sb-lang').onclick = pickLanguageMode;
    UZ.$('#sb-indent').onclick = async () => {
      const r = await UZ.palette.pick([2, 4, 8].map((n) => ({ id: n, label: `${UZ.t('spaces')}: ${n}` })), UZ.t('sTab'));
      if (r && UZ.editor.active && UZ.editor.active.model) { UZ.editor.active.model.updateOptions({ tabSize: r.id, insertSpaces: true }); UZ.editor.instance.focus(); }
    };
    UZ.$('#sb-pos').onclick = () => UZ.palette.open(':');
    UZ.$('#sb-problems').onclick = () => { UZ.app.togglePanel(true); UZ.app.showPanelTab('problems'); };
    UZ.$('#sb-bell').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const items = UZ.notifications.slice(0, 10).map((n) => ({ label: n.message.slice(0, 80) }));
      UZ.showMenu(items.length ? items : [{ label: tr('Bildirishnomalar yo\'q', 'No notifications'), disabled: true }], r.right - 300, r.top - 40 - items.length * 28);
    };
    UZ.$$('.ptab').forEach((b) => (b.onclick = () => UZ.app.showPanelTab(b.dataset.ptab)));
    UZ.$('#term-new').onclick = () => UZ.term.create();
    UZ.$('#term-clear').onclick = () => UZ.term.clear();
    UZ.$('#term-kill').onclick = () => UZ.term.kill();
    UZ.$('#panel-close').onclick = () => UZ.app.togglePanel(false);

    UZ.makeSash(UZ.$('#sash-side'), UZ.$('#sidebar'), 'x', { min: 170, max: () => innerWidth * 0.6, onChange: (s, end) => { if (s) UZ.settings.sidebarWidth = s; if (end) persist(); } });
    UZ.makeSash(UZ.$('#sash-panel'), UZ.$('#panel'), 'y', { min: 80, max: () => innerHeight - 200, invert: true, onChange: (s, end) => { if (s) UZ.settings.panelHeight = s; UZ.term.fit(); if (end) persist(); } });

    // Fayllarni oynaga tashlash
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { dragDepth++; UZ.$('#drop-hint').classList.remove('hidden'); } });
    window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; UZ.$('#drop-hint').classList.add('hidden'); } });
    window.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', async (e) => {
      dragDepth = 0; UZ.$('#drop-hint').classList.add('hidden');
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      for (const f of e.dataTransfer.files) {
        const p = window.api.pathForFile(f);
        if (!p) continue;
        const st = await window.api.stat(p);
        if (st && st.isDir) { await UZ.app.openFolder(p); break; } else UZ.editor.open(p, { pin: true });
      }
    });

    // Fayl tizimi o'zgarishlari
    const onFs = UZ.debounce(() => { UZ.explorer.refresh(); UZ.palette.invalidate(); UZ.editor.reloadFromDisk(); }, 300);
    window.api.onFsChanged((kind) => { if (kind === 'git') UZ.git.refreshSoon(); else { onFs(); UZ.git.refreshSoon(); } });
    window.addEventListener('focus', () => { if (UZ.app.root) { UZ.git.refreshSoon(); UZ.editor.reloadFromDisk(); } });
    // Kengaytirilgan papkalarni kuzatish (Linux uchun)
    setInterval(() => { if (UZ.app.root) window.api.watch(UZ.app.root, UZ.explorer.expandedList()); }, 5000);

    window.api.onOpenPath(async (p) => {
      const st = await window.api.stat(p);
      if (!st) return;
      if (st.isDir) UZ.app.openFolder(p); else UZ.editor.open(p, { pin: true });
    });

    window.api.onBeforeClose(async () => {
      if (UZ.editor.hasDirty()) {
        const r = await window.api.confirm({ message: UZ.t('unsaved'), detail: UZ.t('unsavedDetail'), buttons: [UZ.t('saveAll'), UZ.t('dontSave'), UZ.t('cancel')] });
        if (r === 2) return;
        if (r === 0) await UZ.editor.saveAll();
      }
      UZ.settings.session = {
        root: UZ.app.root, tabs: UZ.editor.tabs.filter((t) => t.path && t.type === 'text').map((t) => t.path),
        active: UZ.editor.active && UZ.editor.active.path, expanded: UZ.explorer.expandedList(),
      };
      await window.api.setSettings(UZ.settings);
      window.api.closeConfirmed();
    });
  }

  // ================== Monaco yuklash ==================
  function loadMonaco() {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '../node_modules/monaco-editor/min/vs/loader.js';
      s.onload = () => {
        window.require.config({ paths: { vs: '../node_modules/monaco-editor/min/vs' } });
        window.require(['vs/editor/editor.main'], () => resolve(window.monaco), reject);
      };
      s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  // ================== Ishga tushirish ==================
  async function boot() {
    info = await window.api.info();
    if (info.platform === 'darwin') document.body.classList.add('mac');
    UZ.settings = { ...DEFAULTS, ...(await window.api.getSettings()) };
    UZ.lang = UZ.settings.lang;
    document.body.classList.add('theme-' + UZ.settings.theme);
    UZ.applyI18n();
    buildMenubar();
    updateLive();
    UZ.$('#sidebar').style.width = UZ.settings.sidebarWidth + 'px';
    UZ.$('#panel').style.height = UZ.settings.panelHeight + 'px';
    document.body.classList.toggle('no-panel', !UZ.settings.panelOpen);
    if (!UZ.settings.sidebarOpen) toggleSidebar(false);
    if (UZ.settings.zoom) window.api.setZoom(UZ.settings.zoom);
    try { UZ.icons = await window.api.iconTheme(); } catch {}
    wireUi();
    applySettings();

    const monaco = await loadMonaco();
    try { await document.fonts.ready; } catch {}
    UZ.editor.init(monaco);
    monaco.editor.remeasureFonts();

    // Oldingi sessiyani tiklash
    const sess = UZ.settings.session;
    const startPath = info.openPath;
    if (startPath) {
      const st = await window.api.stat(startPath);
      if (st && st.isDir) await setRoot(startPath);
      else if (st) { UZ.editor.open(startPath, { pin: true }); }
    } else if (sess && sess.root && (await window.api.stat(sess.root))) {
      await setRoot(sess.root);
      for (const p of sess.tabs || []) if (await window.api.stat(p)) await UZ.editor.open(p, { pin: true });
      if (sess.active) { const t = UZ.editor.tabs.find((x) => x.path === sess.active); if (t) UZ.editor.activate(t); }
    }
    if (UZ.settings.panelOpen) UZ.term.create();
    UZ.app.updateTitle();
    document.body.classList.add('ready');
  }

  boot().catch((e) => {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:auto 20px 40px;color:#f87171;background:#000;padding:12px;z-index:9999;white-space:pre-wrap">${UZ.esc(e.stack || e)}</pre>`);
  });
})();
