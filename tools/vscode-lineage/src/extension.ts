import { execFile } from 'node:child_process';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { buildScanInvocation, DEFAULT_COMMAND, displayInvocation } from './cli';
import type { GraphIndex } from './graph';
import { columnsOf, summarise, summaryText } from './impact';
import { matchDocument, nodeAtLine, QUALIFIED_NAME_PATTERN, resolveName, splitQualifiedName, type DocumentNode } from './match';
import { CONFIG, GraphStore, workspaceRoot, type StoreState } from './store';
import { ImpactTree } from './tree';
import { buildViewerHtml } from './viewer-html';

const SQL_SELECTOR: vscode.DocumentSelector = [{ language: 'sql' }, { pattern: '**/*.sql' }];
const SCAN_TIMEOUT_MS = 5 * 60 * 1000;

function cfg<T>(key: string, fallback: T): T {
  return vscode.workspace.getConfiguration(CONFIG).get<T>(key, fallback);
}

function pathCandidates(doc: vscode.TextDocument): string[] {
  const rel = vscode.workspace.asRelativePath(doc.uri, false);
  const root = workspaceRoot();
  const sourceFolder = cfg('scan.sourceFolder', '.');
  const out = [rel, doc.uri.fsPath];
  // `source.file` is relative to the scanned folder, which may be below the workspace root.
  if (root && sourceFolder !== '.' && sourceFolder !== '') {
    const folderAbs = path.resolve(root.uri.fsPath, sourceFolder);
    const relToFolder = path.relative(folderAbs, doc.uri.fsPath);
    if (!relToFolder.startsWith('..') && !path.isAbsolute(relToFolder)) out.push(relToFolder);
  }
  return out;
}

function mdEscape(text: string): string {
  return text.replace(/[\\`*_{}[\]()#+\-.!|<>~]/g, (c) => `\\${c}`);
}

class DocumentMatches {
  private cache = new Map<string, { version: number; index: GraphIndex; entries: DocumentNode[] }>();

  get(index: GraphIndex | undefined, doc: vscode.TextDocument): DocumentNode[] {
    if (!index) return [];
    const key = doc.uri.toString();
    const hit = this.cache.get(key);
    if (hit && hit.version === doc.version && hit.index === index) return hit.entries;
    const entries = matchDocument(index, { text: doc.getText(), pathCandidates: pathCandidates(doc) });
    this.cache.set(key, { version: doc.version, index, entries });
    return entries;
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('Noesis Lineage');
  const store = new GraphStore(log);
  const tree = new ImpactTree();
  const matches = new DocumentMatches();
  const lensEmitter = new vscode.EventEmitter<void>();
  const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  statusItem.command = 'noesisLineage.showImpact';
  let viewerPanel: vscode.WebviewPanel | undefined;
  let scanning = false;

  const index = (): GraphIndex | undefined => (store.state.kind === 'ready' ? store.state.index : undefined);
  const maxDepth = (): number => Math.max(1, Math.min(32, Math.floor(cfg('impact.maxDepth', 8))));
  const activeSql = (): vscode.TextEditor | undefined => {
    const editor = vscode.window.activeTextEditor;
    return editor && vscode.languages.match(SQL_SELECTOR, editor.document) > 0 ? editor : undefined;
  };

  const setContext = (value: string): void => {
    void vscode.commands.executeCommand('setContext', 'noesisLineage.state', value);
  };

  /** Recomputes the focused object (tree, status bar, context key) from the active editor and cursor. */
  const refreshFocus = (): void => {
    const state: StoreState = store.state;
    const idx = index();
    const editor = activeSql();
    let focus: DocumentNode | undefined;
    if (idx && editor) focus = nodeAtLine(matches.get(idx, editor.document), editor.selection.active.line);
    // Keep showing the last object when focus moves to a non-SQL editor.
    const focusId = focus?.node.id ?? (editor ? undefined : tree.focusId);
    tree.set(idx, focusId && idx?.byId.has(focusId) ? focusId : undefined, maxDepth());
    setContext(state.kind === 'ready' ? (tree.focusId ? 'ready' : 'noMatch') : state.kind);

    if (idx && focus && cfg('statusBar.enabled', true)) {
      const s = summarise(idx, focus.node.id, maxDepth());
      statusItem.text = `$(type-hierarchy) ${focus.node.name}: impacts ${s.downstream}`;
      statusItem.tooltip = `${focus.node.id}\n${summaryText(focus.node.type, s)}\nClick to show the impact tree.`;
      statusItem.show();
    } else {
      statusItem.hide();
    }
  };

  const onStore = (): void => {
    lensEmitter.fire();
    refreshFocus();
  };

  context.subscriptions.push(
    log,
    store,
    tree,
    statusItem,
    lensEmitter,
    store.onDidChange(onStore),
    vscode.window.registerTreeDataProvider('noesisLineage.impact', tree),
    vscode.window.onDidChangeActiveTextEditor(refreshFocus),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (e.textEditor === vscode.window.activeTextEditor) refreshFocus();
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document === vscode.window.activeTextEditor?.document) {
        lensEmitter.fire();
        refreshFocus();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(`${CONFIG}.graphPath`)) store.restart();
      else if (e.affectsConfiguration(CONFIG)) onStore();
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => lensEmitter.fire()),
  );

  // CodeLens above each CREATE/ALTER that resolves to a graph object.
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider(SQL_SELECTOR, {
      onDidChangeCodeLenses: lensEmitter.event,
      provideCodeLenses(doc) {
        const idx = index();
        if (!idx || !cfg('codeLens.enabled', true)) return [];
        return matches.get(idx, doc).map((entry) => {
          const s = summarise(idx, entry.node.id, maxDepth());
          return new vscode.CodeLens(new vscode.Range(entry.line, 0, entry.line, 0), {
            title: summaryText(entry.node.type, s),
            tooltip: 'Show the impact of this object',
            command: 'noesisLineage.showImpact',
            arguments: [entry.node.id],
          });
        });
      },
    }),
    vscode.languages.registerHoverProvider(SQL_SELECTOR, {
      provideHover(doc, position) {
        const idx = index();
        if (!idx) return undefined;
        const range = doc.getWordRangeAtPosition(position, QUALIFIED_NAME_PATTERN);
        if (!range) return undefined;
        const parts = splitQualifiedName(doc.getText(range));
        const node = parts ? resolveName(idx, parts) : undefined;
        if (!node) return undefined;
        const s = summarise(idx, node.id, maxDepth());
        const list = (ids: string[]): string =>
          ids.length === 0
            ? 'none'
            : ids
                .slice(0, 8)
                .map((id) => `\`${(idx.byId.get(id)?.name ?? id).replaceAll('`', "'")}\``)
                .join(', ') + (ids.length > 8 ? `, and ${ids.length - 8} more` : '');
        const md = new vscode.MarkdownString(undefined, false);
        md.appendMarkdown(`**${mdEscape(node.name)}** · ${node.type} in \`${node.schema.replaceAll('`', "'")}\`\n\n`);
        if (node.type === 'view' || node.type === 'procedure' || node.type === 'function') {
          md.appendMarkdown(`Reads: ${list(s.reads)}\n\nWrites: ${list(s.writes)}\n\n`);
        }
        md.appendMarkdown(`Readers: ${list(s.readers)}\n\nWriters: ${list(s.writers)}\n\nImpacts ${s.downstream} downstream, depends on ${s.upstream} upstream.`);
        return new vscode.Hover(md, range);
      },
    }),
  );

  const locateSource = async (file: string): Promise<vscode.Uri | undefined> => {
    const root = workspaceRoot();
    if (!root) return undefined;
    const folder = cfg('scan.sourceFolder', '.');
    const tries = [path.resolve(root.uri.fsPath, folder, file), path.resolve(root.uri.fsPath, file)];
    for (const t of tries) {
      const uri = vscode.Uri.file(t);
      try {
        await vscode.workspace.fs.stat(uri);
        return uri;
      } catch {
        // try the next location
      }
    }
    return undefined;
  };

  const openNode = async (id: string): Promise<void> => {
    const node = index()?.byId.get(id);
    if (!node?.source) {
      void vscode.window.showInformationMessage(`${node?.name ?? id} has no source file in lineage.json (it comes from a database catalog).`);
      return;
    }
    const uri = await locateSource(node.source.file);
    if (!uri) {
      void vscode.window.showWarningMessage(`Could not find ${node.source.file} in this workspace.`);
      return;
    }
    const pos = new vscode.Position(Math.max(0, node.source.line - 1), 0);
    await vscode.window.showTextDocument(uri, { selection: new vscode.Range(pos, pos) });
  };

  const runScan = async (): Promise<void> => {
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage('Trust this workspace to run the Noesis Lineage CLI.');
      return;
    }
    const root = workspaceRoot();
    if (!root || root.uri.scheme !== 'file') {
      void vscode.window.showWarningMessage('Open a local folder to run the Noesis Lineage CLI.');
      return;
    }
    if (scanning) return;
    const st = store.state;
    const output =
      st.kind === 'ready' || st.kind === 'error' ? st.uri.fsPath : path.resolve(root.uri.fsPath, cfg('graphPath', 'lineage.json') || 'lineage.json');
    const built = buildScanInvocation({
      command: cfg<unknown[]>('cli.command', [...DEFAULT_COMMAND]),
      workspaceRoot: root.uri.fsPath,
      sourceFolder: cfg('scan.sourceFolder', '.'),
      dialect: cfg('scan.dialect', 'tsql'),
      output,
    });
    if (!built.ok) {
      void vscode.window.showErrorMessage(built.error);
      return;
    }
    const { file, args } = built.invocation;
    scanning = true;
    log.appendLine(`$ ${displayInvocation(built.invocation)}`);
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Noesis Lineage: scanning .sql files' }, () =>
      new Promise<void>((resolve) => {
        execFile(file, args, { cwd: root.uri.fsPath, timeout: SCAN_TIMEOUT_MS, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
          scanning = false;
          if (stdout) log.appendLine(stdout.trimEnd());
          if (stderr) log.appendLine(stderr.trimEnd());
          if (err) {
            const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
            log.appendLine(`Failed: ${err.message}`);
            void vscode.window
              .showErrorMessage(
                missing
                  ? `Could not start "${file}". Install uv (https://docs.astral.sh/uv/) or change noesisLineage.cli.command.`
                  : 'The CLI failed. See the Noesis Lineage output.',
                'Show output',
              )
              .then((pick) => {
                if (pick) log.show();
              });
          } else {
            void store.reload();
          }
          resolve();
        });
      }),
    );
  };

  const openViewer = async (): Promise<void> => {
    const state = store.state;
    if (state.kind !== 'ready') {
      void vscode.window.showInformationMessage('There is no readable lineage.json to show yet.');
      return;
    }
    const mediaDir = vscode.Uri.joinPath(context.extensionUri, 'media');
    let viewerBytes: Uint8Array;
    let sha: string;
    try {
      viewerBytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(mediaDir, 'viewer.html'));
      sha = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(mediaDir, 'viewer.sha256')));
    } catch {
      void vscode.window.showErrorMessage('The bundled viewer is missing. Reinstall the extension.');
      return;
    }
    const built = buildViewerHtml(viewerBytes, sha, state.text);
    if (!built.ok) {
      void vscode.window.showErrorMessage(built.error);
      return;
    }
    if (viewerPanel) viewerPanel.dispose();
    // No local resource roots and no port mapping: the page can load nothing from disk or the network.
    viewerPanel = vscode.window.createWebviewPanel('noesisLineage.viewer', 'Lineage', vscode.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [],
      enableCommandUris: false,
    });
    viewerPanel.webview.html = built.html;
    viewerPanel.onDidDispose(() => {
      viewerPanel = undefined;
    });
  };

  const showImpact = async (id?: string): Promise<void> => {
    if (typeof id === 'string' && index()?.byId.has(id)) {
      tree.set(index(), id, maxDepth());
      setContext('ready');
    }
    await vscode.commands.executeCommand('noesisLineage.impact.focus');
  };

  const pickColumn = async (): Promise<void> => {
    const focus = tree.focusId;
    const idx = index();
    if (!idx || !focus) {
      void vscode.window.showInformationMessage('Open a .sql file for an object in lineage.json first.');
      return;
    }
    const columns = columnsOf(idx.graph, focus);
    if (columns.length === 0) {
      void vscode.window.showInformationMessage('lineage.json has no column information for this object.');
      return;
    }
    const clear = '(show object impact only)';
    const pick = await vscode.window.showQuickPick([clear, ...columns], { title: 'Column impact', placeHolder: 'Pick a column' });
    if (pick === undefined) return;
    tree.setColumn(pick === clear ? undefined : pick);
  };

  const selectGraph = async (): Promise<void> => {
    const root = workspaceRoot();
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Lineage graph': ['json'] },
      ...(root ? { defaultUri: root.uri } : {}),
      title: 'Choose lineage.json',
    });
    const uri = picked?.[0];
    if (!uri) return;
    const rel = root ? path.relative(root.uri.fsPath, uri.fsPath) : uri.fsPath;
    const value = rel.startsWith('..') || path.isAbsolute(rel) ? uri.fsPath : rel.replaceAll('\\', '/');
    await vscode.workspace.getConfiguration(CONFIG).update('graphPath', value, vscode.ConfigurationTarget.Workspace);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('noesisLineage.refresh', runScan),
    vscode.commands.registerCommand('noesisLineage.reload', () => store.reload()),
    vscode.commands.registerCommand('noesisLineage.selectGraph', selectGraph),
    vscode.commands.registerCommand('noesisLineage.showImpact', showImpact),
    vscode.commands.registerCommand('noesisLineage.pickColumn', pickColumn),
    vscode.commands.registerCommand('noesisLineage.openViewer', openViewer),
    vscode.commands.registerCommand('noesisLineage.openNode', openNode),
    vscode.commands.registerCommand('noesisLineage.showOutput', () => log.show()),
    // Opt-in: rebuild the graph when a .sql file is saved.
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (cfg('scan.rescanOnSave', false) && vscode.workspace.isTrusted && vscode.languages.match(SQL_SELECTOR, doc) > 0) void runScan();
    }),
    { dispose: () => viewerPanel?.dispose() },
  );

  setContext('loading');
  store.start();
  refreshFocus();
}

export function deactivate(): void {
  // Everything is disposed through context.subscriptions.
}
