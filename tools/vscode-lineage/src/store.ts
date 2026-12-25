import * as path from 'node:path';
import * as vscode from 'vscode';
import { loadGraph, MAX_GRAPH_BYTES, type GraphIndex } from './graph';

export type StoreState =
  | { kind: 'loading' }
  | { kind: 'noGraph' }
  | { kind: 'error'; message: string; uri: vscode.Uri }
  | { kind: 'ready'; index: GraphIndex; uri: vscode.Uri; text: string };

export const CONFIG = 'noesisLineage';

export function workspaceRoot(): vscode.WorkspaceFolder | undefined {
  return vscode.workspace.workspaceFolders?.[0];
}

/** Finds, reads and watches lineage.json. Reading is always allowed; it never runs anything. */
export class GraphStore implements vscode.Disposable {
  private current: StoreState = { kind: 'loading' };
  private readonly emitter = new vscode.EventEmitter<StoreState>();
  private watchers: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private generation = 0;
  readonly onDidChange = this.emitter.event;

  constructor(private readonly log: vscode.OutputChannel) {}

  get state(): StoreState {
    return this.current;
  }

  start(): void {
    this.watch();
    void this.reload();
  }

  /** Re-creates the watchers and reads the file again (after a settings change). */
  restart(): void {
    this.watch();
    void this.reload();
  }

  private configuredUri(): vscode.Uri | undefined {
    const root = workspaceRoot();
    if (!root) return undefined;
    const configured = vscode.workspace.getConfiguration(CONFIG).get<string>('graphPath', 'lineage.json').trim();
    const rel = configured === '' ? 'lineage.json' : configured;
    return path.isAbsolute(rel) ? vscode.Uri.file(rel) : vscode.Uri.joinPath(root.uri, rel);
  }

  private watch(): void {
    for (const w of this.watchers) w.dispose();
    this.watchers = [];
    const onEvent = (): void => this.schedule();
    const watchPattern = (pattern: vscode.GlobPattern): void => {
      const w = vscode.workspace.createFileSystemWatcher(pattern);
      this.watchers.push(w, w.onDidChange(onEvent), w.onDidCreate(onEvent), w.onDidDelete(onEvent));
    };
    const uri = this.configuredUri();
    if (uri) watchPattern(new vscode.RelativePattern(vscode.Uri.file(path.dirname(uri.fsPath)), path.basename(uri.fsPath)));
    const root = workspaceRoot();
    if (root) watchPattern(new vscode.RelativePattern(root, '**/lineage.json'));
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.reload(), 250);
  }

  private async exists(uri: vscode.Uri): Promise<vscode.FileStat | undefined> {
    try {
      return await vscode.workspace.fs.stat(uri);
    } catch {
      return undefined;
    }
  }

  private async locate(): Promise<vscode.Uri | undefined> {
    const configured = this.configuredUri();
    if (configured && (await this.exists(configured))) return configured;
    const found = await vscode.workspace.findFiles('**/lineage.json', '**/node_modules/**', 10);
    if (found.length === 0) return undefined;
    return found.sort((a, b) => a.fsPath.length - b.fsPath.length)[0];
  }

  async reload(): Promise<void> {
    const generation = ++this.generation;
    const publish = (state: StoreState): void => {
      if (generation !== this.generation) return;
      this.current = state;
      this.emitter.fire(state);
    };
    if (this.current.kind !== 'ready') publish({ kind: 'loading' });
    const uri = await this.locate();
    if (!uri) return publish({ kind: 'noGraph' });
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.size > MAX_GRAPH_BYTES) {
        const limit = `${MAX_GRAPH_BYTES / 1024 / 1024} MiB`;
        this.log.appendLine(`${uri.fsPath}: larger than ${limit}, not loaded.`);
        return publish({ kind: 'error', message: `The file is larger than ${limit}.`, uri });
      }
      const bytes = await vscode.workspace.fs.readFile(uri);
      const text = new TextDecoder('utf-8').decode(bytes);
      const result = loadGraph(text);
      if (!result.ok) {
        this.log.appendLine(`${uri.fsPath}: ${result.error}`);
        return publish({ kind: 'error', message: result.error, uri });
      }
      this.log.appendLine(`Loaded ${uri.fsPath}: ${result.index.byId.size} objects.`);
      publish({ kind: 'ready', index: result.index, uri, text });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The file could not be read.';
      this.log.appendLine(`${uri.fsPath}: ${message}`);
      publish({ kind: 'error', message, uri });
    }
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    for (const w of this.watchers) w.dispose();
    this.emitter.dispose();
  }
}
