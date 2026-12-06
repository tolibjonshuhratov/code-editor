// Renderer bilan main o'rtasidagi xavfsiz ko'prik
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (ch, cb) => ipcRenderer.on(ch, (_e, ...a) => cb(...a));

contextBridge.exposeInMainWorld('api', {
  info: () => ipcRenderer.invoke('app:info'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  iconTheme: () => ipcRenderer.invoke('icons:theme'),
  checkTool: (t) => ipcRenderer.invoke('tools:check', t),

  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),
  openFileDialog: () => ipcRenderer.invoke('dialog:openFile'),
  saveAsDialog: (p) => ipcRenderer.invoke('dialog:saveAs', p),
  confirm: (opts) => ipcRenderer.invoke('dialog:confirm', opts),

  stat: (p) => ipcRenderer.invoke('fs:stat', p),
  readDir: (p) => ipcRenderer.invoke('fs:readDir', p),
  readFile: (p) => ipcRenderer.invoke('fs:readFile', p),
  writeFile: (p, c) => ipcRenderer.invoke('fs:writeFile', p, c),
  createFile: (p) => ipcRenderer.invoke('fs:createFile', p),
  createFolder: (p) => ipcRenderer.invoke('fs:createFolder', p),
  rename: (a, b) => ipcRenderer.invoke('fs:rename', a, b),
  remove: (p) => ipcRenderer.invoke('fs:delete', p),
  listFiles: (root) => ipcRenderer.invoke('fs:listFiles', root),
  reveal: (p) => ipcRenderer.invoke('shell:reveal', p),
  openExternal: (u) => ipcRenderer.invoke('shell:openExternal', u),
  pathForFile: (f) => { try { return webUtils.getPathForFile(f); } catch { return null; } },
  watch: (root, dirs) => ipcRenderer.send('fs:watch', root, dirs),
  onFsChanged: (cb) => on('fs:changed', cb),

  search: (root, q, o) => ipcRenderer.invoke('search:run', root, q, o),
  replaceAll: (paths, q, r, o) => ipcRenderer.invoke('search:replace', paths, q, r, o),
  git: (cwd, args) => ipcRenderer.invoke('git:run', cwd, args),
  pkgList: (mgr, root) => ipcRenderer.invoke('pkg:list', mgr, root),

  ptyCreate: (opts) => ipcRenderer.invoke('pty:create', opts),
  ptyWrite: (id, d) => ipcRenderer.send('pty:write', id, d),
  ptyResize: (id, c, r) => ipcRenderer.send('pty:resize', id, c, r),
  ptyKill: (id) => ipcRenderer.send('pty:kill', id),
  onPtyData: (cb) => on('pty:data', cb),
  onPtyExit: (cb) => on('pty:exit', cb),

  lspStart: (lang, root) => ipcRenderer.invoke('lsp:start', lang, root),
  lspSend: (lang, msg) => ipcRenderer.send('lsp:send', lang, msg),
  lspStop: (lang) => ipcRenderer.send('lsp:stop', lang),
  onLspMessage: (cb) => on('lsp:message', cb),
  onLspExit: (cb) => on('lsp:exit', cb),

  liveStart: (root) => ipcRenderer.invoke('live:start', root),
  liveStop: () => ipcRenderer.invoke('live:stop'),

  setZoom: (l) => ipcRenderer.send('zoom', l),
  setTitleBarColors: (c) => ipcRenderer.send('titlebar', c),
  toggleDevTools: () => ipcRenderer.send('devtools'),
  onOpenPath: (cb) => on('app:openPath', cb),
  onBeforeClose: (cb) => on('app:beforeClose', cb),
  closeConfirmed: () => ipcRenderer.send('app:closeConfirmed'),
});
