import ELK from 'elkjs/lib/elk.bundled.js';
import { runElk } from './run-elk';
import type { WorkerRequest, WorkerResponse } from './types';

const elk = new ELK();

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, request } = event.data;
  runElk(elk, request).then(
    (result) => {
      const response: WorkerResponse = { id, ok: true, result };
      self.postMessage(response);
    },
    (error: unknown) => {
      const response: WorkerResponse = {
        id,
        ok: false,
        error: error instanceof Error ? error.message : 'Layout failed',
      };
      self.postMessage(response);
    },
  );
};
