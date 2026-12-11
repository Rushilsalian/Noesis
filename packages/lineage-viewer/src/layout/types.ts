export interface LayoutNodeInput {
  id: string;
  width: number;
  height: number;
}

export interface LayoutEdgeInput {
  id: string;
  source: string;
  target: string;
}

export interface LayoutRequest {
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
  /** `layered` (default) follows edge direction; `rectpacking` packs boxes compactly and ignores edges. */
  algorithm?: 'layered' | 'rectpacking';
}

export interface LayoutResult {
  positions: Record<string, { x: number; y: number }>;
  width: number;
  height: number;
}

/** Layout runs off the main thread (Web Worker) in the app; tests use an in-process engine. */
export interface LayoutEngine {
  layout(request: LayoutRequest): Promise<LayoutResult>;
  dispose(): void;
  /**
   * Abandons layouts still in flight: their promises reject with LayoutCancelled and a busy worker is
   * replaced, so a superseded (possibly huge) layout cannot block the next request.
   */
  cancel(): void;
}

export class LayoutCancelled extends Error {
  constructor() {
    super('Layout cancelled');
    this.name = 'LayoutCancelled';
  }
}

export type WorkerRequest = { kind: 'layout'; id: number; request: LayoutRequest };
export type WorkerResponse =
  | { kind: 'layout'; id: number; ok: true; result: LayoutResult }
  | { kind: 'layout'; id: number; ok: false; error: string };
