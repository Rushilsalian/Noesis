import * as vscode from 'vscode';
import type { LineageNode } from '@noesis/shared';
import type { GraphIndex } from './graph';
import { columnImpact, columnsOf, neighbours, reachable, type ColumnImpactDirection, type Direction } from './impact';

type Item =
  | { kind: 'group'; direction: Direction; count: number }
  | { kind: 'node'; id: string; direction: Direction; ancestors: readonly string[] }
  | { kind: 'columnGroup'; column: string }
  | { kind: 'column'; label: string; description: string; nodeId: string; tooltip: string };

const ICONS: Record<string, string> = {
  table: 'symbol-class',
  view: 'eye',
  procedure: 'symbol-method',
  function: 'symbol-function',
  external: 'link-external',
  script: 'file-code',
};

/** Impact tree: upstream and downstream groups for the focused object, plus an optional column group. */
export class ImpactTree implements vscode.TreeDataProvider<Item> {
  private readonly emitter = new vscode.EventEmitter<Item | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;
  private index: GraphIndex | undefined;
  private focus: string | undefined;
  private column: string | undefined;
  private maxDepth = 8;

  set(index: GraphIndex | undefined, focus: string | undefined, maxDepth: number): void {
    if (this.index !== index || this.focus !== focus) this.column = undefined;
    this.index = index;
    this.focus = focus;
    this.maxDepth = maxDepth;
    this.emitter.fire(undefined);
  }

  get focusId(): string | undefined {
    return this.focus;
  }

  get focusColumn(): string | undefined {
    return this.column;
  }

  setColumn(column: string | undefined): void {
    this.column = column;
    this.emitter.fire(undefined);
  }

  columns(): string[] {
    return this.index && this.focus ? columnsOf(this.index.graph, this.focus) : [];
  }

  private node(id: string): LineageNode | undefined {
    return this.index?.byId.get(id);
  }

  getChildren(element?: Item): Item[] {
    const index = this.index;
    const focus = this.focus;
    if (!index || !focus) return [];
    if (!element) {
      const items: Item[] = [
        { kind: 'group', direction: 'up', count: reachable(index, focus, 'up', this.maxDepth).size },
        { kind: 'group', direction: 'down', count: reachable(index, focus, 'down', this.maxDepth).size },
      ];
      if (this.column) items.push({ kind: 'columnGroup', column: this.column });
      return items;
    }
    if (element.kind === 'group') {
      return neighbours(index, focus, element.direction).map((n) => ({
        kind: 'node',
        id: n.id,
        direction: element.direction,
        ancestors: [focus],
      }));
    }
    if (element.kind === 'node') {
      if (element.ancestors.length >= this.maxDepth || element.ancestors.includes(element.id)) return [];
      const path = [...element.ancestors, element.id];
      return neighbours(index, element.id, element.direction)
        .filter((n) => !path.includes(n.id))
        .map((n) => ({ kind: 'node', id: n.id, direction: element.direction, ancestors: path }));
    }
    if (element.kind === 'columnGroup') return this.columnItems(index, focus, element.column);
    return [];
  }

  private columnItems(index: GraphIndex, nodeId: string, column: string): Item[] {
    const result = columnImpact(index.graph, nodeId, column, 'both' satisfies ColumnImpactDirection, this.maxDepth);
    return result.hops.map((hop) => {
      const arrow = hop.direction === 'down' ? 'feeds' : 'comes from';
      const to = this.node(hop.toNode)?.name ?? hop.toNode;
      return {
        kind: 'column',
        label: `${to}.${hop.toColumn}`,
        description: `${arrow} · ${hop.kind} · ${hop.depth} hop${hop.depth === 1 ? '' : 's'}`,
        nodeId: hop.toNode,
        tooltip: hop.expression ?? '',
      } satisfies Item;
    });
  }

  getTreeItem(element: Item): vscode.TreeItem {
    if (element.kind === 'group') {
      const label = element.direction === 'up' ? 'Upstream: what this depends on' : 'Downstream: what depends on this';
      const item = new vscode.TreeItem(
        label,
        element.count > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
      );
      item.description = element.count === 0 ? 'none' : String(element.count);
      item.iconPath = new vscode.ThemeIcon(element.direction === 'up' ? 'arrow-up' : 'arrow-down');
      return item;
    }
    if (element.kind === 'columnGroup') {
      const item = new vscode.TreeItem(`Column: ${element.column}`, vscode.TreeItemCollapsibleState.Expanded);
      item.iconPath = new vscode.ThemeIcon('symbol-field');
      return item;
    }
    if (element.kind === 'column') {
      const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.None);
      item.description = element.description;
      if (element.tooltip) item.tooltip = element.tooltip;
      item.command = { command: 'noesisLineage.openNode', title: 'Open source file', arguments: [element.nodeId] };
      return item;
    }
    const node = this.node(element.id);
    const hasMore = this.index
      ? neighbours(this.index, element.id, element.direction).some((n) => !element.ancestors.includes(n.id) && n.id !== element.id)
      : false;
    const expandable = hasMore && element.ancestors.length < this.maxDepth;
    const item = new vscode.TreeItem(
      node?.name ?? element.id,
      expandable ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
    );
    item.description = node ? `${node.schema} · ${node.type}${node.parseStatus && node.parseStatus !== 'ok' ? ` · parse ${node.parseStatus}` : ''}` : '';
    item.tooltip = element.id;
    item.iconPath = new vscode.ThemeIcon(ICONS[node?.type ?? ''] ?? 'symbol-misc');
    item.command = { command: 'noesisLineage.openNode', title: 'Open source file', arguments: [element.id] };
    return item;
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
