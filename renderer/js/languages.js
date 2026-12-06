// Tillar: kengaytma -> Monaco tili, ishga tushirish buyrug'i, kerakli dastur
window.UZ = window.UZ || {};

UZ.LANG_BY_EXT = {
  html: 'html', htm: 'html', xhtml: 'html', vue: 'html', svelte: 'html',
  css: 'css', scss: 'scss', sass: 'scss', less: 'less',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'typescript',
  json: 'json', jsonc: 'json', webmanifest: 'json',
  py: 'python', pyw: 'python', pyi: 'python',
  php: 'php', phtml: 'php',
  java: 'java', kt: 'kotlin', kts: 'kotlin', scala: 'scala', groovy: 'java',
  c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp',
  cs: 'csharp', fs: 'fsharp', vb: 'vb',
  go: 'go', rs: 'rust', swift: 'swift', dart: 'dart', rb: 'ruby', pl: 'perl', pm: 'perl',
  lua: 'lua', r: 'r', jl: 'julia', ex: 'elixir', exs: 'elixir', clj: 'clojure', coffee: 'coffeescript',
  sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'powershell', psm1: 'powershell', bat: 'bat', cmd: 'bat',
  sql: 'sql', mysql: 'mysql', pgsql: 'pgsql',
  md: 'markdown', markdown: 'markdown', mdx: 'markdown',
  xml: 'xml', svg: 'xml', plist: 'xml', csproj: 'xml',
  yaml: 'yaml', yml: 'yaml', toml: 'ini', ini: 'ini', cfg: 'ini', conf: 'ini', env: 'ini', properties: 'ini',
  dockerfile: 'dockerfile', graphql: 'graphql', gql: 'graphql', proto: 'protobuf', sol: 'sol',
  twig: 'twig', hbs: 'handlebars', handlebars: 'handlebars', pug: 'pug', liquid: 'liquid',
  txt: 'plaintext', log: 'plaintext', csv: 'plaintext',
};
UZ.LANG_BY_NAME = {
  dockerfile: 'dockerfile', makefile: 'shell', '.gitignore': 'ini', '.env': 'ini', '.bashrc': 'shell', '.zshrc': 'shell',
};

UZ.extOf = (p) => {
  const n = UZ.baseName(p).toLowerCase();
  const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1) : (n.startsWith('.') ? n.slice(1) : '');
};
UZ.baseName = (p) => p.split(/[\\/]/).pop();
UZ.dirName = (p) => { const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')); return i > 0 ? p.slice(0, i) : p; };
UZ.joinPath = (a, b) => (a.endsWith('/') || a.endsWith('\\') ? a + b : a + (a.includes('\\') && !a.includes('/') ? '\\' : '/') + b);
UZ.langOf = (p) => {
  const n = UZ.baseName(p).toLowerCase();
  return UZ.LANG_BY_NAME[n] || UZ.LANG_BY_EXT[UZ.extOf(p)] || 'plaintext';
};

// Ishga tushirish uchun kerakli dasturlar va ularni yuklab olish havolalari
UZ.TOOLS = {
  python: { name: 'Python', url: 'https://www.python.org/downloads/' },
  node: { name: 'Node.js', url: 'https://nodejs.org/' },
  php: { name: 'PHP', url: 'https://www.php.net/downloads' },
  java: { name: 'Java (JDK)', url: 'https://adoptium.net/' },
  gcc: { name: 'GCC (C compiler)', url: 'https://www.mingw-w64.org/downloads/', mac: 'xcode-select --install' },
  'g++': { name: 'G++ (C++ compiler)', url: 'https://www.mingw-w64.org/downloads/', mac: 'xcode-select --install' },
  go: { name: 'Go', url: 'https://go.dev/dl/' },
  rustc: { name: 'Rust', url: 'https://www.rust-lang.org/tools/install' },
  ruby: { name: 'Ruby', url: 'https://www.ruby-lang.org/en/downloads/' },
  perl: { name: 'Perl', url: 'https://www.perl.org/get.html' },
  lua: { name: 'Lua', url: 'https://www.lua.org/download.html' },
  Rscript: { name: 'R', url: 'https://cran.r-project.org/' },
  julia: { name: 'Julia', url: 'https://julialang.org/downloads/' },
  dart: { name: 'Dart', url: 'https://dart.dev/get-dart' },
  swift: { name: 'Swift', url: 'https://www.swift.org/install/' },
  kotlinc: { name: 'Kotlin', url: 'https://kotlinlang.org/docs/command-line.html' },
  dotnet: { name: '.NET SDK', url: 'https://dotnet.microsoft.com/download' },
  elixir: { name: 'Elixir', url: 'https://elixir-lang.org/install.html' },
  bash: { name: 'Bash', url: 'https://git-scm.com/downloads' },
  git: { name: 'Git', url: 'https://git-scm.com/downloads' },
};

// Har bir til uchun ishga tushirish qadamlari.
// {file} - to'liq yo'l, {name} - kengaytmasiz nom, {out} - kompilyatsiya natijasi
UZ.RUNNERS = {
  py: { tool: 'python', steps: ['{python} "{file}"'] },
  pyw: { tool: 'python', steps: ['{python} "{file}"'] },
  js: { tool: 'node', steps: ['node "{file}"'] },
  mjs: { tool: 'node', steps: ['node "{file}"'] },
  cjs: { tool: 'node', steps: ['node "{file}"'] },
  ts: { tool: 'node', steps: ['npx --yes tsx "{file}"'] },
  php: { tool: 'php', steps: ['php "{file}"'], web: true },
  java: { tool: 'java', steps: ['java "{file}"'] },
  c: { tool: 'gcc', steps: ['gcc "{file}" -o "{out}"', '"{out}"'] },
  cpp: { tool: 'g++', steps: ['g++ -std=c++17 "{file}" -o "{out}"', '"{out}"'] },
  cc: { tool: 'g++', steps: ['g++ -std=c++17 "{file}" -o "{out}"', '"{out}"'] },
  go: { tool: 'go', steps: ['go run "{file}"'] },
  rs: { tool: 'rustc', steps: ['rustc "{file}" -o "{out}"', '"{out}"'] },
  rb: { tool: 'ruby', steps: ['ruby "{file}"'] },
  pl: { tool: 'perl', steps: ['perl "{file}"'] },
  lua: { tool: 'lua', steps: ['lua "{file}"'] },
  r: { tool: 'Rscript', steps: ['Rscript "{file}"'] },
  jl: { tool: 'julia', steps: ['julia "{file}"'] },
  dart: { tool: 'dart', steps: ['dart run "{file}"'] },
  swift: { tool: 'swift', steps: ['swift "{file}"'] },
  kt: { tool: 'kotlinc', steps: ['kotlinc "{file}" -include-runtime -d "{out}.jar"', 'java -jar "{out}.jar"'] },
  kts: { tool: 'kotlinc', steps: ['kotlinc -script "{file}"'] },
  exs: { tool: 'elixir', steps: ['elixir "{file}"'] },
  ex: { tool: 'elixir', steps: ['elixir "{file}"'] },
  sh: { tool: 'bash', steps: ['bash "{file}"'] },
  bash: { tool: 'bash', steps: ['bash "{file}"'] },
  ps1: { steps: ['powershell -ExecutionPolicy Bypass -File "{file}"'] },
  bat: { steps: ['cmd /c "{file}"'] },
  cmd: { steps: ['cmd /c "{file}"'] },
  cs: { tool: 'dotnet', steps: ['dotnet run'] },
};
UZ.WEB_EXT = new Set(['html', 'htm', 'xhtml']);

// Python: import nomi -> pip paket nomi (eng ko'p uchraydigan farqlar)
UZ.PIP_ALIASES = {
  cv2: 'opencv-python', PIL: 'pillow', sklearn: 'scikit-learn', bs4: 'beautifulsoup4', yaml: 'pyyaml',
  dotenv: 'python-dotenv', telebot: 'pyTelegramBotAPI', docx: 'python-docx', pptx: 'python-pptx',
  dateutil: 'python-dateutil', jwt: 'PyJWT', Crypto: 'pycryptodome', serial: 'pyserial', usb: 'pyusb',
  win32api: 'pywin32', win32con: 'pywin32', magic: 'python-magic', fitz: 'PyMuPDF', skimage: 'scikit-image',
  google: 'google-api-python-client', mysql: 'mysql-connector-python', MySQLdb: 'mysqlclient',
  psycopg2: 'psycopg2-binary', attr: 'attrs', gi: 'PyGObject', OpenGL: 'PyOpenGL', speech_recognition: 'SpeechRecognition',
  telegram: 'python-telegram-bot', discord: 'discord.py', kivymd: 'kivymd', wx: 'wxPython', zmq: 'pyzmq',
};

// Mashhur kutubxonalar (Kutubxonalar panelida ko'rsatiladi)
UZ.POPULAR = {
  python: [
    ['requests', 'HTTP so\'rovlar'], ['numpy', 'Matematika, massivlar'], ['pandas', 'Jadval va ma\'lumotlar tahlili'],
    ['matplotlib', 'Grafiklar chizish'], ['flask', 'Veb-sayt / API'], ['django', 'Katta veb-loyihalar'],
    ['fastapi', 'Tez API'], ['aiogram', 'Telegram bot'], ['pyTelegramBotAPI', 'Telegram bot (telebot)'],
    ['pygame', 'O\'yinlar'], ['pillow', 'Rasmlar bilan ishlash'], ['opencv-python', 'Kompyuter ko\'rishi'],
    ['beautifulsoup4', 'Sayt parsing'], ['selenium', 'Brauzer avtomatlashtirish'], ['openpyxl', 'Excel fayllar'],
    ['customtkinter', 'Chiroyli oynali dasturlar'], ['pyqt6', 'Desktop ilovalar'], ['scikit-learn', 'Machine learning'],
    ['torch', 'Sun\'iy intellekt'], ['sqlalchemy', 'Ma\'lumotlar bazasi'],
  ],
  node: [
    ['express', 'Veb-server / API'], ['axios', 'HTTP so\'rovlar'], ['react', 'UI kutubxona'], ['vue', 'UI framework'],
    ['next', 'React framework'], ['vite', 'Tez dev server'], ['tailwindcss', 'CSS framework'], ['lodash', 'Yordamchi funksiyalar'],
    ['dotenv', '.env fayllar'], ['mongoose', 'MongoDB'], ['socket.io', 'Real-time'], ['telegraf', 'Telegram bot'],
    ['grammy', 'Telegram bot'], ['discord.js', 'Discord bot'], ['nodemon', 'Avto-qayta ishga tushirish'], ['prisma', 'ORM'],
    ['jsonwebtoken', 'JWT'], ['bcrypt', 'Parol xeshlash'], ['dayjs', 'Sana va vaqt'], ['chalk', 'Rangli terminal'],
  ],
};

// Fayl ikonkalari (material-icon-theme)
UZ.icons = null;
UZ.iconFor = (name, isDir, open) => {
  const I = UZ.icons;
  const base = '../node_modules/material-icon-theme/icons/';
  if (!I) return base + (isDir ? (open ? 'folder-open.svg' : 'folder.svg') : 'file.svg');
  const lower = name.toLowerCase();
  let id;
  if (isDir) {
    id = open ? (I.folderNamesExpanded[lower] || I.folderExpanded) : (I.folderNames[lower] || I.folder);
  } else {
    id = I.fileNames[lower] || I.fileNames[name];
    if (!id) {
      const parts = lower.split('.');
      for (let i = 1; i < parts.length && !id; i++) id = I.fileExtensions[parts.slice(i).join('.')];
    }
    if (!id) {
      const lang = UZ.langOf(name);
      const map = { javascript: 'javascript', typescript: 'typescript', html: 'html', css: 'css', python: 'python', json: 'json',
        markdown: 'markdown', php: 'php', java: 'java', cpp: 'cpp', c: 'c', csharp: 'csharp', go: 'go', rust: 'rust',
        ruby: 'ruby', shell: 'console', powershell: 'powershell', bat: 'console', xml: 'xml', yaml: 'yaml', sql: 'database',
        dart: 'dart', kotlin: 'kotlin', swift: 'swift', lua: 'lua', r: 'r', scss: 'sass', less: 'less', plaintext: 'document' };
      id = I.languageIds[lang] || (map[lang] && I.iconDefinitions[map[lang]] ? map[lang] : null);
    }
    id = id || I.file;
  }
  const def = I.iconDefinitions[id];
  return def ? base + def.iconPath.split('/').pop() : base + 'file.svg';
};
