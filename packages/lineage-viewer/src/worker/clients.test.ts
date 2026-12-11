import { describe, expect, it, vi } from 'vitest';
import { makeGraph } from '../test-utils';
import { seedPositions } from '../overview/model';
import { ForceCancelled, createForceRunner, parseGraphInWorker } from './clients';
import { handleJob, type JobReply } from './protocol';

/** A worker that runs the real handlers in-process, replying asynchronously like a worker would. */
class InProcessWorker {
  onmessage: ((event: MessageEvent<JobReply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  postMessage(data: unknown): void {
    void handleJob(data, { runLayout: () => Promise.reject(new Error('no layout here')) }, (reply) => {
      queueMicrotask(() => {
        if (!this.terminated) this.onmessage?.({ data: reply } as MessageEvent<JobReply>);
      });
    });
  }
  terminate(): void {
    this.terminated = true;
  }
}

const asWorker = (w: InProcessWorker): Worker => w as unknown as Worker;
const text = JSON.stringify(makeGraph({ tables: 6, procs: 3, schemas: 2 }));

describe('parseGraphInWorker', () => {
  it('parses through the worker, reports stages in order and terminates it', async () => {
    const worker = new InProcessWorker();
    const stages: string[] = [];
    const result = await parseGraphInWorker(text, { createWorker: () => asWorker(worker), onProgress: (s) => stages.push(s) });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.graph.nodes).toHaveLength(9);
      expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(stages).toEqual(['reading', 'parsing', 'validating']);
    expect(worker.terminated).toBe(true);
  });

  it('returns readable errors for a bad file without rejecting', async () => {
    const result = await parseGraphInWorker('nope', { createWorker: () => asWorker(new InProcessWorker()) });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.errors[0]).toMatch(/not valid JSON/);
  });

  it('parses on the main thread when no worker can be created', async () => {
    const result = await parseGraphInWorker(new Blob([text]));
    expect(result.ok).toBe(true);
    const throwing = await parseGraphInWorker(text, {
      createWorker: () => {
        throw new Error('no workers here');
      },
    });
    expect(throwing.ok).toBe(true);
  });

  it('falls back to the main thread when the worker dies', async () => {
    const worker = new InProcessWorker();
    worker.postMessage = () => queueMicrotask(() => worker.onerror?.({ message: 'crash' } as ErrorEvent));
    const result = await parseGraphInWorker(text, { createWorker: () => asWorker(worker) });
    expect(result.ok).toBe(true);
    expect(worker.terminated).toBe(true);
  });

  it('rejects with AbortError and terminates the worker when cancelled', async () => {
    const worker = new InProcessWorker();
    worker.postMessage = () => undefined;
    const controller = new AbortController();
    const pending = parseGraphInWorker(text, { createWorker: () => asWorker(worker), signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
    await expect(parseGraphInWorker(text, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('main-thread fallback', () => {
  it('reports real UTF-8 bytes, not UTF-16 units', async () => {
    const graphText = JSON.stringify(makeGraph({ tables: 2, procs: 1, schemas: 1 }));
    const nonAscii = graphText.replace(/"name":"([^"]+)"/, '"name":"$1_héllo_₹_日本"');
    expect(nonAscii).not.toBe(graphText);
    const result = await parseGraphInWorker(nonAscii);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bytes).toBe(new TextEncoder().encode(nonAscii).length);
      expect(result.bytes).toBeGreaterThan(nonAscii.length);
    }
    const blob = new Blob([nonAscii]);
    const fromBlob = await parseGraphInWorker(blob);
    if (fromBlob.ok) expect(fromBlob.bytes).toBe(blob.size);
  });
});

describe('createForceRunner', () => {
  const input = { nodeCount: 12, edges: Uint32Array.from([0, 1, 1, 2, 2, 3]), seed: seedPositions(12), iterations: 5 };

  it('runs a job and creates the worker lazily', async () => {
    const created: InProcessWorker[] = [];
    const runner = createForceRunner(() => {
      const w = new InProcessWorker();
      created.push(w);
      return asWorker(w);
    });
    expect(created).toHaveLength(0);
    const positions = await runner.run(input);
    expect(positions).toHaveLength(24);
    expect(created).toHaveLength(1);
    runner.dispose();
    expect(created[0]?.terminated).toBe(true);
  });

  it('cancel rejects the running job and the next job gets a fresh worker', async () => {
    const created: InProcessWorker[] = [];
    const runner = createForceRunner(() => {
      const w = new InProcessWorker();
      created.push(w);
      return asWorker(w);
    });
    const first = vi.spyOn(InProcessWorker.prototype, 'postMessage').mockImplementationOnce(() => undefined);
    const stale = runner.run(input);
    runner.cancel();
    await expect(stale).rejects.toBeInstanceOf(ForceCancelled);
    first.mockRestore();
    expect(created[0]?.terminated).toBe(true);
    await expect(runner.run(input)).resolves.toHaveLength(24);
    expect(created).toHaveLength(2);
    runner.dispose();
  });

  it('replaces a worker that errored so the next run settles', async () => {
    const created: InProcessWorker[] = [];
    const runner = createForceRunner(() => {
      const w = new InProcessWorker();
      created.push(w);
      return asWorker(w);
    });
    const spy = vi.spyOn(InProcessWorker.prototype, 'postMessage').mockImplementationOnce(() => undefined);
    const failed = runner.run(input);
    created[0]?.onerror?.({ message: 'boom' } as ErrorEvent);
    await expect(failed).rejects.toThrow('boom');
    spy.mockRestore();
    expect(created[0]?.terminated).toBe(true);
    await expect(runner.run(input)).resolves.toHaveLength(24);
    expect(created).toHaveLength(2);
    runner.dispose();
  });
});
