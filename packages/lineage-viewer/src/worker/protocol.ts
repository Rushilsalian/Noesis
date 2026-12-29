import type { LineageGraph } from '@noesis/shared';
import type { LayoutRequest, LayoutResult } from '../layout/types';
import { computeForceLayout, type ForceLayoutInput } from '../overview/force-layout';
import { parseLineageJson, validateLineageData } from '../parse';

/**
 * Messages between the page and the viewer worker. The worker does three jobs: parse + validate a
 * graph file, run ELK layouts, and run ForceAtlas2 for the overview. The handlers here are plain
 * functions (the worker file only wires them to `postMessage`), so they run under test without a worker.
 */
export type ParseStage = 'reading' | 'parsing' | 'validating';

export type JobRequest =
  | { kind: 'layout'; id: number; request: LayoutRequest }
  | { kind: 'parse'; id: number; source: string | Blob }
  | { kind: 'force'; id: number; input: ForceLayoutInput };

export type JobReply =
  | { kind: 'layout'; id: number; ok: true; result: LayoutResult }
  | { kind: 'layout'; id: number; ok: false; error: string }
  | { kind: 'progress'; id: number; stage: ParseStage }
  | { kind: 'parse'; id: number; ok: true; graph: LineageGraph; sha256: string | null; bytes: number }
  | { kind: 'parse'; id: number; ok: false; errors: string[] }
  | { kind: 'force'; id: number; ok: true; positions: Float32Array }
  | { kind: 'force'; id: number; ok: false; error: string };

export type PostReply = (reply: JobReply, transfer?: Transferable[]) => void;

export interface WorkerDeps {
  runLayout(request: LayoutRequest): Promise<LayoutResult>;
}

export function isJobRequest(value: unknown): value is JobRequest {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { kind?: unknown; id?: unknown };
  return (v.kind === 'layout' || v.kind === 'parse' || v.kind === 'force') && typeof v.id === 'number';
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string | null> {
  const subtle = typeof crypto === 'undefined' ? undefined : crypto.subtle;
  if (!subtle) return null;
  try {
    const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
    return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

/** Text and hash. The bytes are released before parsing: a large graph needs the memory. */
async function readSource(source: string | Blob): Promise<{ text: string; sha256: string | null; byteLength: number }> {
  const bytes = typeof source === 'string' ? new TextEncoder().encode(source).buffer : await source.arrayBuffer();
  const sha256 = await sha256Hex(bytes);
  // TextDecoder drops a UTF-8 byte order mark, which JSON.parse would reject.
  const text = typeof source === 'string' ? source.replace(/^\uFEFF/, '') : new TextDecoder('utf-8').decode(bytes);
  return { text, sha256, byteLength: bytes.byteLength };
}

/** Reads, hashes, JSON-parses and Zod-validates a graph file, reporting each stage. Never throws. */
export async function handleParse(
  id: number,
  source: string | Blob,
  post: PostReply,
): Promise<void> {
  try {
    post({ kind: 'progress', id, stage: 'reading' });
    const { text, sha256, byteLength } = await readSource(source);
    post({ kind: 'progress', id, stage: 'parsing' });
    const json = parseLineageJson(text);
    if (!json.ok) {
      post({ kind: 'parse', id, ok: false, errors: json.errors });
      return;
    }
    post({ kind: 'progress', id, stage: 'validating' });
    const outcome = validateLineageData(json.data);
    post(
      outcome.ok
        ? { kind: 'parse', id, ok: true, graph: outcome.graph, sha256, bytes: byteLength }
        : { kind: 'parse', id, ok: false, errors: outcome.errors },
    );
  } catch (error) {
    const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
    post({ kind: 'parse', id, ok: false, errors: [`The file could not be read${detail}.`] });
  }
}

export function handleForce(id: number, input: ForceLayoutInput, post: PostReply): void {
  try {
    const positions = computeForceLayout(input);
    post({ kind: 'force', id, ok: true, positions }, [positions.buffer]);
  } catch (error) {
    post({ kind: 'force', id, ok: false, error: error instanceof Error ? error.message : 'Force layout failed' });
  }
}

export async function handleLayout(
  id: number,
  request: LayoutRequest,
  deps: WorkerDeps,
  post: PostReply,
): Promise<void> {
  try {
    post({ kind: 'layout', id, ok: true, result: await deps.runLayout(request) });
  } catch (error) {
    post({ kind: 'layout', id, ok: false, error: error instanceof Error ? error.message : 'Layout failed' });
  }
}

/** Routes one request to its handler. Unknown messages are ignored. */
export async function handleJob(data: unknown, deps: WorkerDeps, post: PostReply): Promise<void> {
  if (!isJobRequest(data)) return;
  switch (data.kind) {
    case 'layout':
      await handleLayout(data.id, data.request, deps, post);
      return;
    case 'parse':
      await handleParse(data.id, data.source, post);
      return;
    case 'force':
      handleForce(data.id, data.input, post);
      return;
  }
}
