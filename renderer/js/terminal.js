// Terminal: bir nechta terminal, kodni ishga tushirish, yetishmayotgan kutubxonani aniqlash
window.UZ = window.UZ || {};

(function () {
  const terms = []; // { id, title, xterm, fit, host, backend, mode, isRun, alive, line, started }
  let active = null;
  let seq = 0;

  function themeFromCss() {
    const cs = getComputedStyle(document.body);
    const v = (n) => cs.getPropertyValue(n).trim();
    const light = document.body.classList.contains('theme-light');
    return {
      background: v('--bg'), foreground: v('--fg'), cursor: v('--accent'), cursorAccent: v('--bg'),
      selectionBackground: light ? 'rgba(37,99,235,.25)' : 'rgba(59,130,246,.35)',
      black: light ? '#1f2438' : '#1b2033', red: light ? '#d1242f' : '#f87171', green: light ? '#1a7f37' : '#34d399',
      yellow: light ? '#9a6700' : '#fbbf24', blue: light ? '#0969da' : '#60a5fa', magenta: light ? '#8250df' : '#c678dd',
      cyan: light ? '#1b7c83' : '#22d3ee', white: light ? '#6e7781' : '#e6e8ee',
      brightBlack: light ? '#57606a' : '#5d6688', brightRed: '#fb7185', brightGreen: '#4ade80', brightYellow: '#fde047',
      brightBlue: '#93c5fd', brightMagenta: '#d8b4fe', brightCyan: '#67e8f9', brightWhite: '#ffffff',
    };
  }

  function renderList() {
    const list = UZ.$('#term-list');
    list.innerHTML = '';
    if (terms.length < 2) return;
    terms.forEach((t) => {
      const b = document.createElement('button');
      b.className = t === active ? 'active' : '';
      b.innerHTML = `${UZ.ico(t.isRun ? 'play' : 'terminal')}<span></span>`;
      b.querySelector('span').textContent = t.title;
      b.onclick = () => activate(t);
      list.appendChild(b);
    });
  }

  function activate(t) {
    active = t;
    terms.forEach((x) => x.host.classList.toggle('active', x === t));
    renderList();
    requestAnimationFrame(() => { fit(t); t.xterm.focus(); });
  }

  function fit(t) {
    if (!t || !t.host.offsetParent) return;
    try {
      t.fit.fit();
      if (t.backend && t.alive) window.api.ptyResize(t.backend, t.xterm.cols, t.xterm.rows);
    } catch {}
  }

  function makeXterm(title, isRun) {
    const s = UZ.settings || {};
    const host = document.createElement('div');
    host.className = 'term-host';
    UZ.$('#terminals').appendChild(host);
    const xterm = new window.Terminal({
      fontFamily: getComputedStyle(document.body).getPropertyValue('--font-mono'), fontSize: s.termFontSize || 13, lineHeight: 1.25,
      cursorBlink: true, cursorStyle: 'bar', allowProposedApi: true, scrollback: 10000, theme: themeFromCss(),
      macOptionIsMeta: true, rightClickSelectsWord: false,
    });
    const fitAddon = new window.FitAddon.FitAddon();
    xterm.loadAddon(fitAddon);
    xterm.open(host);
    const t = { id: ++seq, title, xterm, fit: fitAddon, host, backend: null, mode: 'pty', isRun, alive: false, line: '', outBuf: '' };
    // Nusxalash / qo'yish
    xterm.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const mod = UZ.isMac ? e.metaKey : e.ctrlKey;
      if (mod && e.shiftKey && e.code === 'KeyC') { navigator.clipboard.writeText(xterm.getSelection()); return false; }
      if (mod && e.shiftKey && e.code === 'KeyV') { navigator.clipboard.readText().then((x) => input(t, x)); return false; }
      if (!UZ.isMac && e.ctrlKey && e.code === 'KeyC' && xterm.hasSelection()) { navigator.clipboard.writeText(xterm.getSelection()); xterm.clearSelection(); return false; }
      if (!UZ.isMac && e.ctrlKey && e.code === 'KeyV') { navigator.clipboard.readText().then((x) => input(t, x)); return false; }
      if (UZ.isMac && e.metaKey && e.code === 'KeyK') { xterm.clear(); return false; }
      // Muharrir yorliqlarini o'tkazib yuboramiz
      if (mod && ['Backquote', 'KeyP', 'KeyB', 'KeyS', 'KeyO', 'KeyN', 'KeyW', 'Comma'].includes(e.code)) return false;
      if (e.code === 'F5' || (mod && e.shiftKey && ['KeyP', 'KeyF', 'KeyE', 'KeyG'].includes(e.code))) return false;
      return true;
    });
    host.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      UZ.showMenu([
        { label: UZ.t('copy'), key: 'Mod+Shift+C', disabled: !xterm.hasSelection(), run: () => navigator.clipboard.writeText(xterm.getSelection()) },
        { label: UZ.t('paste'), key: 'Mod+Shift+V', run: () => navigator.clipboard.readText().then((x) => input(t, x)) },
        '-',
        { label: UZ.t('clearTerminal'), run: () => xterm.clear() },
        { label: UZ.t('killTerminal'), run: () => kill(t) },
      ], e.clientX, e.clientY);
    });
    xterm.onData((d) => input(t, d));
    terms.push(t);
    return t;
  }

  // Foydalanuvchi kiritgan ma'lumot
  function input(t, data) {
    if (!t.alive) {
      if (!t.isRun && (data === '\r' || data === ' ')) spawn(t, null, t.cwd);
      return;
    }
    if (t.mode === 'pty') return window.api.ptyWrite(t.backend, data);
    // Oddiy (pipe) rejim: qatorni o'zimiz tahrirlaymiz
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') { window.api.ptyWrite(t.backend, t.line + '\n'); t.xterm.write('\r\n'); t.line = ''; }
      else if (ch === '\x7f' || ch === '\b') { if (t.line) { t.line = t.line.slice(0, -1); t.xterm.write('\b \b'); } }
      else if (ch === '\x03') { window.api.ptyKill(t.backend); }
      else if (ch >= ' ') { t.line += ch; t.xterm.write(ch); }
    }
  }

  async function spawn(t, cmd, cwd) {
    if (t.backend && t.alive) window.api.ptyKill(t.backend);
    const backend = 'b' + t.id + '_' + Date.now();
    t.backend = backend;
    t.cwd = cwd;
    t.line = '';
    fit(t);
    try {
      const r = await window.api.ptyCreate({ id: backend, cwd, cols: t.xterm.cols || 80, rows: t.xterm.rows || 24, cmd });
      t.mode = r.mode;
      t.xterm.options.convertEol = r.mode === 'pipe';
      t.alive = true;
      t.started = performance.now();
      if (r.mode === 'pipe' && !t.warned) { t.warned = true; t.xterm.write('\x1b[90m' + UZ.t('pipeMode') + '\x1b[0m\r\n'); }
      if (t.isRun) setRunning(true);
    } catch (e) {
      t.xterm.write('\r\n\x1b[31m' + (e.message || e) + '\x1b[0m\r\n');
    }
  }

  function setRunning(on) { document.body.classList.toggle('running', on); }

  window.api.onPtyData((backend, data) => {
    const t = terms.find((x) => x.backend === backend);
    if (!t) return;
    t.xterm.write(data);
    detectProblems(t, data);
  });
  window.api.onPtyExit((backend, code) => {
    const t = terms.find((x) => x.backend === backend);
    if (!t) return;
    t.alive = false;
    if (t.isRun) {
      const secs = ((performance.now() - t.started) / 1000).toFixed(2);
      const color = code === 0 ? '32' : '31';
      t.xterm.write(`\r\n\x1b[90m────────── \x1b[${color}m${code === 0 ? '✓' : '✗'} ${UZ.lang === 'uz' ? 'Tugadi' : 'Finished'} (${UZ.lang === 'uz' ? 'kod' : 'code'} ${code ?? '?'})\x1b[90m · ${secs}s ──────────\x1b[0m\r\n`);
      if (!terms.some((x) => x.isRun && x.alive)) setRunning(false);
    } else {
      t.xterm.write('\r\n\x1b[90m' + UZ.t('restartTerm') + ' (Enter)\x1b[0m\r\n');
    }
  });

  // Chiqishda xatolarni aniqlash (kutubxona yo'q bo'lsa taklif qilish)
  const shown = new Set();
  function detectProblems(t, data) {
    t.outBuf = (t.outBuf + data).slice(-4000);
    const clean = t.outBuf.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
    let m = clean.match(/ModuleNotFoundError: No module named '([\w.]+)'/);
    if (m) {
      const mod = m[1].split('.')[0];
      const pkg = UZ.PIP_ALIASES[mod] || mod;
      t.outBuf = '';
      if (shown.has('py:' + pkg)) return;
      shown.add('py:' + pkg);
      setTimeout(() => shown.delete('py:' + pkg), 8000);
      UZ.toast(`"${pkg}" ${UZ.t('missingModule')}`, {
        type: 'warn',
        actions: [{ label: `${UZ.t('install')}: pip install ${pkg}`, primary: true, run: () => UZ.packages.install('python', pkg) }],
      });
      return;
    }
    m = clean.match(/Cannot find (?:module|package) '((?:@[\w.-]+\/)?[\w.-]+)[^']*'/);
    if (m && !m[1].startsWith('.')) {
      const pkg = m[1];
      t.outBuf = '';
      if (shown.has('npm:' + pkg)) return;
      shown.add('npm:' + pkg);
      setTimeout(() => shown.delete('npm:' + pkg), 8000);
      UZ.toast(`"${pkg}" ${UZ.t('missingModule')}`, {
        type: 'warn',
        actions: [{ label: `${UZ.t('install')}: npm install ${pkg}`, primary: true, run: () => UZ.packages.install('node', pkg) }],
      });
    }
  }

  function kill(t = active) {
    if (!t) return;
    if (t.backend) window.api.ptyKill(t.backend);
    t.xterm.dispose();
    t.host.remove();
    terms.splice(terms.indexOf(t), 1);
    if (!terms.some((x) => x.isRun && x.alive)) setRunning(false);
    if (active === t) { active = null; if (terms.length) activate(terms[terms.length - 1]); else UZ.app.togglePanel(false); }
    renderList();
  }

  UZ.term = {
    async create(cwd) {
      UZ.app.togglePanel(true);
      UZ.app.showPanelTab('terminal');
      const t = makeXterm(UZ.app.shellName(), false);
      activate(t);
      await spawn(t, null, cwd || UZ.app.root || null);
      return t;
    },
    async ensure() {
      UZ.app.togglePanel(true);
      UZ.app.showPanelTab('terminal');
      if (active) { activate(active); return active; }
      if (terms.length) { activate(terms[terms.length - 1]); return active; }
      return this.create();
    },
    // Buyruqni alohida "Run" terminalida ishga tushirish
    async run(cmd, cwd, title) {
      UZ.app.togglePanel(true);
      UZ.app.showPanelTab('terminal');
      let t = terms.find((x) => x.isRun);
      if (!t) t = makeXterm(title, true);
      t.title = title;
      activate(t);
      if ((UZ.settings || {}).clearBeforeRun !== false) t.xterm.clear();
      t.xterm.reset();
      t.xterm.write(`\x1b[90m$ ${cmd.replace(/\r?\n/g, ' ')}\x1b[0m\r\n`);
      await spawn(t, cmd, cwd);
      return t;
    },
    // Interaktiv terminalga buyruq yozish (masalan pip install)
    async send(cmd) {
      const t = (active && !active.isRun && active.alive) ? active : (terms.find((x) => !x.isRun && x.alive) || await this.create());
      activate(t);
      window.api.ptyWrite(t.backend, cmd + (t.mode === 'pty' ? '\r' : '\n'));
      if (t.mode === 'pipe') t.xterm.write(cmd + '\r\n');
    },
    stop() {
      const t = terms.find((x) => x.isRun && x.alive);
      if (t) { window.api.ptyKill(t.backend); }
      setRunning(false);
    },
    clear() { active && active.xterm.clear(); },
    kill: () => kill(),
    fit: () => fit(active),
    hasAny: () => terms.length > 0,
    focus: () => active && active.xterm.focus(),
    applyTheme() {
      const th = themeFromCss();
      terms.forEach((t) => { t.xterm.options.theme = th; t.xterm.options.fontSize = (UZ.settings || {}).termFontSize || 13; fit(t); });
    },
  };

  new ResizeObserver(() => fit(active)).observe(UZ.$('#terminals'));
})();
