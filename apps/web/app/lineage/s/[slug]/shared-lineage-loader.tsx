'use client';

import { useEffect, useState } from 'react';
import { LineageGraph } from '@noesis/shared';
import { ErrorState, LoadingState } from '@noesis/ui/layout/states';
import { LineageHeader } from '../../lineage-header';
import { SharedLineageView } from './shared-lineage-view';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; graph: LineageGraph };

/** Fetches the signed Storage URL, Zod-validates, then renders the shared view. */
export function SharedLineageLoader({ title, downloadUrl }: { title: string; downloadUrl: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(downloadUrl, { signal: controller.signal });
        if (!res.ok) {
          setState({
            status: 'error',
            message:
              res.status === 400 || res.status === 403
                ? 'This link has expired. Reload the page.'
                : 'Could not load this report.',
          });
          return;
        }
        const parsed = LineageGraph.safeParse(await res.json());
        if (!parsed.success) {
          setState({ status: 'error', message: 'This report is not a valid lineage file.' });
          return;
        }
        setState({ status: 'ready', graph: parsed.data });
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: 'Could not load this report.' });
        }
      }
    })();
    return () => controller.abort();
  }, [downloadUrl]);

  if (state.status === 'ready') return <SharedLineageView graph={state.graph} title={title} />;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <LineageHeader name={title} />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-3 px-6 py-10">
        {state.status === 'loading' ? (
          <LoadingState label="Loading report" rows={3} rowHeight={20} />
        ) : (
          <ErrorState title="This report cannot be shown">{state.message}</ErrorState>
        )}
      </main>
    </div>
  );
}
