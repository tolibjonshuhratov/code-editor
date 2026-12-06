// UI yordamchilari: bildirishnomalar, menyular, modal oynalar, sash
window.UZ = window.UZ || {};

UZ.$ = (s, r = document) => r.querySelector(s);
UZ.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
UZ.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
UZ.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
UZ.isMac = navigator.platform.toUpperCase().includes('MAC');
UZ.mod = UZ.isMac ? '⌘' : 'Ctrl';
UZ.keyLabel = (k) => (k ? k.replace(/Mod/g, UZ.mod).replace(/Shift/g, UZ.isMac ? '⇧' : 'Shift').replace(/Alt/g, UZ.isMac ? '⌥' : 'Alt') : '');
UZ.ico = (id) => `<svg><use href="#i-${id}"/></svg>`;

// ---------- Bildirishnomalar ----------
UZ.notifications = [];
UZ.toast = (message, opts = {}) => {
  const type = opts.type || 'info';
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  const icon = { info: 'bell', error: 'error', warn: 'warn', ok: 'check' }[type];
  el.innerHTML = `${UZ.ico(icon)}<div class="body"><div class="msg"></div><div class="acts"></div></div><button class="tx">${UZ.ico('close')}</button>`;
  el.querySelector('.msg').textContent = message;
  const acts = el.querySelector('.acts');
  (opts.actions || []).forEach((a) => {
    const b = document.createElement('button');
    b.className = 'btn sm' + (a.primary ? ' primary' : '');
    b.textContent = a.label;
    b.onclick = () => { close(); a.run && a.run(); };
    acts.appendChild(b);
  });
  if (!acts.children.length) acts.remove();
  const close = () => { el.style.opacity = '0'; el.style.transition = 'opacity .15s'; setTimeout(() => el.remove(), 150); };
  el.querySelector('.tx').onclick = close;
  UZ.$('#toasts').appendChild(el);
  const timeout = opts.timeout !== undefined ? opts.timeout : (opts.actions ? 15000 : 4000);
  if (timeout) setTimeout(close, timeout);
  UZ.notifications.unshift({ message, type, time: new Date() });
  UZ.notifications.length = Math.min(UZ.notifications.length, 50);
  return close;
};

// ---------- Menyular ----------
let menuState = null;
UZ.closeMenu = () => {
  if (!menuState) return;
  menuState.el.classList.add('hidden');
  menuState.onClose && menuState.onClose();
  menuState = null;
};
UZ.showMenu = (items, x, y, opts = {}) => {
  UZ.closeMenu();
  const el = opts.el || UZ.$('#ctx-menu');
  el.innerHTML = '';
  const rows = [];
  items.filter(Boolean).forEach((it) => {
    if (it === '-') { const s = document.createElement('div'); s.className = 'sep'; el.appendChild(s); return; }
    const r = document.createElement('div');
    r.className = 'mi' + (it.disabled ? ' disabled' : '');
    r.innerHTML = `<span><span class="ck">${it.checked ? '✓' : ''}</span> ${UZ.esc(it.label)}</span><span class="k">${UZ.esc(UZ.keyLabel(it.key))}</span>`;
    if (!items.some((i) => i && i.checked !== undefined)) r.querySelector('.ck').remove();
    r.onmousedown = (e) => e.preventDefault();
    r.onclick = () => { UZ.closeMenu(); it.run && setTimeout(it.run, 0); };
    r.onmouseenter = () => { rows.forEach((x) => x.classList.remove('focus')); r.classList.add('focus'); menuState && (menuState.idx = rows.indexOf(r)); };
    el.appendChild(r);
    rows.push(r);
  });
  el.classList.remove('hidden');
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(4, Math.min(x, innerWidth - w - 6)) + 'px';
  el.style.top = Math.max(4, Math.min(y, innerHeight - h - 6)) + 'px';
  menuState = { el, rows, idx: -1, onClose: opts.onClose, items };
};
document.addEventListener('mousedown', (e) => {
  if (menuState && !menuState.el.contains(e.target) && !(e.target.closest && e.target.closest('#menubar'))) UZ.closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (!menuState) return;
  const { rows } = menuState;
  if (e.key === 'Escape') { UZ.closeMenu(); e.preventDefault(); e.stopPropagation(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    const d = e.key === 'ArrowDown' ? 1 : -1;
    let i = menuState.idx;
    for (let n = 0; n < rows.length; n++) { i = (i + d + rows.length) % rows.length; if (!rows[i].classList.contains('disabled')) break; }
    rows.forEach((x) => x.classList.remove('focus')); rows[i].classList.add('focus'); menuState.idx = i;
  } else if (e.key === 'Enter' && menuState.idx >= 0) { e.preventDefault(); e.stopPropagation(); rows[menuState.idx].click(); }
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && menuState.onArrow) { e.preventDefault(); menuState.onArrow(e.key === 'ArrowRight' ? 1 : -1); }
}, true);
window.addEventListener('blur', () => UZ.closeMenu());
window.addEventListener('resize', () => UZ.closeMenu());
UZ.menuState = () => menuState;

// ---------- Modal ----------
UZ.openModal = (html, onMount) => {
  const m = UZ.$('#modal'), box = UZ.$('#modal-box');
  box.innerHTML = html;
  m.classList.remove('hidden');
  const close = () => { m.classList.add('hidden'); box.innerHTML = ''; m.onmousedown = null; document.removeEventListener('keydown', onKey, true); UZ.focusEditor && UZ.focusEditor(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  m.onmousedown = (e) => { if (e.target === m) close(); };
  onMount && onMount(box, close);
  return close;
};

UZ.prompt = ({ title, value = '', placeholder = '', select }) => new Promise((resolve) => {
  let done = false;
  const close = UZ.openModal(`<h2>${UZ.esc(title)}</h2>
    <input type="text" id="pm-in" style="width:100%" spellcheck="false" placeholder="${UZ.esc(placeholder)}" />
    <div class="actions"><button class="btn" id="pm-c">${UZ.t('cancel')}</button><button class="btn primary" id="pm-o">${UZ.t('ok')}</button></div>`, (box, cl) => {
    const inp = box.querySelector('#pm-in');
    inp.value = value;
    setTimeout(() => {
      inp.focus();
      if (select) inp.setSelectionRange(select[0], select[1]); else inp.select();
    }, 10);
    const finish = (v) => { if (done) return; done = true; cl(); resolve(v); };
    box.querySelector('#pm-c').onclick = () => finish(null);
    box.querySelector('#pm-o').onclick = () => finish(inp.value.trim() || null);
    inp.onkeydown = (e) => { if (e.key === 'Enter') finish(inp.value.trim() || null); };
  });
  const obs = new MutationObserver(() => { if (UZ.$('#modal').classList.contains('hidden')) { obs.disconnect(); if (!done) { done = true; resolve(null); } } });
  obs.observe(UZ.$('#modal'), { attributes: true });
  void close;
});

// ---------- Sash (o'lcham o'zgartirish) ----------
UZ.makeSash = (sash, target, axis, { min, max, invert, onChange }) => {
  sash.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const start = axis === 'x' ? e.clientX : e.clientY;
    const size0 = axis === 'x' ? target.offsetWidth : target.offsetHeight;
    sash.classList.add('drag');
    document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize';
    const move = (ev) => {
      const d = (axis === 'x' ? ev.clientX : ev.clientY) - start;
      let s = size0 + (invert ? -d : d);
      const mx = typeof max === 'function' ? max() : max;
      s = Math.max(min, Math.min(mx, s));
      target.style[axis === 'x' ? 'width' : 'height'] = s + 'px';
      onChange && onChange(s);
    };
    const up = () => {
      sash.classList.remove('drag'); document.body.style.cursor = '';
      removeEventListener('mousemove', move); removeEventListener('mouseup', up);
      onChange && onChange(null, true);
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
};

// Fuzzy moslik (Ctrl+P uchun)
UZ.fuzzy = (query, text) => {
  if (!query) return { score: 0, idx: [] };
  const q = query.toLowerCase(), t = text.toLowerCase();
  let ti = 0, score = 0, last = -1;
  const idx = [];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi];
    if (c === ' ') continue;
    const f = t.indexOf(c, ti);
    if (f < 0) return null;
    score += f === last + 1 ? 5 : 1;
    if (f === 0 || /[\\/_\-. ]/.test(t[f - 1])) score += 4;
    idx.push(f); last = f; ti = f + 1;
  }
  return { score: score - t.length * 0.01, idx };
};
UZ.highlight = (text, idx) => {
  const set = new Set(idx);
  return Array.from(text).map((ch, i) => (set.has(i) ? `<b>${UZ.esc(ch)}</b>` : UZ.esc(ch))).join('');
};
