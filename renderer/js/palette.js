// Buyruqlar paneli (Ctrl+Shift+P) va tez fayl ochish (Ctrl+P)
window.UZ = window.UZ || {};

(function () {
  const box = UZ.$('#palette'), input = UZ.$('#palette-input'), list = UZ.$('#palette-list');
  let items = [], sel = 0, mode = 'files', onPick = null, fileCache = null, recentCmds = [];

  async function files() {
    if (!UZ.app.root) return [];
    if (!fileCache) fileCache = await window.api.listFiles(UZ.app.root);
    return fileCache;
  }

  async function compute() {
    const raw = input.value;
    if (onPick) {
      const q = raw.trim();
      items = onPick.items.map((it) => ({ ...it, m: UZ.fuzzy(q, it.label) })).filter((x) => x.m).sort((a, b) => (q ? b.m.score - a.m.score : 0));
      return draw();
    }
    if (raw.startsWith('>')) {
      mode = 'cmd';
      const q = raw.slice(1).trim();
      items = UZ.commands.map((c) => ({ ...c, m: UZ.fuzzy(q, c.label) })).filter((x) => x.m)
        .sort((a, b) => (q ? b.m.score - a.m.score : (recentCmds.indexOf(b.id) + 1 || -1) - (recentCmds.indexOf(a.id) + 1 || -1) || 0));
      if (!q) items.sort((a, b) => { const ia = recentCmds.indexOf(a.id), ib = recentCmds.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
    } else if (raw.startsWith(':')) {
      mode = 'line';
      const n = parseInt(raw.slice(1), 10);
      const ed = UZ.editor.instance, model = ed && ed.getModel();
      items = model ? [{ label: Number.isNaN(n) ? `${UZ.t('goToLine')} (1 - ${model.getLineCount()})` : `${UZ.t('goToLine')} ${n}`, run: () => { if (!Number.isNaN(n)) UZ.editor.reveal(Math.min(n, model.getLineCount()), 1); } }] : [];
    } else {
      mode = 'files';
      const q = raw.trim();
      const all = await files();
      const root = UZ.app.root || '';
      const openTabs = UZ.editor.tabs.filter((t) => t.path).map((t) => t.path);
      let arr;
      if (!q) {
        arr = [...new Set([...openTabs, ...all.slice(0, 50)])].map((p) => ({ path: p, m: { score: 0, idx: [] } }));
      } else {
        arr = [];
        for (const p of all) {
          const rel = p.slice(root.length + 1);
          const name = UZ.baseName(p);
          const mn = UZ.fuzzy(q, name);
          const mr = mn ? null : UZ.fuzzy(q, rel);
          if (mn) arr.push({ path: p, m: { score: mn.score + 10, idx: mn.idx }, inName: true });
          else if (mr) arr.push({ path: p, m: mr });
          if (arr.length > 3000) break;
        }
        arr.sort((a, b) => b.m.score - a.m.score);
      }
      items = arr.slice(0, 80).map((x) => {
        const rel = x.path.slice(root.length + 1);
        return { label: UZ.baseName(x.path), desc: UZ.dirName(rel) === rel ? '' : UZ.dirName(rel), icon: UZ.iconFor(UZ.baseName(x.path), false), m: x.inName || !q ? x.m : { idx: [] }, run: () => UZ.editor.open(x.path, { pin: true }) };
      });
    }
    draw();
  }

  function draw() {
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.innerHTML = '';
    if (!items.length) { list.innerHTML = `<div class="pl-empty">${UZ.t('noResults')}</div>`; return; }
    items.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'pl-item' + (i === sel ? ' sel' : '');
      d.innerHTML = `${it.icon ? `<img src="${it.icon}"/>` : ''}<span class="lbl">${it.m && it.m.idx.length ? UZ.highlight(it.label, it.m.idx) : UZ.esc(it.label)}</span>${it.desc ? `<span class="desc">${UZ.esc(it.desc)}</span>` : ''}${it.key ? `<span class="k"><kbd>${UZ.esc(UZ.keyLabel(it.key))}</kbd></span>` : ''}${it.checked ? '<span class="k">✓</span>' : ''}`;
      d.onmousedown = (e) => e.preventDefault();
      d.onclick = () => choose(i);
      d.onmousemove = () => { if (sel !== i) { sel = i; UZ.$$('.pl-item', list).forEach((x, j) => x.classList.toggle('sel', j === i)); } };
      list.appendChild(d);
    });
  }

  function choose(i) {
    const it = items[i];
    if (!it) return;
    const pick = onPick;
    close(true);
    if (pick) { pick.resolve(it); return; }
    if (mode === 'cmd' && it.id) { recentCmds = [it.id, ...recentCmds.filter((x) => x !== it.id)].slice(0, 8); }
    setTimeout(() => it.run && it.run(), 0);
  }

  function open(prefix = '', opts = {}) {
    onPick = opts.pick || null;
    input.placeholder = opts.placeholder || (prefix === '>' ? UZ.t('typeCommand') : UZ.t('typeFile'));
    input.value = prefix;
    sel = 0;
    box.classList.remove('hidden');
    input.focus();
    compute();
  }
  function close(picked) {
    if (box.classList.contains('hidden')) return;
    box.classList.add('hidden');
    if (onPick && !picked) onPick.resolve(null);
    onPick = null;
    UZ.focusEditor();
  }

  input.addEventListener('input', () => { sel = 0; compute(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); list.children[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); list.children[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  box.addEventListener('mousedown', (e) => { if (e.target === box) close(); });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 100));

  UZ.palette = {
    open, close,
    pick: (items, placeholder) => new Promise((resolve) => open('', { pick: { items, resolve }, placeholder })),
    invalidate() { fileCache = null; },
  };
})();
