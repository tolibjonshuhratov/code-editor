// Fayllar daraxti (Explorer)
window.UZ = window.UZ || {};

(function () {
  const treeEl = () => UZ.$('#tree');
  let root = null;
  const expanded = new Set();
  const cache = new Map(); // dir -> entries
  let selected = null;
  let rows = []; // { path, isDir, depth, name }
  let editing = null; // { parent, type: 'file'|'folder'|'rename', target }
  let gitStatus = new Map(); // path(lower) -> status letter

  const norm = (p) => p.replace(/\\/g, '/').toLowerCase();

  async function load(dir) {
    try { cache.set(dir, await window.api.readDir(dir)); } catch { cache.set(dir, []); }
    return cache.get(dir);
  }

  async function render() {
    const el = treeEl();
    UZ.$('#no-folder').classList.toggle('hidden', !!root);
    UZ.$('#root-name').textContent = root ? UZ.baseName(root) : '';
    if (!root) { el.innerHTML = ''; rows = []; return; }
    if (!cache.has(root)) await load(root);
    rows = [];
    const walk = async (dir, depth) => {
      if (editing && editing.parent === dir && editing.type !== 'rename') rows.push({ input: true, depth, isDir: editing.type === 'folder' });
      let items = cache.get(dir);
      if (!items) items = await load(dir);
      for (const it of items) {
        if (editing && editing.type === 'rename' && editing.target === it.path) { rows.push({ input: true, depth, isDir: it.isDir, rename: it }); }
        else rows.push({ ...it, depth });
        if (it.isDir && expanded.has(it.path)) await walk(it.path, depth + 1);
      }
    };
    await walk(root, 0);

    const frag = document.createDocumentFragment();
    const dirty = new Set(UZ.editor ? UZ.editor.dirtyPaths().map(norm) : []);
    const dirtyDirs = new Map(); // papkalar uchun git holati
    for (const [p, st] of gitStatus) {
      let d = p;
      while ((d = d.slice(0, d.lastIndexOf('/'))) && d.length >= norm(root).length) if (!dirtyDirs.has(d)) dirtyDirs.set(d, st === 'D' ? 'M' : st);
    }
    for (const r of rows) {
      const row = document.createElement('div');
      row.className = 'tree-row';
      row.style.paddingLeft = 8 + r.depth * 14 + 'px';
      for (let i = 0; i < r.depth; i++) {
        const g = document.createElement('span'); g.className = 'indent-guide'; g.style.left = 16 + i * 14 + 'px'; row.appendChild(g);
      }
      if (r.input) {
        const isOpen = false;
        row.insertAdjacentHTML('beforeend', `<svg class="tw ${r.isDir ? '' : 'leaf'}"><use href="#i-chev"/></svg><img src="${UZ.iconFor(r.rename ? r.rename.name : (r.isDir ? 'folder' : 'file'), r.isDir, isOpen)}"/>`);
        const inp = document.createElement('input');
        inp.className = 'tree-input';
        inp.spellcheck = false;
        inp.value = r.rename ? r.rename.name : '';
        row.appendChild(inp);
        frag.appendChild(row);
        setTimeout(() => {
          inp.focus();
          if (r.rename) { const dot = r.rename.isDir ? -1 : r.rename.name.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : r.rename.name.length); }
        }, 0);
        let finished = false;
        const done = async (ok) => {
          if (finished) return; finished = true;
          const val = inp.value.trim();
          const e = editing; editing = null;
          if (ok && val) await commitEdit(e, val); else render();
        };
        inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); };
        inp.onblur = () => done(true);
        inp.oninput = () => { const img = row.querySelector('img'); if (!r.isDir) img.src = UZ.iconFor(inp.value || 'file', false); };
        continue;
      }
      const open = r.isDir && expanded.has(r.path);
      const st = gitStatus.get(norm(r.path)) || (r.isDir ? dirtyDirs.get(norm(r.path)) : null);
      if (st) row.classList.add('git-' + st);
      if (dirty.has(norm(r.path))) row.classList.add('dirty');
      if (selected === r.path) row.classList.add('selected');
      row.insertAdjacentHTML('beforeend', `<svg class="tw ${r.isDir ? (open ? 'open' : '') : 'leaf'}"><use href="#i-chev"/></svg><img src="${UZ.iconFor(r.name, r.isDir, open)}" draggable="false"/><span class="nm"></span>${st && !r.isDir ? `<span class="gs">${st}</span>` : st ? '<span class="gs">•</span>' : ''}`);
      row.querySelector('.nm').textContent = r.name;
      row.title = r.path;
      row.dataset.path = r.path;
      row.draggable = true;
      row.onclick = (e) => onClick(r, e);
      row.ondblclick = () => { if (!r.isDir) UZ.editor.open(r.path, { pin: true }); };
      row.oncontextmenu = (e) => { e.preventDefault(); select(r.path); contextMenu(r, e.clientX, e.clientY); };
      row.ondragstart = (e) => { e.dataTransfer.setData('text/uzcode-path', r.path); e.dataTransfer.effectAllowed = 'move'; };
      row.ondragover = (e) => { if (e.dataTransfer.types.includes('text/uzcode-path')) { e.preventDefault(); row.classList.add('drop-target'); } };
      row.ondragleave = () => row.classList.remove('drop-target');
      row.ondrop = async (e) => {
        row.classList.remove('drop-target');
        const src = e.dataTransfer.getData('text/uzcode-path');
        if (!src) return;
        e.preventDefault(); e.stopPropagation();
        const dir = r.isDir ? r.path : UZ.dirName(r.path);
        await move(src, dir);
      };
      frag.appendChild(row);
    }
    el.innerHTML = '';
    el.appendChild(frag);
  }

  async function move(src, dir) {
    if (UZ.dirName(src) === dir || norm(dir).startsWith(norm(src) + '/') || norm(dir) === norm(src)) return;
    const dst = UZ.joinPath(dir, UZ.baseName(src));
    try {
      await window.api.rename(src, dst);
      UZ.editor.onRenamed(src, dst);
      await refresh();
    } catch (err) { UZ.toast(err.message, { type: 'error' }); }
  }

  async function commitEdit(e, name) {
    if (/[\\/:*?"<>|]/.test(name.replace(/\//g, '')) && !name.includes('/')) { UZ.toast('Noto\'g\'ri nom', { type: 'error' }); return render(); }
    try {
      if (e.type === 'rename') {
        const dst = UZ.joinPath(UZ.dirName(e.target), name);
        if (dst !== e.target) { await window.api.rename(e.target, dst); UZ.editor.onRenamed(e.target, dst); selected = dst; }
      } else {
        const p = UZ.joinPath(e.parent, name);
        if (e.type === 'folder') { await window.api.createFolder(p); expanded.add(p); }
        else { await window.api.createFile(p); }
        selected = p;
        await refresh();
        if (e.type === 'file') UZ.editor.open(p, { pin: true });
        return;
      }
    } catch (err) { UZ.toast(err.message, { type: 'error' }); }
    await refresh();
  }

  function onClick(r, e) {
    select(r.path);
    if (r.isDir) {
      if (expanded.has(r.path)) expanded.delete(r.path); else expanded.add(r.path);
      render();
      UZ.app.saveSession();
    } else {
      UZ.editor.open(r.path, { preview: !e.detail || e.detail < 2 });
    }
  }

  function select(p) {
    selected = p;
    UZ.$$('.tree-row', treeEl()).forEach((x) => x.classList.toggle('selected', x.dataset.path === p));
  }

  function targetDir() {
    if (!root) return null;
    const r = rows.find((x) => x.path === selected);
    if (!r) return root;
    return r.isDir ? r.path : UZ.dirName(r.path);
  }

  async function startCreate(type, dir) {
    if (!root) {
      if (type === 'file') return UZ.editor.newUntitled();
      return UZ.app.openFolder();
    }
    const parent = dir || targetDir();
    if (parent !== root) expanded.add(parent);
    if (!cache.has(parent)) await load(parent);
    editing = { parent, type };
    UZ.app.showView('explorer');
    render();
  }

  function contextMenu(r, x, y) {
    const dir = r.isDir ? r.path : UZ.dirName(r.path);
    const ext = UZ.extOf(r.path);
    UZ.showMenu([
      { label: UZ.t('newFile'), run: () => startCreate('file', dir) },
      { label: UZ.t('newFolder'), run: () => startCreate('folder', dir) },
      '-',
      !r.isDir && (UZ.RUNNERS[ext] || UZ.WEB_EXT.has(ext)) ? { label: UZ.t('runFile'), key: 'F5', run: () => UZ.app.runFile(r.path) } : null,
      !r.isDir && UZ.WEB_EXT.has(ext) ? { label: UZ.t('openInBrowser'), run: () => UZ.app.goLive(r.path) } : null,
      { label: UZ.t('openTerminalHere'), run: () => UZ.term.create(dir) },
      { label: UZ.t('reveal'), run: () => window.api.reveal(r.path) },
      '-',
      { label: UZ.t('copyPath'), run: () => navigator.clipboard.writeText(r.path) },
      { label: UZ.t('rename'), key: 'F2', run: () => rename(r.path) },
      { label: UZ.t('delete'), key: 'Delete', run: () => remove(r.path) },
    ], x, y);
  }

  function rename(p) {
    editing = { type: 'rename', target: p, parent: UZ.dirName(p) };
    render();
  }

  async function remove(p) {
    const res = await window.api.confirm({ message: `${UZ.t('confirmDelete')}\n"${UZ.baseName(p)}"`, detail: UZ.t('deleteDetail'), buttons: [UZ.t('delete'), UZ.t('cancel')] });
    if (res !== 0) return;
    try {
      await window.api.remove(p);
      UZ.editor.onDeleted(p);
      await refresh();
    } catch (err) { UZ.toast(err.message, { type: 'error' }); }
  }

  async function refresh() {
    if (!root) return render();
    const dirs = [root, ...expanded];
    cache.clear();
    await Promise.all(dirs.map(async (d) => { try { await load(d); } catch { expanded.delete(d); } }));
    await render();
  }

  // Klaviatura
  treeEl().addEventListener('keydown', (e) => {
    if (editing) return;
    const i = rows.findIndex((r) => r.path === selected);
    const r = rows[i];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n && n.path) { select(n.path); UZ.$(`.tree-row.selected`, treeEl())?.scrollIntoView({ block: 'nearest' }); }
    } else if (e.key === 'ArrowRight' && r && r.isDir && !expanded.has(r.path)) { expanded.add(r.path); render(); }
    else if (e.key === 'ArrowLeft' && r) {
      if (r.isDir && expanded.has(r.path)) { expanded.delete(r.path); render(); }
      else { const parent = UZ.dirName(r.path); if (parent !== root && parent.length >= root.length) select(parent); }
    } else if (e.key === 'Enter' && r) { if (r.isDir) onClick(r, {}); else UZ.editor.open(r.path, { pin: true }); }
    else if (e.key === 'F2' && r) rename(r.path);
    else if ((e.key === 'Delete' || (UZ.isMac && e.key === 'Backspace' && e.metaKey)) && r) remove(r.path);
  });
  treeEl().addEventListener('contextmenu', (e) => {
    if (e.target !== treeEl() || !root) return;
    e.preventDefault();
    UZ.showMenu([
      { label: UZ.t('newFile'), run: () => startCreate('file', root) },
      { label: UZ.t('newFolder'), run: () => startCreate('folder', root) },
      '-',
      { label: UZ.t('openTerminalHere'), run: () => UZ.term.create(root) },
      { label: UZ.t('reveal'), run: () => window.api.reveal(root) },
      { label: UZ.t('refresh'), run: refresh },
    ], e.clientX, e.clientY);
  });
  treeEl().addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/uzcode-path')) e.preventDefault(); });
  treeEl().addEventListener('drop', (e) => {
    const src = e.dataTransfer.getData('text/uzcode-path');
    if (src && root) { e.preventDefault(); move(src, root); }
  });

  UZ.explorer = {
    async setRoot(p, exp = []) {
      root = p; selected = null; editing = null; cache.clear(); expanded.clear(); gitStatus = new Map();
      exp.forEach((d) => expanded.add(d));
      await refresh();
    },
    refresh: UZ.debounce(refresh, 150),
    refreshNow: refresh,
    render,
    newFile: (dir) => startCreate('file', dir),
    newFolder: (dir) => startCreate('folder', dir),
    collapseAll() { expanded.clear(); render(); UZ.app.saveSession(); },
    expandedList: () => [...expanded],
    async reveal(p) {
      if (!root || !norm(p).startsWith(norm(root))) return;
      let d = UZ.dirName(p);
      const toOpen = [];
      while (d.length > root.length && norm(d) !== norm(root)) { toOpen.push(d); d = UZ.dirName(d); }
      let changed = false;
      toOpen.forEach((x) => { if (!expanded.has(x)) { expanded.add(x); changed = true; } });
      selected = p;
      if (changed) await render(); else select(p);
      UZ.$('.tree-row.selected', treeEl())?.scrollIntoView({ block: 'nearest' });
    },
    setGitStatus(map) { gitStatus = map; render(); },
    selectedDir: targetDir,
  };
})();
