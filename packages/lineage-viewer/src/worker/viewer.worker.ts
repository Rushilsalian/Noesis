import ELK from 'elkjs/lib/elk.bundled.js';
import { runElk } from '../layout/run-elk';
import { handleJob, type JobReply } from './protocol';

/** One worker for everything heavy: file parsing, ELK layout and ForceAtlas2. */
const elk = new ELK();
const scope = self as unknown as { postMessage(message: unknown, transfer?: Transferable[]): void };

self.onmessage = (event: MessageEvent<unknown>) => {
  void handleJob(event.data, { runLayout: (request) => runElk(elk, request) }, (reply: JobReply, transfer) => {
    scope.postMessage(reply, transfer);
  });
};
