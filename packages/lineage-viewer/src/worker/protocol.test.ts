import { describe, expect, it } from 'vitest';
import { makeGraph } from '../test-utils';
import { seedPositions } from '../overview/model';
import { handleJob, handleParse, isJobRequest, type JobReply, type WorkerDeps } from './protocol';

const deps: WorkerDeps = {
  runLayout: (request) =>
    Promise.resolve({ positions: Object.fromEntries(request.nodes.map((n) => [n.id, { x: 1, y: 2 }])), width: 3, height: 4 }),
};

function collect(): { replies: JobReply[]; post: (r: JobReply) => void } {
  const replies: JobReply[] = [];
  return { replies, post: (r) => replies.push(r) };
}

describe('worker message contracts', () => {
  it('recognises job requests and ignores anything else', async () => {
    expect(isJobRequest({ kind: 'parse', id: 1, source: '' })).toBe(true);
    expect(isJobRequest({ kind: 'layout', id: 'x' })).toBe(false);
    expect(isJobRequest({ id: 1, request: {} })).toBe(false);
    expect(isJobRequest(null)).toBe(false);
    const { replies, post } = collect();
    await handleJob({ hello: 'world' }, deps, post);
    expect(replies).toEqual([]);
  });

  it('parses a valid graph: progress in order, then the graph, hash and byte count', async () => {
    const graph = makeGraph({ tables: 3, procs: 2, schemas: 2 });
    const text = JSON.stringify(graph);
    const { replies, post } = collect();
    await handleParse(7, text, post);
    expect(replies.map((r) => (r.kind === 'progress' ? r.stage : r.kind))).toEqual(['reading', 'parsing', 'validating', 'parse']);
    expect(replies.every((r) => r.id === 7)).toBe(true);
    const done = replies.at(-1);
    expect(done).toMatchObject({ kind: 'parse', ok: true });
    if (done?.kind !== 'parse' || !done.ok) throw new Error('expected a parsed graph');
    expect(done.graph.nodes).toHaveLength(graph.nodes.length);
    expect(done.bytes).toBe(new TextEncoder().encode(text).byteLength);
    expect(done.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hashes the exact bytes (same text, same sha; different text, different sha)', async () => {
    const text = JSON.stringify(makeGraph({ tables: 2, procs: 0, schemas: 1 }));
    const run = async (source: string | Blob): Promise<string | null> => {
      const { replies, post } = collect();
      await handleParse(1, source, post);
      const last = replies.at(-1);
      return last?.kind === 'parse' && last.ok ? last.sha256 : null;
    };
    const a = await run(text);
    expect(await run(new Blob([text]))).toBe(a);
    expect(await run(`${text} `)).not.toBe(a);
  });

  it('reads a Blob and tolerates a UTF-8 byte order mark', async () => {
    const text = JSON.stringify(makeGraph({ tables: 2, procs: 0, schemas: 1 }));
    const { replies, post } = collect();
    await handleParse(1, new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), text]), post);
    expect(replies.at(-1)).toMatchObject({ kind: 'parse', ok: true });
  });

  it('reports invalid JSON, wrong versions and schema errors as readable messages', async () => {
    const run = async (text: string): Promise<string[]> => {
      const { replies, post } = collect();
      await handleParse(1, text, post);
      const last = replies.at(-1);
      return last?.kind === 'parse' && !last.ok ? last.errors : [];
    };
    expect((await run('{ nope'))[0]).toMatch(/not valid JSON/);
    expect((await run('{"schemaVersion":2}'))[0]).toMatch(/schema version 2/);
    expect((await run('{"schemaVersion":1}'))[0]).toMatch(/does not match/);
    expect((await run('[]'))[0]).toMatch(/top level/);
  });

  it('routes layout jobs and returns errors as data', async () => {
    const { replies, post } = collect();
    await handleJob({ kind: 'layout', id: 2, request: { nodes: [{ id: 'a', width: 1, height: 1 }], edges: [] } }, deps, post);
    expect(replies[0]).toEqual({ kind: 'layout', id: 2, ok: true, result: { positions: { a: { x: 1, y: 2 } }, width: 3, height: 4 } });
    const failing = collect();
    await handleJob({ kind: 'layout', id: 3, request: { nodes: [], edges: [] } }, { runLayout: () => Promise.reject(new Error('boom')) }, failing.post);
    expect(failing.replies[0]).toEqual({ kind: 'layout', id: 3, ok: false, error: 'boom' });
  });

  it('routes force jobs and transfers the result buffer', async () => {
    const posted: { reply: JobReply; transfer: Transferable[] | undefined }[] = [];
    await handleJob(
      { kind: 'force', id: 4, input: { nodeCount: 10, edges: Uint32Array.from([0, 1, 1, 2]), seed: seedPositions(10), iterations: 5 } },
      deps,
      (reply, transfer) => posted.push({ reply, transfer }),
    );
    const first = posted[0];
    expect(first?.reply).toMatchObject({ kind: 'force', id: 4, ok: true });
    if (first?.reply.kind !== 'force' || !first.reply.ok) throw new Error('expected positions');
    expect(first.reply.positions).toHaveLength(20);
    expect(first.transfer).toEqual([first.reply.positions.buffer]);
  });
});
