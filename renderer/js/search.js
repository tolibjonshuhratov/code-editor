// Fayllardan qidirish va almashtirish
window.UZ = window.UZ || {};

(function () {
  const input = UZ.$('#search-input'), rep = UZ.$('#replace-input');
  const opts = { matchCase: false, wholeWord: false, regex: false };
  let lastResults = [];
  let token = 0;

  ['case', 'word', 'regex'].forEach((k) => {
    const b = UZ.$('#s-' + k);
    const key = { case: 'matchCase', word: 'wholeWord', regex: 'regex' }[k];
    b.onclick = () => { opts[key] = !opts[key]; b.classList.toggle('on', opts[key]); run(); };
  });

  async function run() {
    const q = input.value;
    const my = ++token;
    const sum = UZ.$('#search-summary'), out = UZ.$('#search-results');
    if (!q || !UZ.app.root) { out.innerHTML = ''; sum.textContent = q && !UZ.app.root ? UZ.t('noFolder') : ''; lastResults = []; return; }
    sum.textContent = UZ.t('loading');
    let res;
    try { res = await window.api.search(UZ.app.root, q, opts); } catch (e) { sum.textContent = e.message; return; }
    if (my !== token) return;
    lastResults = res.files;
    const total = res.files.reduce((a, f) => a + f.matches.length, 0);
    sum.textContent = total ? `${total} ${UZ.t('results')} · ${res.files.length} ${UZ.t('inFiles')}${res.truncated ? ' (+)' : ''}` : UZ.t('noResults');
    out.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const f of res.files) {
      const rel = f.path.slice(UZ.app.root.length + 1);
      const fileRow = document.createElement('div');
      fileRow.className = 'res-file';
      fileRow.innerHTML = `<svg class="tw" style="transform:rotate(90deg);width:14px;color:var(--fg-mute)"><use href="#i-chev"/></svg><img src="${UZ.iconFor(UZ.baseName(f.path), false)}"/><span class="nm"></span><span class="dir"></span><span class="cnt">${f.matches.length}</span>`;
      fileRow.querySelector('.nm').textContent = UZ.baseName(f.path);
      fileRow.querySelector('.dir').textContent = UZ.dirName(rel) === rel ? '' : UZ.dirName(rel);
      const box = document.createElement('div');
      fileRow.onclick = () => { box.classList.toggle('hidden'); fileRow.querySelector('.tw').style.transform = box.classList.contains('hidden') ? '' : 'rotate(90deg)'; };
      for (const m of f.matches) {
        const l = document.createElement('div');
        l.className = 'res-line';
        const pre = m.text.slice(Math.max(0, m.col - 1 - 30), m.col - 1);
        const hit = m.text.slice(m.col - 1, m.col - 1 + m.len);
        const post = m.text.slice(m.col - 1 + m.len, m.col - 1 + m.len + 120);
        l.innerHTML = `<span class="ln">${m.line}</span>${UZ.esc((m.col > 31 ? '…' : '') + pre.trimStart())}<mark>${UZ.esc(hit)}</mark>${UZ.esc(post)}`;
        l.onclick = () => UZ.editor.open(f.path, { pin: true, line: m.line, col: m.col, endLine: m.line, endCol: m.col + m.len });
        box.appendChild(l);
      }
      frag.appendChild(fileRow);
      frag.appendChild(box);
    }
    out.appendChild(frag);
  }

  input.addEventListener('input', UZ.debounce(run, 300));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });

  UZ.$('#s-replace-all').onclick = async () => {
    if (!lastResults.length || !input.value) return;
    const total = lastResults.reduce((a, f) => a + f.matches.length, 0);
    const r = await window.api.confirm({ message: `${UZ.t('replaceAll')}: ${total} → "${rep.value}"?`, detail: `${lastResults.length} ${UZ.t('inFiles')}`, buttons: [UZ.t('replaceAll'), UZ.t('cancel')] });
    if (r !== 0) return;
    await UZ.editor.saveAll();
    try {
      const n = await window.api.replaceAll(lastResults.map((f) => f.path), input.value, rep.value, opts);
      UZ.toast(`${n} ${UZ.lang === 'uz' ? 'ta almashtirildi' : 'replaced'}`, { type: 'ok' });
      await UZ.editor.reloadFromDisk();
      run();
    } catch (e) { UZ.toast(e.message, { type: 'error' }); }
  };

  UZ.search = {
    focus(text) {
      UZ.app.showView('search');
      if (text) input.value = text;
      setTimeout(() => { input.focus(); input.select(); }, 0);
      if (text) run();
    },
    run,
  };
})();
