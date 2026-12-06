// Code — asosiy (main) jarayon
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');
const cp = require('child_process');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

let pty = null;
try { pty = require('@lydell/node-pty'); } catch (e) { console.warn('node-pty mavjud emas, oddiy rejim ishlatiladi:', e.message); }

// Sozlamalar VS Code'nikiga aralashmasligi uchun alohida papka
app.setPath('userData', path.join(app.getPath('appData'), 'code-editor'));

let win = null;
let pendingOpenPath = null;
const terminals = new Map();

// ---------------- PATH ni tuzatish (macOS/Linux'da Finder'dan ochilganda) ----------------
function fixPath() {
  if (IS_WIN) return;
  try {
    const sh = process.env.SHELL || (IS_MAC ? '/bin/zsh' : '/bin/bash');
    const out = cp.execFileSync(sh, ['-ilc', 'printf "__UZP__%s__UZP__" "$PATH"'], { timeout: 4000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/__UZP__(.*)__UZP__/);
    if (m && m[1]) process.env.PATH = m[1];
  } catch {}
  const extra = ['/usr/local/bin', '/opt/homebrew/bin', '/opt/homebrew/sbin', path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), '.cargo/bin'), '/usr/local/go/bin'];
  const cur = (process.env.PATH || '').split(':');
  process.env.PATH = [...cur, ...extra.filter((p) => !cur.includes(p))].join(':');
}
fixPath();

// ---------------- Bitta nusxa (ikkinchi marta ochilsa fayl shu oynada ochiladi) ----------------
function pathFromArgv(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  for (const a of args) {
    if (!a || a.startsWith('-')) continue;
    const p = path.resolve(a);
    if (!app.isPackaged && p === path.resolve(app.getAppPath())) continue;
    if (fs.existsSync(p)) return p;
  }
  return null;
}
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', (_e, argv) => {
  const p = pathFromArgv(argv);
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); if (p) win.webContents.send('app:openPath', p); }
});
app.on('open-file', (e, p) => { e.preventDefault(); if (win) win.webContents.send('app:openPath', p); else pendingOpenPath = p; });

// ---------------- Sozlamalar (oddiy JSON fayl) ----------------
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
const loadSettings = () => { try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { return {}; } };
ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:set', (_e, s) => { try { fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2)); } catch {} return true; });

// ---------------- Oyna ----------------
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 760, minHeight: 480, show: false,
    backgroundColor: '#050607', title: 'Code',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    ...(IS_MAC ? { trafficLightPosition: { x: 14, y: 12 } } : { titleBarOverlay: { color: '#050607', symbolColor: '#9298a6', height: 37 } }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  Menu.setApplicationMenu(IS_MAC ? Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
  ]) : null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('close', (e) => {
    if (win.__forceClose) return;
    e.preventDefault();
    win.webContents.send('app:beforeClose');
  });
  win.on('closed', () => { win = null; });
}

ipcMain.on('app:closeConfirmed', () => { if (win) { win.__forceClose = true; win.close(); } });
ipcMain.on('devtools', () => win && win.webContents.toggleDevTools());
ipcMain.on('zoom', (_e, level) => win && win.webContents.setZoomLevel(level));
ipcMain.on('titlebar', (_e, c) => { try { if (win && !IS_MAC && win.setTitleBarOverlay) win.setTitleBarOverlay({ color: c.color, symbolColor: c.symbolColor, height: 37 }); } catch {} });

app.whenReady().then(() => {
  pendingOpenPath = pendingOpenPath || pathFromArgv(process.argv);
  createWindow();
});
app.on('activate', () => { if (!win) createWindow(); });
app.on('window-all-closed', () => {
  for (const t of terminals.values()) killTerm(t);
  for (const l of lspServers.values()) { try { l.proc.kill(); } catch {} }
  stopLiveServer();
  app.quit();
});

// ---------------- Dastur haqida ma'lumot va kerakli vositalar ----------------
const toolCache = new Map();
function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    cp.execFile(cmd, args, { timeout: opts.timeout || 8000, maxBuffer: 64 * 1024 * 1024, cwd: opts.cwd, env: opts.env || process.env, windowsHide: true, encoding: 'utf8' }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return resolve({ code: -2, stdout: '', stderr: 'not found' });
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}
async function which(tool) {
  if (IS_WIN) { const r = await run('where.exe', [tool]); return r.code === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null; }
  const r = await run('/bin/sh', ['-c', `command -v "${tool.replace(/"/g, '')}"`]);
  return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}
async function resolvePython() {
  if (toolCache.has('python')) return toolCache.get('python');
  const candidates = IS_WIN ? ['python', 'py', 'python3'] : ['python3', 'python'];
  for (const c of candidates) {
    if (!(await which(c))) continue;
    const r = await run(c, ['--version'], { timeout: 6000 });
    if (r.code === 0 && /Python \d/.test(r.stdout + r.stderr)) { toolCache.set('python', c); return c; }
  }
  toolCache.set('python', null);
  return null;
}
ipcMain.handle('tools:check', async (_e, tool) => {
  if (tool === 'python') return !!(await resolvePython());
  if (toolCache.has(tool)) return toolCache.get(tool);
  const ok = !!(await which(tool));
  if (ok) toolCache.set(tool, true); // yo'q bo'lsa keshlamaymiz: foydalanuvchi o'rnatib qayta urinishi mumkin
  return ok;
});
ipcMain.handle('app:info', async () => {
  const p = pendingOpenPath; pendingOpenPath = null;
  return {
    platform: process.platform, arch: process.arch, home: os.homedir(), version: app.getVersion(),
    electron: process.versions.electron, node: process.versions.node, ptyOk: !!pty,
    python: (await resolvePython()) || (IS_WIN ? 'python' : 'python3'),
    shell: IS_WIN ? 'powershell.exe' : (process.env.SHELL || '/bin/bash'), openPath: p,
  };
});

// ---------------- Fayl ikonkalari ----------------
let iconTheme = null;
ipcMain.handle('icons:theme', () => {
  if (iconTheme) return iconTheme;
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'node_modules', 'material-icon-theme', 'dist', 'material-icons.json'), 'utf8'));
  iconTheme = {
    iconDefinitions: j.iconDefinitions, folderNames: j.folderNames, folderNamesExpanded: j.folderNamesExpanded,
    fileExtensions: j.fileExtensions, fileNames: j.fileNames, languageIds: j.languageIds, file: j.file, folder: j.folder, folderExpanded: j.folderExpanded,
  };
  return iconTheme;
});

// ---------------- Fayl tizimi ----------------
const HIDDEN = new Set(['.git', '.DS_Store', 'Thumbs.db', 'desktop.ini']);
const IGNORE_DIRS = new Set(['node_modules', '.git', 'venv', '.venv', 'env', '__pycache__', 'dist', 'build', '.next', '.nuxt', '.idea', 'target', 'vendor', '.cache', 'out', 'coverage', '.pytest_cache', '.mypy_cache', 'bin', 'obj']);

ipcMain.handle('dialog:openFolder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('dialog:openFile', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('dialog:saveAs', async (_e, defaultPath) => { const r = await dialog.showSaveDialog(win, { defaultPath }); return r.canceled ? null : r.filePath; });
ipcMain.handle('dialog:confirm', async (_e, { message, detail, buttons }) => {
  const r = await dialog.showMessageBox(win, { type: 'question', message, detail: detail || undefined, buttons, defaultId: 0, cancelId: buttons.length - 1, noLink: true });
  return r.response;
});

ipcMain.handle('fs:stat', async (_e, p) => { try { const s = await fs.promises.stat(p); return { isDir: s.isDirectory(), size: s.size, mtime: s.mtimeMs }; } catch { return null; } });
ipcMain.handle('fs:readDir', async (_e, dir) => {
  const items = await fs.promises.readdir(dir, { withFileTypes: true });
  const out = [];
  for (const d of items) {
    if (HIDDEN.has(d.name)) continue;
    let isDir = d.isDirectory();
    if (d.isSymbolicLink()) { try { isDir = (await fs.promises.stat(path.join(dir, d.name))).isDirectory(); } catch {} }
    out.push({ name: d.name, path: path.join(dir, d.name), isDir });
  }
  return out.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) : a.isDir ? -1 : 1));
});
ipcMain.handle('fs:readFile', async (_e, p) => {
  const st = await fs.promises.stat(p);
  if (st.size > 30 * 1024 * 1024) throw new Error('Fayl juda katta (30 MB dan ortiq)');
  const buf = await fs.promises.readFile(p);
  if (buf.subarray(0, 8000).includes(0)) return { binary: true, content: '' };
  let s = buf.toString('utf8');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return { binary: false, content: s };
});
ipcMain.handle('fs:writeFile', async (_e, p, content) => { await fs.promises.writeFile(p, content, 'utf8'); notifyLiveReload(p); return true; });
ipcMain.handle('fs:createFile', async (_e, p) => {
  if (fs.existsSync(p)) throw new Error('Bunday fayl allaqachon bor');
  await fs.promises.mkdir(path.dirname(p), { recursive: true });
  await fs.promises.writeFile(p, '');
  return true;
});
ipcMain.handle('fs:createFolder', async (_e, p) => { if (fs.existsSync(p)) throw new Error('Bunday papka allaqachon bor'); await fs.promises.mkdir(p, { recursive: true }); return true; });
ipcMain.handle('fs:rename', async (_e, from, to) => {
  if (fs.existsSync(to) && from.toLowerCase() !== to.toLowerCase()) throw new Error('Bu nom band');
  await fs.promises.rename(from, to);
  return true;
});
ipcMain.handle('fs:delete', async (_e, p) => { try { await shell.trashItem(p); } catch { await fs.promises.rm(p, { recursive: true, force: true }); } return true; });
ipcMain.handle('shell:reveal', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('shell:openExternal', (_e, url) => { if (/^(https?|mailto):/.test(url)) shell.openExternal(url); });

// Barcha fayllar ro'yxati (Ctrl+P uchun)
async function walk(root, onFile, limit = 30000) {
  let count = 0;
  const stack = [root];
  while (stack.length && count < limit) {
    const dir = stack.pop();
    let items;
    try { items = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const d of items) {
      if (d.isDirectory()) { if (!IGNORE_DIRS.has(d.name) && !d.name.startsWith('.')) stack.push(path.join(dir, d.name)); }
      else if (d.isFile() && !HIDDEN.has(d.name)) { if ((await onFile(path.join(dir, d.name))) === false) return; if (++count >= limit) return; }
    }
  }
}
ipcMain.handle('fs:listFiles', async (_e, root) => { const out = []; await walk(root, (f) => { out.push(f); }); return out; });

// ---------------- Qidiruv ----------------
function buildRegex(q, o) {
  let src = o.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (o.wholeWord) src = `\\b${src}\\b`;
  return new RegExp(src, 'g' + (o.matchCase ? '' : 'i'));
}
ipcMain.handle('search:run', async (_e, root, q, o) => {
  const re = buildRegex(q, o);
  const files = [];
  let total = 0, truncated = false;
  await walk(root, async (f) => {
    try {
      const st = await fs.promises.stat(f);
      if (st.size > 2 * 1024 * 1024) return;
      const buf = await fs.promises.readFile(f);
      if (buf.subarray(0, 4000).includes(0)) return;
      const lines = buf.toString('utf8').split(/\r?\n/);
      const matches = [];
      for (let i = 0; i < lines.length; i++) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(lines[i]))) {
          matches.push({ line: i + 1, col: m.index + 1, len: m[0].length || 1, text: lines[i].slice(0, 400) });
          if (!m[0].length) re.lastIndex++;
          if (matches.length > 200) break;
        }
      }
      if (matches.length) { files.push({ path: f, matches }); total += matches.length; }
      if (total > 5000) { truncated = true; return false; }
    } catch {}
  });
  return { files, truncated };
});
ipcMain.handle('search:replace', async (_e, paths, q, rep, o) => {
  const re = buildRegex(q, o);
  const replacement = o.regex ? rep : rep.replace(/\$/g, '$$$$');
  let n = 0;
  for (const p of paths) {
    const s = await fs.promises.readFile(p, 'utf8');
    const c = (s.match(re) || []).length;
    if (!c) continue;
    await fs.promises.writeFile(p, s.replace(re, replacement), 'utf8');
    n += c;
  }
  return n;
});

// ---------------- Git ----------------
ipcMain.handle('git:run', async (_e, cwd, args) => {
  if (!cwd) return { code: 1, stdout: '', stderr: 'no folder' };
  return run('git', args, { cwd, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });
});

// ---------------- Kutubxonalar ----------------
ipcMain.handle('pkg:list', async (_e, mgr, root) => {
  if (mgr === 'python') {
    const py = await resolvePython();
    if (!py) return [];
    const r = await run(py, ['-m', 'pip', 'list', '--format=json', '--disable-pip-version-check'], { timeout: 30000 });
    try { return JSON.parse(r.stdout).map((p) => ({ name: p.name, version: p.version })); } catch { return []; }
  }
  if (!root) return [];
  try {
    const pj = JSON.parse(await fs.promises.readFile(path.join(root, 'package.json'), 'utf8'));
    return Object.entries({ ...(pj.dependencies || {}), ...(pj.devDependencies || {}) }).map(([name, version]) => ({ name, version }));
  } catch { return []; }
});

// ---------------- Terminal ----------------
function shellFor(cmd) {
  if (IS_WIN) {
    if (!cmd) return { file: 'powershell.exe', args: ['-NoLogo'] };
    const script = '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ' + cmd;
    return { file: 'powershell.exe', args: ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')] };
  }
  const sh = process.env.SHELL || '/bin/bash';
  return cmd ? { file: sh, args: ['-c', cmd] } : { file: sh, args: ['-l'] };
}
function killTerm(t) {
  try {
    if (t.kind === 'pty') t.proc.kill();
    else if (IS_WIN) cp.execFile('taskkill', ['/pid', String(t.proc.pid), '/T', '/F'], () => {});
    else { try { process.kill(-t.proc.pid, 'SIGTERM'); } catch { t.proc.kill('SIGTERM'); } }
  } catch {}
}
ipcMain.handle('pty:create', (_e, { id, cwd, cols, rows, cmd }) => {
  const dir = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1', FORCE_COLOR: '1', TERM_PROGRAM: 'Code' };
  delete env.ELECTRON_RUN_AS_NODE;
  const { file, args } = shellFor(cmd);
  const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };
  if (pty) {
    try {
      const p = pty.spawn(file, args, { name: 'xterm-256color', cols: cols || 80, rows: rows || 24, cwd: dir, env, useConpty: true });
      const t = { kind: 'pty', proc: p };
      terminals.set(id, t);
      p.onData((d) => send('pty:data', id, d));
      p.onExit(({ exitCode }) => { if (terminals.get(id) === t) terminals.delete(id); send('pty:exit', id, exitCode); });
      return { mode: 'pty' };
    } catch (e) { console.warn('pty spawn failed, fallback:', e.message); }
  }
  // Zaxira rejim: oddiy jarayon (pipe)
  const proc = cp.spawn(file, IS_WIN && !cmd ? ['-NoLogo', '-NoExit', '-Command', '-'] : (cmd ? args : []), { cwd: dir, env, detached: !IS_WIN, windowsHide: true });
  const t = { kind: 'pipe', proc };
  terminals.set(id, t);
  proc.stdout.on('data', (d) => send('pty:data', id, d.toString('utf8')));
  proc.stderr.on('data', (d) => send('pty:data', id, d.toString('utf8')));
  proc.on('error', (e) => send('pty:data', id, `\n${e.message}\n`));
  proc.on('exit', (code) => { if (terminals.get(id) === t) terminals.delete(id); send('pty:exit', id, code); });
  return { mode: 'pipe' };
});
ipcMain.on('pty:write', (_e, id, data) => {
  const t = terminals.get(id);
  if (!t) return;
  try { if (t.kind === 'pty') t.proc.write(data); else t.proc.stdin.write(data); } catch {}
});
ipcMain.on('pty:resize', (_e, id, cols, rows) => { const t = terminals.get(id); if (t && t.kind === 'pty' && cols > 0 && rows > 0) { try { t.proc.resize(cols, rows); } catch {} } });
ipcMain.on('pty:kill', (_e, id) => { const t = terminals.get(id); if (t) { killTerm(t); } });

// ---------------- LSP (Pyright) ----------------
const lspServers = new Map();
ipcMain.handle('lsp:start', (_e, lang, root) => {
  if (lang !== 'python') return false;
  const old = lspServers.get(lang);
  if (old) { try { old.proc.kill(); } catch {} lspServers.delete(lang); }
  const server = path.join(__dirname, 'node_modules', 'pyright', 'langserver.index.js').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  if (!fs.existsSync(server)) return false;
  const proc = cp.spawn(process.execPath, [server, '--stdio'], { cwd: root || os.homedir(), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
  const s = { proc, buf: Buffer.alloc(0) };
  lspServers.set(lang, s);
  proc.stdout.on('data', (chunk) => {
    s.buf = Buffer.concat([s.buf, chunk]);
    for (;;) {
      const headerEnd = s.buf.indexOf('\r\n\r\n');
      if (headerEnd < 0) break;
      const header = s.buf.subarray(0, headerEnd).toString('ascii');
      const m = header.match(/Content-Length:\s*(\d+)/i);
      if (!m) { s.buf = s.buf.subarray(headerEnd + 4); continue; }
      const len = Number(m[1]);
      if (s.buf.length < headerEnd + 4 + len) break;
      const body = s.buf.subarray(headerEnd + 4, headerEnd + 4 + len).toString('utf8');
      s.buf = s.buf.subarray(headerEnd + 4 + len);
      try { const msg = JSON.parse(body); if (win && !win.isDestroyed()) win.webContents.send('lsp:message', lang, msg); } catch {}
    }
  });
  proc.stderr.on('data', () => {});
  proc.on('exit', () => { if (lspServers.get(lang) === s) { lspServers.delete(lang); if (win && !win.isDestroyed()) win.webContents.send('lsp:exit', lang); } });
  return true;
});
ipcMain.on('lsp:send', (_e, lang, msg) => {
  const s = lspServers.get(lang);
  if (!s) return;
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  try { s.proc.stdin.write(`Content-Length: ${body.length}\r\n\r\n`); s.proc.stdin.write(body); } catch {}
});
ipcMain.on('lsp:stop', (_e, lang) => { const s = lspServers.get(lang); if (s) { try { s.proc.kill(); } catch {} lspServers.delete(lang); } });

// ---------------- Papkani kuzatish ----------------
let watchRoot = null;
const watchers = new Map();
let fsTimer = null, gitTimer = null;
function emitFs(kind) {
  if (kind === 'git') { clearTimeout(gitTimer); gitTimer = setTimeout(() => win && win.webContents.send('fs:changed', 'git'), 300); return; }
  clearTimeout(fsTimer); fsTimer = setTimeout(() => win && win.webContents.send('fs:changed', 'fs'), 250);
}
function onWatch(base) {
  return (_ev, file) => {
    const f = String(file || '').replace(/\\/g, '/');
    const full = (base + '/' + f).replace(/\\/g, '/');
    if (full.includes('/.git/') || full.endsWith('/.git')) { if (/\/\.git\/(index|HEAD|refs\/)/.test(full + '/')) emitFs('git'); return; }
    if (/(^|\/)(node_modules|__pycache__|\.venv|venv)\//.test(f)) return;
    emitFs('fs');
  };
}
function addWatcher(dir, recursive) {
  if (watchers.has(dir)) return;
  try { const w = fs.watch(dir, { recursive }, onWatch(dir)); w.on('error', () => {}); watchers.set(dir, w); } catch {}
}
ipcMain.on('fs:watch', (_e, root, dirs) => {
  if (root !== watchRoot) { for (const w of watchers.values()) { try { w.close(); } catch {} } watchers.clear(); watchRoot = root; }
  if (!root) return;
  if (process.platform === 'linux') {
    const want = new Set([root, path.join(root, '.git'), ...(dirs || []).slice(0, 300)]);
    for (const [d, w] of watchers) if (!want.has(d)) { try { w.close(); } catch {} watchers.delete(d); }
    for (const d of want) if (fs.existsSync(d)) addWatcher(d, false);
  } else addWatcher(root, true);
});

// ---------------- Live Server ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf',
  '.xml': 'application/xml', '.wasm': 'application/wasm', '.map': 'application/json', '.md': 'text/plain; charset=utf-8',
};
const RELOAD_SCRIPT = '\n<!-- Code Live Server -->\n<script>(function(){var es=new EventSource("/__uzcode_live");es.onmessage=function(e){if(e.data==="reload")location.reload();};})();</script>\n';
let live = null;

function notifyLiveReload(changed) {
  if (!live) return;
  if (changed && !path.resolve(changed).toLowerCase().startsWith(path.resolve(live.root).toLowerCase())) return;
  clearTimeout(live.timer);
  live.timer = setTimeout(() => { for (const res of live.clients) { try { res.write('data: reload\n\n'); } catch {} } }, 100);
}
function stopLiveServer() {
  if (!live) return;
  try { live.watcher && live.watcher.close(); } catch {}
  for (const res of live.clients) { try { res.end(); } catch {} }
  try { live.server.close(); } catch {}
  live = null;
}
ipcMain.handle('live:start', async (_e, root) => {
  if (live && path.resolve(live.root) === path.resolve(root)) return { port: live.port };
  stopLiveServer();
  const clients = new Set();
  const server = http.createServer(async (req, res) => {
    let url;
    try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { url = '/'; }
    if (url === '/__uzcode_live') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 1000\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    let file = path.join(root, url);
    if (!path.resolve(file).startsWith(path.resolve(root))) { res.writeHead(403); return res.end('403'); }
    try {
      let st = await fs.promises.stat(file);
      if (st.isDirectory()) {
        const idx = path.join(file, 'index.html');
        if (fs.existsSync(idx)) { file = idx; st = await fs.promises.stat(file); }
        else {
          const items = await fs.promises.readdir(file, { withFileTypes: true });
          const base = url.endsWith('/') ? url : url + '/';
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(`<!doctype html><meta charset="utf-8"><title>${base}</title><body style="font-family:system-ui;padding:24px;background:#0c0d10;color:#e6e8ee"><h2>📁 ${base}</h2><ul style="line-height:1.9">${items.map((d) => `<li><a style="color:#3b82f6" href="${encodeURI(base + d.name)}${d.isDirectory() ? '/' : ''}">${d.name}${d.isDirectory() ? '/' : ''}</a></li>`).join('')}</ul>${RELOAD_SCRIPT}</body>`);
        }
      }
      const ext = path.extname(file).toLowerCase();
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      if (ext === '.html' || ext === '.htm') {
        let html = await fs.promises.readFile(file, 'utf8');
        const i = html.toLowerCase().lastIndexOf('</body>');
        html = i >= 0 ? html.slice(0, i) + RELOAD_SCRIPT + html.slice(i) : html + RELOAD_SCRIPT;
        return res.end(html);
      }
      res.setHeader('Content-Length', st.size);
      fs.createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2 style="font-family:system-ui">404 — fayl topilmadi</h2>' + RELOAD_SCRIPT);
    }
  });
  const port = await new Promise((resolve, reject) => {
    let p = 5500;
    server.on('error', (err) => { if (err.code === 'EADDRINUSE' && p < 5600) { p++; server.listen(p, '127.0.0.1'); } else reject(err); });
    server.listen(p, '127.0.0.1', () => resolve(p));
  });
  live = { server, root, port, clients, watcher: null, timer: null };
  try {
    live.watcher = fs.watch(root, { recursive: process.platform !== 'linux' }, (_ev, f) => {
      if (f && /node_modules|\.git/.test(String(f))) return;
      notifyLiveReload();
    });
  } catch {}
  return { port };
});
ipcMain.handle('live:stop', () => { stopLiveServer(); return true; });

process.on('uncaughtException', (e) => console.error('Xato:', e));
