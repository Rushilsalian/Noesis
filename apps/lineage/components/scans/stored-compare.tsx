'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { CompareScansResponse, type LineageDiff, type LineageGraph } from '@noesis/shared';
import { dialectWarning, diffGraphs, parseGraphFile } from '@noesis/lineage-viewer';
import { ErrorState, LoadingState } from '@noesis/ui/layout/states';
import { call, describeError } from '../../lib/client/api';
import { DiffResults } from '../../app/compare/diff-results';

type State =
  | { status: 'loading'; label: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; a: LineageGraph; b: LineageGraph; diff: LineageDiff; warning: string | null };

async function load(url: string, signal: AbortSignal): Promise<LineageGraph> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('download');
  const parsed = await parseGraphFile(await res.blob(), { signal });
  if (!parsed.ok) throw new Error('invalid');
  return parsed.graph;
}

/**
 * Compare of two stored scans. The server checks the plan (`storedCompare`) and returns short-lived signed URLs; the
 * diff itself runs in the browser with the same code as the local Compare page.
 */
export function StoredCompare({ workspaceId, a, b }: { workspaceId: string; a: string; b: string }): ReactNode {
  const [state, setState] = useState<State>({ status: 'loading', label: 'Preparing the comparison' });

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const r = await call('/api/v1/lineage/scans/compare', {
        method: 'POST',
        body: { workspaceId, a, b },
        schema: CompareScansResponse,
        signal: controller.signal,
      });
      if (!r.ok) {
        setState({ status: 'error', message: describeError(r.error) });
        return;
      }
      const urlA = r.data.a.downloadUrl;
      const urlB = r.data.b.downloadUrl;
      if (!urlA || !urlB) {
        setState({ status: 'error', message: 'Both scans must be ready.' });
        return;
      }
      try {
        setState({ status: 'loading', label: 'Loading both scans' });
        const [ga, gb] = await Promise.all([load(urlA, controller.signal), load(urlB, controller.signal)]);
        setState({ status: 'loading', label: 'Comparing' });
        const diff = await diffGraphs(ga, gb);
        setState({ status: 'ready', a: ga, b: gb, diff, warning: dialectWarning(ga, gb) });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error', message: 'Could not load or compare these scans.' });
      }
    })();
    return () => controller.abort();
  }, [workspaceId, a, b]);

  if (state.status === 'loading') return <LoadingState label={state.label} rows={3} rowHeight={20} />;
  if (state.status === 'error') return <ErrorState title="This comparison cannot be shown">{state.message}</ErrorState>;
  return (
    <div className="space-y-4">
      {state.warning ? (
        <p role="note" className="text-small text-muted-foreground">
          {state.warning}
        </p>
      ) : null}
      <DiffResults a={state.a} b={state.b} diff={state.diff} />
    </div>
  );
}
