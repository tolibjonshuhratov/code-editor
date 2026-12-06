// Kutubxonalar menejeri (pip va npm)
window.UZ = window.UZ || {};

(function () {
  let mgr = 'python';
  let installed = [];
  const tr = (uz, en) => (UZ.lang === 'uz' ? uz : en);
  const input = UZ.$('#pkg-input');

  UZ.$$('#pkg-seg button').forEach((b) => {
    b.onclick = () => {
      mgr = b.dataset.mgr;
      UZ.$$('#pkg-seg button').forEach((x) => x.classList.toggle('active', x === b));
      load();
    };
  });

  function item(name, desc, ver, isInstalled) {
    const d = document.createElement('div');
    d.className = 'pkg-item';
    d.innerHTML = `<img src="${UZ.iconFor(mgr === 'python' ? 'x.py' : 'package.json', false)}" style="width:20px;height:20px"/><div class="meta"><div class="nm"></div><div class="ds"></div></div><span class="ver"></span>`;
    d.querySelector('.nm').textContent = name;
    d.querySelector('.ds').textContent = desc || '';
    d.querySelector('.ver').textContent = ver || '';
    const b = document.createElement('button');
    b.className = 'btn sm' + (isInstalled ? ' danger' : ' primary');
    b.textContent = isInstalled ? UZ.t('uninstall') : UZ.t('install');
    b.onclick = () => (isInstalled ? uninstall(mgr, name) : install(mgr, name));
    d.appendChild(b);
    return d;
  }

  async function load() {
    UZ.$('#pkg-hint').textContent = mgr === 'python' ? UZ.t('pkgHint') : UZ.t('npmHint');
    const el = UZ.$('#pkg-body');
    el.innerHTML = `<div class="hint" style="padding:8px 12px">${UZ.t('loading')}</div>`;
    try { installed = await window.api.pkgList(mgr, UZ.app.root); } catch { installed = []; }
    render();
  }

  function render(searchResults) {
    const el = UZ.$('#pkg-body');
    el.innerHTML = '';
    const names = new Set(installed.map((p) => p.name.toLowerCase()));
    if (searchResults) {
      const h = document.createElement('div'); h.className = 'section-label'; h.textContent = tr('Qidiruv natijalari', 'Search results'); el.appendChild(h);
      if (!searchResults.length) { const p = document.createElement('div'); p.className = 'hint'; p.style.padding = '4px 12px'; p.textContent = UZ.t('noResults'); el.appendChild(p); }
      searchResults.forEach((r) => el.appendChild(item(r.name, r.desc, r.version, names.has(r.name.toLowerCase()))));
    }
    const h1 = document.createElement('div'); h1.className = 'section-label'; h1.innerHTML = `<span>${UZ.t('popular')}</span>`; el.appendChild(h1);
    UZ.POPULAR[mgr].forEach(([n, d]) => el.appendChild(item(n, d, '', names.has(n.toLowerCase()))));
    const h2 = document.createElement('div'); h2.className = 'section-label'; h2.innerHTML = `<span>${UZ.t('installed')} (${installed.length})</span>`; el.appendChild(h2);
    if (installed === null || (!installed.length && mgr === 'node' && !UZ.app.root)) {
      const p = document.createElement('div'); p.className = 'hint'; p.style.padding = '4px 12px'; p.textContent = UZ.t('noFolder'); el.appendChild(p);
    }
    installed.forEach((p) => el.appendChild(item(p.name, '', p.version, true)));
  }

  async function search() {
    const q = input.value.trim();
    if (!q) return render();
    const el = UZ.$('#pkg-body');
    el.innerHTML = `<div class="hint" style="padding:8px 12px">${UZ.t('loading')}</div>`;
    let results = [];
    try {
      if (mgr === 'node') {
        const r = await fetch(`https://registry.npmjs.org/-/v1/search?size=20&text=${encodeURIComponent(q)}`);
        const j = await r.json();
        results = j.objects.map((o) => ({ name: o.package.name, desc: o.package.description, version: o.package.version }));
      } else {
        const r = await fetch(`https://pypi.org/pypi/${encodeURIComponent(q)}/json`);
        if (r.ok) { const j = await r.json(); results = [{ name: j.info.name, desc: j.info.summary, version: j.info.version }]; }
        const pop = UZ.POPULAR.python.filter(([n, d]) => n.toLowerCase().includes(q.toLowerCase()) || d.toLowerCase().includes(q.toLowerCase()))
          .filter(([n]) => !results.some((x) => x.name.toLowerCase() === n.toLowerCase())).map(([n, d]) => ({ name: n, desc: d }));
        results.push(...pop);
      }
    } catch {
      UZ.toast(tr('Internetga ulanib bo\'lmadi', 'Could not connect to the internet'), { type: 'error' });
    }
    render(results);
  }

  async function install(m, name) {
    if (m === 'node' && !UZ.app.root) { UZ.toast(tr('npm kutubxonasini o\'rnatish uchun avval papka oching', 'Open a folder first to install npm packages'), { type: 'warn', actions: [{ label: UZ.t('openFolder'), primary: true, run: () => UZ.app.openFolder() }] }); return; }
    const info = await window.api.info();
    const cmd = m === 'python' ? `${info.python || 'python'} -m pip install ${name}` : `npm install ${name}`;
    if (m === 'node') await UZ.term.ensure();
    await UZ.term.send(cmd);
    setTimeout(load, 6000);
  }
  async function uninstall(m, name) {
    const info = await window.api.info();
    const cmd = m === 'python' ? `${info.python || 'python'} -m pip uninstall -y ${name}` : `npm uninstall ${name}`;
    await UZ.term.send(cmd);
    setTimeout(load, 4000);
  }

  UZ.$('#pkg-install').onclick = () => { const n = input.value.trim(); if (n) install(mgr, n); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  input.addEventListener('input', UZ.debounce(search, 500));

  UZ.packages = { load, install, uninstall };
})();
