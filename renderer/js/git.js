// Git: holat, commit, push/pull, diff, branchlar
window.UZ = window.UZ || {};

(function () {
  let top = null; // repozitoriy ildizi
  let state = { branch: '', ahead: 0, behind: 0, upstream: '', staged: [], changes: [] };
  let gitMissing = false;
  const body = () => UZ.$('#git-body');
  const git = (args, cwd) => window.api.git(cwd || top || UZ.app.root, args);
  const tr = (uz, en) => (UZ.lang === 'uz' ? uz : en);

  async function refresh() {
    const root = UZ.app.root;
    if (!root) { top = null; render(); setBranch(''); UZ.explorer.setGitStatus(new Map()); return; }
    const r = await window.api.git(root, ['rev-parse', '--show-toplevel']);
    if (r.code === -2) { gitMissing = true; top = null; render(); return; }
    gitMissing = false;
    if (r.code !== 0) { top = null; state = { branch: '', staged: [], changes: [] }; render(); setBranch(''); UZ.explorer.setGitStatus(new Map()); return; }
    top = r.stdout.trim();
    const s = await git(['status', '--porcelain=v1', '-b', '-uall', '-z']);
    parse(s.stdout || '');
    render();
  }

  function parse(out) {
    const parts = out.split('\0');
    const staged = [], changes = [];
    const map = new Map();
    let branch = '', ahead = 0, behind = 0, upstream = '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      if (p.startsWith('## ')) {
        const h = p.slice(3);
        const m = h.match(/^(?:No commits yet on |Initial commit on )?([^.\s]+(?:\.[^.\s]+)*?)(?:\.\.\.(\S+))?(?: \[(.*)\])?$/);
        branch = m ? m[1] : h; upstream = m && m[2] ? m[2] : '';
        if (m && m[3]) { const a = m[3].match(/ahead (\d+)/), b = m[3].match(/behind (\d+)/); ahead = a ? +a[1] : 0; behind = b ? +b[1] : 0; }
        continue;
      }
      const X = p[0], Y = p[1];
      let file = p.slice(3);
      if (X === 'R' || X === 'C') i++; // eski nom keyingi qismda
      const abs = (top + '/' + file).replace(/\\/g, '/');
      if (X === '?' && Y === '?') { changes.push({ file, abs, st: 'U' }); map.set(abs.toLowerCase(), 'U'); continue; }
      if (X !== ' ') staged.push({ file, abs, st: X === 'M' ? 'M' : X === 'A' ? 'A' : X === 'D' ? 'D' : X === 'R' ? 'R' : X });
      if (Y !== ' ') changes.push({ file, abs, st: Y === 'M' ? 'M' : Y === 'D' ? 'D' : Y });
      map.set(abs.toLowerCase(), X === 'A' ? 'A' : (Y === 'D' || X === 'D') ? 'D' : 'M');
    }
    state = { branch, ahead, behind, upstream, staged, changes };
    setBranch(branch);
    const badge = UZ.$('#git-badge');
    const n = staged.length + changes.length;
    badge.textContent = n > 99 ? '99+' : n;
    badge.classList.toggle('hidden', !n);
    // Explorer uchun (Windows yo'llarini ham moslashtiramiz)
    const exMap = new Map();
    for (const [k, v] of map) exMap.set(k, v);
    UZ.explorer.setGitStatus(exMap);
  }

  function setBranch(b) {
    const el = UZ.$('#sb-branch span');
    el.textContent = b ? b + (state.ahead ? ` ↑${state.ahead}` : '') + (state.behind ? ` ↓${state.behind}` : '') : '';
  }

  function fileRow(f, isStaged) {
    const d = document.createElement('div');
    d.className = 'git-file';
    const name = UZ.baseName(f.file), dir = f.file.includes('/') ? f.file.slice(0, f.file.lastIndexOf('/')) : '';
    d.innerHTML = `<img src="${UZ.iconFor(name, false)}"/><span class="nm"></span><span class="dir"></span><span class="acts"></span><span class="st ${f.st}">${f.st}</span>`;
    d.querySelector('.nm').textContent = name;
    d.querySelector('.dir').textContent = dir;
    d.title = f.file;
    const acts = d.querySelector('.acts');
    const btn = (icon, title, fn) => { const b = document.createElement('button'); b.innerHTML = UZ.ico(icon); b.title = title; b.onclick = (e) => { e.stopPropagation(); fn(); }; acts.appendChild(b); };
    if (isStaged) btn('down', tr('Olib tashlash', 'Unstage'), async () => { const r = await git(['restore', '--staged', '--', f.file]); if (r.code) await git(['reset', '-q', 'HEAD', '--', f.file]); refresh(); });
    else {
      btn('refresh', tr('O\'zgarishni bekor qilish', 'Discard Changes'), async () => {
        const c = await window.api.confirm({ message: tr(`"${name}" dagi o'zgarishlar bekor qilinsinmi?`, `Discard changes in "${name}"?`), detail: tr('Bu amalni qaytarib bo\'lmaydi.', 'This cannot be undone.'), buttons: [tr('Bekor qilish', 'Discard'), UZ.t('cancel')] });
        if (c !== 0) return;
        if (f.st === 'U') await window.api.remove(f.abs); else await git(['checkout', '--', f.file]);
        await UZ.editor.reloadFromDisk(); UZ.explorer.refresh(); refresh();
      });
      btn('plus', tr('Qo\'shish (stage)', 'Stage'), async () => { await git(['add', '--', f.file]); refresh(); });
    }
    d.onclick = async () => {
      if (f.st === 'D') return;
      if (f.st === 'U' || f.st === 'A') return UZ.editor.open(f.abs, { pin: true });
      const r = await git(['show', 'HEAD:' + f.file]);
      UZ.editor.openDiff(f.abs, r.code === 0 ? r.stdout : '', name);
    };
    return d;
  }

  function render() {
    const el = body();
    el.innerHTML = '';
    if (!UZ.app.root) { el.innerHTML = `<div class="empty-state"><p>${UZ.t('noFolder')}</p><button class="btn primary" id="g-open">${UZ.t('openFolder')}</button><button class="btn" id="g-clone">${UZ.t('clone')}</button></div>`; el.querySelector('#g-open').onclick = () => UZ.app.openFolder(); el.querySelector('#g-clone').onclick = clone; return; }
    if (gitMissing) { el.innerHTML = `<div class="empty-state"><p>${UZ.t('gitNoGit')}</p><button class="btn primary" id="g-dl">${UZ.t('download')} Git</button></div>`; el.querySelector('#g-dl').onclick = () => window.api.openExternal('https://git-scm.com/downloads'); return; }
    if (!top) {
      el.innerHTML = `<div class="empty-state"><p>${UZ.t('gitNotRepo')}</p><button class="btn primary" id="g-init">${UZ.t('gitInit')}</button><button class="btn" id="g-clone">${UZ.t('clone')}</button></div>`;
      el.querySelector('#g-init').onclick = async () => { await window.api.git(UZ.app.root, ['init', '-b', 'main']).then((r) => r.code ? window.api.git(UZ.app.root, ['init']) : r); refresh(); };
      el.querySelector('#g-clone').onclick = clone;
      return;
    }
    const c = document.createElement('div');
    c.className = 'git-commit';
    c.innerHTML = `<textarea id="g-msg" spellcheck="false" placeholder="${UZ.esc(UZ.t('commitMsg'))}"></textarea><button class="btn primary" id="g-commit">${UZ.ico('check')} ${UZ.t('commit')}</button>`;
    el.appendChild(c);
    const msg = c.querySelector('#g-msg');
    msg.value = render.draft || '';
    msg.oninput = () => { render.draft = msg.value; };
    msg.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') commit(); };
    c.querySelector('#g-commit').onclick = commit;
    c.querySelector('#g-commit').style.display = 'flex';
    c.querySelector('#g-commit').style.alignItems = 'center';
    c.querySelector('#g-commit').style.justifyContent = 'center';
    c.querySelector('#g-commit').style.gap = '6px';

    if (state.staged.length) {
      const h = document.createElement('div'); h.className = 'section-label'; h.innerHTML = `<span>${UZ.t('staged')} (${state.staged.length})</span>`; el.appendChild(h);
      state.staged.forEach((f) => el.appendChild(fileRow(f, true)));
    }
    const h2 = document.createElement('div'); h2.className = 'section-label';
    h2.innerHTML = `<span>${UZ.t('changes')} (${state.changes.length})</span>${state.changes.length ? `<button class="btn sm" id="g-stageall">${UZ.t('stageAll')}</button>` : ''}`;
    el.appendChild(h2);
    if (state.changes.length) h2.querySelector('#g-stageall').onclick = async () => { await git(['add', '-A']); refresh(); };
    if (!state.changes.length && !state.staged.length) { const p = document.createElement('div'); p.className = 'hint'; p.style.padding = '4px 14px'; p.textContent = UZ.t('noChanges'); el.appendChild(p); }
    state.changes.forEach((f) => el.appendChild(fileRow(f, false)));
  }

  async function ensureIdentity() {
    const n = await git(['config', 'user.name']);
    const e = await git(['config', 'user.email']);
    if (n.stdout.trim() && e.stdout.trim()) return true;
    const name = await UZ.prompt({ title: tr('Git uchun ismingiz', 'Your name for Git'), placeholder: 'Ali Valiyev' });
    if (!name) return false;
    const email = await UZ.prompt({ title: tr('GitHub email manzilingiz', 'Your GitHub email'), placeholder: 'ali@example.com' });
    if (!email) return false;
    await git(['config', '--global', 'user.name', name]);
    await git(['config', '--global', 'user.email', email]);
    return true;
  }

  async function commit() {
    const msgEl = UZ.$('#g-msg');
    const msg = msgEl ? msgEl.value.trim() : '';
    if (!msg) { msgEl && msgEl.focus(); UZ.toast(tr('Commit xabarini yozing', 'Enter a commit message'), { type: 'warn' }); return; }
    await UZ.editor.saveAll();
    if (!(await ensureIdentity())) return;
    if (!state.staged.length) await git(['add', '-A']);
    const r = await git(['commit', '-m', msg]);
    if (r.code !== 0) { UZ.toast((r.stderr || r.stdout).trim().slice(0, 400), { type: 'error' }); return; }
    render.draft = '';
    UZ.toast(tr('Commit qilindi ✓', 'Committed ✓'), { type: 'ok', actions: [{ label: UZ.t('push'), primary: true, run: push }] });
    refresh();
  }

  async function push() {
    if (!top) return;
    const remotes = (await git(['remote'])).stdout.trim();
    if (!remotes) {
      const url = await UZ.prompt({ title: UZ.t('publishHint'), placeholder: UZ.t('remoteUrl') });
      if (!url) return;
      await git(['remote', 'add', 'origin', url]);
    }
    await UZ.term.send(state.upstream ? 'git push' : 'git push -u origin HEAD');
    setTimeout(refresh, 4000);
  }

  async function pull() { if (!top) return; await UZ.term.send('git pull'); setTimeout(async () => { await UZ.editor.reloadFromDisk(); UZ.explorer.refresh(); refresh(); }, 4000); }

  async function clone() {
    const url = await UZ.prompt({ title: UZ.t('clone'), placeholder: 'https://github.com/user/repo.git' });
    if (!url) return;
    const parent = await window.api.openFolderDialog();
    if (!parent) return;
    const name = url.replace(/\/+$/, '').split('/').pop().replace(/\.git$/, '');
    const close = UZ.toast(tr('Klonlanmoqda…', 'Cloning…'), { timeout: 0 });
    const r = await window.api.git(parent, ['clone', url]);
    close();
    if (r.code !== 0) { UZ.toast((r.stderr || '').trim().slice(0, 400), { type: 'error' }); return; }
    UZ.app.openFolder(UZ.joinPath(parent, name));
  }

  async function branchMenu(x, y) {
    if (!top) return;
    const r = await git(['branch', '--format=%(refname:short)']);
    const list = r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
    UZ.showMenu([
      { label: tr('+ Yangi branch yaratish…', '+ Create new branch…'), run: async () => {
        const n = await UZ.prompt({ title: tr('Branch nomi', 'Branch name'), placeholder: 'feature/yangi' });
        if (!n) return;
        const c = await git(['checkout', '-b', n]);
        if (c.code) UZ.toast(c.stderr.trim(), { type: 'error' });
        refresh();
      } },
      '-',
      ...list.map((b) => ({ label: b, checked: b === state.branch, run: async () => {
        const c = await git(['checkout', b]);
        if (c.code) UZ.toast(c.stderr.trim(), { type: 'error' });
        await UZ.editor.reloadFromDisk(); UZ.explorer.refresh(); refresh();
      } })),
    ], x, y);
  }

  UZ.$('#git-refresh').onclick = refresh;
  UZ.$('#git-push').onclick = push;
  UZ.$('#git-pull').onclick = pull;
  UZ.$('#sb-branch').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); branchMenu(r.left, r.top - 8 - Math.min(300, 30 * 6)); };

  UZ.git = { refresh, refreshSoon: UZ.debounce(refresh, 500), push, pull, clone, commit };
})();
