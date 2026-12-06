// Minimal LSP mijoz (Python uchun Pyright): autocomplete, hover, xatolar, go-to-definition, rename
window.UZ = window.UZ || {};

(function () {
  const servers = {}; // lang -> { ready, nextId, pending, docs, root, queue }
  const diagnostics = new Map(); // uri(lower fsPath) -> { uri, items }
  let monacoRef = null;

  const LSP_KIND = ['', 'Text', 'Method', 'Function', 'Constructor', 'Field', 'Variable', 'Class', 'Interface', 'Module', 'Property', 'Unit',
    'Value', 'Enum', 'Keyword', 'Snippet', 'Color', 'File', 'Reference', 'Folder', 'EnumMember', 'Constant', 'Struct', 'Event', 'Operator', 'TypeParameter'];

  const keyOf = (uri) => { try { return monacoRef.Uri.parse(uri).fsPath.toLowerCase(); } catch { return uri.toLowerCase(); } };
  const toRange = (r) => ({ startLineNumber: r.start.line + 1, startColumn: r.start.character + 1, endLineNumber: r.end.line + 1, endColumn: r.end.character + 1 });
  const toPos = (p) => ({ line: p.lineNumber - 1, character: p.column - 1 });
  const md = (c) => {
    if (!c) return [];
    if (typeof c === 'string') return [{ value: c }];
    if (Array.isArray(c)) return c.map((x) => (typeof x === 'string' ? { value: x } : { value: '```' + (x.language || '') + '\n' + x.value + '\n```' }));
    if (c.kind) return [{ value: c.value }];
    if (c.language) return [{ value: '```' + c.language + '\n' + c.value + '\n```' }];
    return [];
  };
  const findModel = (uri) => {
    const k = keyOf(uri);
    return monacoRef.editor.getModels().find((m) => m.uri.scheme === 'file' && m.uri.fsPath.toLowerCase() === k);
  };

  function send(lang, msg) { window.api.lspSend(lang, msg); }
  function request(lang, method, params) {
    const s = servers[lang];
    if (!s || !s.ready) return Promise.resolve(null);
    const id = s.nextId++;
    return new Promise((resolve) => {
      s.pending.set(id, resolve);
      send(lang, { jsonrpc: '2.0', id, method, params });
      setTimeout(() => { if (s.pending.has(id)) { s.pending.delete(id); resolve(null); } }, 15000);
    });
  }
  function notify(lang, method, params) { send(lang, { jsonrpc: '2.0', method, params }); }

  const pythonConfig = (section) => {
    if (section === 'python.analysis') return { typeCheckingMode: 'basic', autoSearchPaths: true, useLibraryCodeForTypes: true, diagnosticMode: 'openFilesOnly', autoImportCompletions: true };
    if (section === 'python') return { analysis: pythonConfig('python.analysis') };
    return null;
  };

  function onMessage(lang, msg) {
    const s = servers[lang];
    if (!s) return;
    if (msg.id !== undefined && msg.method) {
      // Serverdan so'rov
      let result = null;
      if (msg.method === 'workspace/configuration') result = (msg.params.items || []).map((it) => pythonConfig(it.section));
      else if (msg.method === 'workspace/workspaceFolders') result = s.root ? [{ uri: monacoRef.Uri.file(s.root).toString(), name: UZ.baseName(s.root) }] : null;
      send(lang, { jsonrpc: '2.0', id: msg.id, result });
      return;
    }
    if (msg.id !== undefined) {
      const cb = s.pending.get(msg.id);
      if (cb) { s.pending.delete(msg.id); cb(msg.error ? null : msg.result); }
      return;
    }
    if (msg.method === 'textDocument/publishDiagnostics') {
      const { uri, diagnostics: list } = msg.params;
      diagnostics.set(keyOf(uri), { uri, items: list });
      const model = findModel(uri);
      if (model) {
        const S = monacoRef.MarkerSeverity;
        monacoRef.editor.setModelMarkers(model, 'lsp', list.map((d) => ({
          ...toRange(d.range), message: d.message, source: d.source || lang, code: d.code ? String(d.code) : undefined,
          severity: d.severity === 1 ? S.Error : d.severity === 2 ? S.Warning : d.severity === 3 ? S.Info : S.Hint,
          tags: (d.tags || []).map((t) => (t === 1 ? monacoRef.MarkerTag.Unnecessary : monacoRef.MarkerTag.Deprecated)),
        })));
      }
    }
  }

  async function start(lang, root) {
    if (servers[lang] && servers[lang].root === root && servers[lang].alive) return;
    if (servers[lang]) stop(lang);
    const s = { ready: false, alive: true, nextId: 1, pending: new Map(), docs: new Map(), root, timers: new Map() };
    servers[lang] = s;
    try {
      const ok = await window.api.lspStart(lang, root || null);
      if (!ok) { s.alive = false; return; }
    } catch (e) { s.alive = false; console.warn('LSP start failed', e); return; }
    s.ready = true; // initialize so'rovi uchun vaqtincha
    const res = await request(lang, 'initialize', {
      processId: null,
      clientInfo: { name: 'Code' },
      rootUri: root ? monacoRef.Uri.file(root).toString() : null,
      workspaceFolders: root ? [{ uri: monacoRef.Uri.file(root).toString(), name: UZ.baseName(root) }] : null,
      capabilities: {
        textDocument: {
          synchronization: { didSave: true, dynamicRegistration: false },
          completion: { completionItem: { snippetSupport: true, documentationFormat: ['markdown', 'plaintext'], resolveSupport: { properties: ['documentation', 'detail'] }, labelDetailsSupport: true }, contextSupport: true },
          hover: { contentFormat: ['markdown', 'plaintext'] },
          signatureHelp: { signatureInformation: { documentationFormat: ['markdown', 'plaintext'], parameterInformation: { labelOffsetSupport: true }, activeParameterSupport: true } },
          definition: { linkSupport: true }, references: {}, documentHighlight: {}, rename: { prepareSupport: false },
          publishDiagnostics: { relatedInformation: false, tagSupport: { valueSet: [1, 2] } },
        },
        workspace: { configuration: true, workspaceFolders: true, didChangeConfiguration: { dynamicRegistration: true } },
        window: { workDoneProgress: false },
      },
    });
    if (!res) { s.ready = false; s.alive = false; return; }
    notify(lang, 'initialized', {});
    notify(lang, 'workspace/didChangeConfiguration', { settings: { python: pythonConfig('python') } });
    // Ochiq modellarni yuboramiz
    for (const m of monacoRef.editor.getModels()) if (m.getLanguageId() === lang && m.uri.scheme === 'file') didOpen(m);
  }

  function stop(lang) {
    const s = servers[lang];
    if (!s) return;
    s.ready = false; s.alive = false;
    window.api.lspStop(lang);
    for (const m of monacoRef.editor.getModels()) monacoRef.editor.setModelMarkers(m, 'lsp', []);
    delete servers[lang];
  }

  function didOpen(model) {
    const lang = model.getLanguageId();
    const s = servers[lang];
    if (!s || !s.ready || model.uri.scheme !== 'file') return;
    const uri = model.uri.toString();
    if (s.docs.has(uri)) return;
    s.docs.set(uri, 1);
    notify(lang, 'textDocument/didOpen', { textDocument: { uri, languageId: lang, version: 1, text: model.getValue() } });
  }
  function flush(model) {
    const lang = model.getLanguageId();
    const s = servers[lang];
    if (!s || !s.ready) return;
    const uri = model.uri.toString();
    const t = s.timers.get(uri);
    if (t) { clearTimeout(t); s.timers.delete(uri); }
    if (!s.docs.has(uri)) return didOpen(model);
    const v = s.docs.get(uri) + 1;
    s.docs.set(uri, v);
    notify(lang, 'textDocument/didChange', { textDocument: { uri, version: v }, contentChanges: [{ text: model.getValue() }] });
  }
  function didChange(model) {
    const s = servers[model.getLanguageId()];
    if (!s || !s.ready) return;
    const uri = model.uri.toString();
    clearTimeout(s.timers.get(uri));
    s.timers.set(uri, setTimeout(() => flush(model), 250));
  }
  function didSave(model) {
    const lang = model.getLanguageId();
    const s = servers[lang];
    if (!s || !s.ready) return;
    flush(model);
    notify(lang, 'textDocument/didSave', { textDocument: { uri: model.uri.toString() } });
  }
  function didClose(model) {
    const lang = model.getLanguageId();
    const s = servers[lang];
    if (!s || !s.ready) return;
    const uri = model.uri.toString();
    if (!s.docs.has(uri)) return;
    s.docs.delete(uri);
    notify(lang, 'textDocument/didClose', { textDocument: { uri } });
  }

  function registerProviders(monaco, lang) {
    const K = monaco.languages.CompletionItemKind;
    const isReady = () => servers[lang] && servers[lang].ready;
    const doc = (model) => ({ uri: model.uri.toString() });

    monaco.languages.registerCompletionItemProvider(lang, {
      triggerCharacters: ['.', '[', '"', '\'', ' '],
      async provideCompletionItems(model, position, ctx) {
        if (!isReady()) return { suggestions: [] };
        // Bo'sh joy faqat "import"/"from" dan keyin trigger bo'lsin
        if (ctx.triggerCharacter === ' ') {
          const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
          if (!/^\s*(from|import)\s+[\w.]*\s*$|^\s*from\s+[\w.]+\s+import\s+$/.test(line)) return { suggestions: [] };
        }
        flush(model);
        const res = await request(lang, 'textDocument/completion', {
          textDocument: doc(model), position: toPos(position),
          context: ctx.triggerCharacter ? { triggerKind: 2, triggerCharacter: ctx.triggerCharacter } : { triggerKind: 1 },
        });
        if (!res) return { suggestions: [] };
        const items = Array.isArray(res) ? res : res.items || [];
        const w = model.getWordUntilPosition(position);
        const defRange = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
        const nextChar = model.getLineContent(position.lineNumber).charAt(position.column - 1);
        const suggestions = items.slice(0, 1500).map((it) => {
          const kindName = LSP_KIND[it.kind] || 'Text';
          let insertText = it.insertText || it.label;
          let rules = it.insertTextFormat === 2 ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : 0;
          let range = defRange;
          if (it.textEdit) {
            insertText = it.textEdit.newText;
            range = it.textEdit.range ? toRange(it.textEdit.range) : { insert: toRange(it.textEdit.insert), replace: toRange(it.textEdit.replace) };
          }
          let command;
          if ((it.kind === 2 || it.kind === 3) && !insertText.includes('(') && nextChar !== '(' && !it.additionalTextEdits) {
            insertText = insertText.replace(/\$/g, '\\$') + '($0)';
            rules = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
            command = { id: 'editor.action.triggerParameterHints', title: '' };
          }
          return {
            label: it.labelDetails ? { label: it.label, detail: it.labelDetails.detail, description: it.labelDetails.description } : it.label,
            kind: K[kindName] !== undefined ? K[kindName] : K.Text,
            detail: it.detail, documentation: it.documentation ? md(it.documentation)[0] : undefined,
            insertText, insertTextRules: rules, range, sortText: it.sortText, filterText: it.filterText, preselect: it.preselect,
            additionalTextEdits: it.additionalTextEdits ? it.additionalTextEdits.map((e) => ({ range: toRange(e.range), text: e.newText })) : undefined,
            command, _lsp: it,
          };
        });
        return { suggestions, incomplete: !!res.isIncomplete };
      },
      async resolveCompletionItem(item) {
        if (!isReady() || !item._lsp) return item;
        const r = await request(lang, 'completionItem/resolve', item._lsp);
        if (r) {
          if (r.documentation) item.documentation = md(r.documentation)[0];
          if (r.detail) item.detail = r.detail;
        }
        return item;
      },
    });

    monaco.languages.registerHoverProvider(lang, {
      async provideHover(model, position) {
        if (!isReady()) return null;
        flush(model);
        const r = await request(lang, 'textDocument/hover', { textDocument: doc(model), position: toPos(position) });
        if (!r || !r.contents) return null;
        return { contents: md(r.contents), range: r.range ? toRange(r.range) : undefined };
      },
    });

    monaco.languages.registerSignatureHelpProvider(lang, {
      signatureHelpTriggerCharacters: ['(', ','], signatureHelpRetriggerCharacters: [')'],
      async provideSignatureHelp(model, position) {
        if (!isReady()) return null;
        flush(model);
        const r = await request(lang, 'textDocument/signatureHelp', { textDocument: doc(model), position: toPos(position) });
        if (!r || !r.signatures || !r.signatures.length) return null;
        return {
          value: {
            signatures: r.signatures.map((sg) => ({
              label: sg.label, documentation: sg.documentation ? md(sg.documentation)[0] : undefined,
              parameters: (sg.parameters || []).map((p) => ({ label: p.label, documentation: p.documentation ? md(p.documentation)[0] : undefined })),
              activeParameter: sg.activeParameter,
            })),
            activeSignature: r.activeSignature || 0, activeParameter: r.activeParameter || 0,
          },
          dispose() {},
        };
      },
    });

    monaco.languages.registerDefinitionProvider(lang, {
      async provideDefinition(model, position) {
        if (!isReady()) return null;
        flush(model);
        const r = await request(lang, 'textDocument/definition', { textDocument: doc(model), position: toPos(position) });
        if (!r) return null;
        const arr = Array.isArray(r) ? r : [r];
        for (const l of arr) { const u = monaco.Uri.parse(l.targetUri || l.uri); if (u.scheme === 'file' && !monaco.editor.getModel(u)) await UZ.editor.ensureModel(u.fsPath); }
        return arr.map((l) => ({ uri: monaco.Uri.parse(l.targetUri || l.uri), range: toRange(l.targetSelectionRange || l.range) }));
      },
    });

    monaco.languages.registerReferenceProvider(lang, {
      async provideReferences(model, position) {
        if (!isReady()) return null;
        flush(model);
        const r = await request(lang, 'textDocument/references', { textDocument: doc(model), position: toPos(position), context: { includeDeclaration: true } });
        return (r || []).map((l) => ({ uri: monaco.Uri.parse(l.uri), range: toRange(l.range) }));
      },
    });

    monaco.languages.registerDocumentHighlightProvider(lang, {
      async provideDocumentHighlights(model, position) {
        if (!isReady()) return null;
        const r = await request(lang, 'textDocument/documentHighlight', { textDocument: doc(model), position: toPos(position) });
        return (r || []).map((h) => ({ range: toRange(h.range), kind: (h.kind || 1) - 1 }));
      },
    });

    monaco.languages.registerRenameProvider(lang, {
      async provideRenameEdits(model, position, newName) {
        if (!isReady()) return null;
        flush(model);
        const r = await request(lang, 'textDocument/rename', { textDocument: doc(model), position: toPos(position), newName });
        if (!r) return null;
        const edits = [];
        const push = (uri, e) => edits.push({ resource: monaco.Uri.parse(uri), textEdit: { range: toRange(e.range), text: e.newText }, versionId: undefined });
        if (r.changes) for (const [uri, list] of Object.entries(r.changes)) list.forEach((e) => push(uri, e));
        if (r.documentChanges) for (const dc of r.documentChanges) (dc.edits || []).forEach((e) => push(dc.textDocument.uri, e));
        return { edits };
      },
    });
  }

  UZ.lsp = {
    init(monaco) {
      monacoRef = monaco;
      window.api.onLspMessage(onMessage);
      window.api.onLspExit((lang) => { if (servers[lang]) { servers[lang].ready = false; servers[lang].alive = false; } });
      registerProviders(monaco, 'python');
    },
    start, stop, didOpen, didChange, didSave, didClose,
    isReady: (lang) => !!(servers[lang] && servers[lang].ready),
    diagnostics,
  };
})();
