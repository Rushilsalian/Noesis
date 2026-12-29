/**
 * Game model for the Lineage mode. Mirrors the shape of `lineage.json` (graph schema v1) closely
 * enough to teach it: node kinds, edge kinds, parse status and per-module business rules.
 *
 * Edge direction is *dependency* direction: `from` is upstream, `to` depends on it.
 *   reads       table/view  -> module that reads it
 *   writes      module      -> table it writes
 *   calls       callee      -> caller (the caller breaks if the callee changes)
 *   fk          parent      -> child table
 *   references  object      -> dependent (catalog-only edge, e.g. for encrypted modules)
 */
export type NodeKind = 'table' | 'view' | 'procedure' | 'function' | 'external';
export type EdgeKind = 'reads' | 'writes' | 'calls' | 'fk' | 'references';
export type ParseStatus = 'ok' | 'partial' | 'failed';
export type RuleKind = 'filter' | 'join' | 'aggregation' | 'write';

export interface LineageRule {
  readonly kind: RuleKind;
  readonly text: string;
}

export interface LineageNode {
  readonly id: string;
  readonly kind: NodeKind;
  /** One-line plain-English description shown in the inspector. */
  readonly about: string;
  readonly parseStatus?: ParseStatus;
  readonly parseIssue?: string;
  readonly rules?: readonly LineageRule[];
  readonly rowCount?: number;
}

export interface LineageEdge {
  readonly from: string;
  readonly to: string;
  readonly kind: EdgeKind;
}

export interface SpillMission {
  /** Where the bad deploy lands. */
  readonly source: string;
  readonly brief: string;
  /** Extra shields over the minimum cut. */
  readonly slack: number;
}

export interface HuntMission {
  /** The report that looks wrong; the detective starts here. */
  readonly start: string;
  readonly culprit: string;
  readonly brief: string;
  /** The KPI on the broken dashboard and how healthy it looks now. */
  readonly kpi: string;
  readonly brokenPct: number;
  /** The faulty rule with a ___ gap, the chips to fill it, and the right chip. */
  readonly rule: {
    readonly template: string;
    readonly options: readonly string[];
    readonly correct: string;
    /** Why each other option does not fix the incident. */
    readonly reasons: Readonly<Record<string, string>>;
  };
  readonly win: string;
}

export interface LineageIntel {
  readonly fog: string;
  readonly spill: string;
  readonly hunt: string;
}

export interface LineageDataset {
  readonly slug: string;
  readonly name: string;
  readonly industry: string;
  readonly difficulty: 'Easy' | 'Medium' | 'Hard';
  readonly summary: string;
  /** What hurts today, without Lineage. */
  readonly pains: readonly string[];
  readonly database: string;
  readonly schemas: readonly string[];
  readonly nodes: readonly LineageNode[];
  readonly edges: readonly LineageEdge[];
  readonly spill: SpillMission;
  readonly hunt: HuntMission;
  readonly intel: LineageIntel;
}
