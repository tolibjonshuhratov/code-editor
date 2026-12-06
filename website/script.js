// Code sayti: GitHub repozitoriyni aniqlash, tizimni aniqlash, yuklab olish havolalari

// GitHub Pages'da (user.github.io/repo) avtomatik aniqlanadi.
// Boshqa joyda (masalan Vercel) joylashtirsangiz, shu yerga yozing:
const CONFIG = { owner: '', repo: '' };

(function () {
  let owner = CONFIG.owner, repo = CONFIG.repo;
  if ((!owner || !repo) && location.hostname.endsWith('.github.io')) {
    owner = location.hostname.split('.')[0];
    repo = location.pathname.split('/').filter(Boolean)[0] || `${owner}.github.io`;
  }
  const base = owner && repo ? `https://github.com/${owner}/${repo}` : null;
  const fileUrl = (f) => (base ? `${base}/releases/latest/download/${f}` : '#download');

  document.getElementById('gh-link').href = base || 'https://github.com';
  document.getElementById('year').textContent = new Date().getFullYear();
  document.querySelectorAll('[data-file]').forEach((a) => { a.href = fileUrl(a.dataset.file); });

  // Tizimni aniqlash
  const ua = navigator.userAgent;
  let os = 'win', file = 'Code-Setup-x64.exe', label = 'Windows uchun yuklab olish', sub = '64-bit · .exe';
  if (/Mac/i.test(navigator.platform) || /Mac OS X/.test(ua)) {
    os = 'mac'; file = 'Code-mac-arm64.dmg'; label = 'macOS uchun yuklab olish'; sub = 'Apple Silicon · .dmg';
    // Intel Mac'ni aniqlashga urinish (WebGL renderer orqali)
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/Intel|AMD|Radeon|NVIDIA/i.test(r) && !/Apple/i.test(r)) { file = 'Code-mac-x64.dmg'; sub = 'Intel · .dmg'; }
    } catch {}
  } else if (/Linux|X11/.test(ua) && !/Android/.test(ua)) {
    os = 'linux'; file = 'Code-linux-x64.AppImage'; label = 'Linux uchun yuklab olish'; sub = 'AppImage';
  } else if (/Windows/.test(ua) && !/Win64|x64|WOW64|amd64/i.test(ua)) {
    file = 'Code-Setup-ia32.exe'; sub = '32-bit · .exe';
  }
  if (/Android|iPhone|iPad/.test(ua)) { label = 'Kompyuter uchun yuklab olish'; sub = 'Windows, macOS, Linux'; }
  const main = document.getElementById('main-dl');
  if (!/Android|iPhone|iPad/.test(ua)) main.href = fileUrl(file);
  document.getElementById('main-label').textContent = label;
  document.getElementById('main-sub').textContent = sub;
  document.getElementById('main-ico').className = 'os-ico ' + os;
  const card = document.querySelector(`.dl-card[data-os="${os}"]`);
  if (card) {
    card.classList.add('current');
    const b = document.createElement('span'); b.className = 'badge'; b.textContent = 'Sizning tizimingiz';
    card.querySelector('.dl-head').after(b);
  }

  // Oxirgi versiya raqami
  if (owner && repo) {
    fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j && j.tag_name) document.getElementById('ver').textContent = j.tag_name;
    }).catch(() => {});
  }

  // Tillar
  const langs = [
    ['python', 'Python'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['html', 'HTML'], ['css', 'CSS'],
    ['php', 'PHP'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'], ['go', 'Go'], ['rust', 'Rust'],
    ['react', 'React'], ['vue', 'Vue'], ['sass', 'SCSS'], ['json', 'JSON'], ['markdown', 'Markdown'], ['database', 'SQL'],
    ['dart', 'Dart'], ['kotlin', 'Kotlin'], ['swift', 'Swift'], ['ruby', 'Ruby'], ['lua', 'Lua'], ['console', 'Bash'],
  ];
  document.getElementById('langs').innerHTML = langs.map(([i, n]) => `<div class="lang"><img src="assets/icons/${i}.svg" alt="" loading="lazy"/>${n}</div>`).join('');
})();
