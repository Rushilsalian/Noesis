'use client';

import { useEffect, useState } from 'react';
import type { LineageGraph } from '@noesis/shared';
import { parseGraphFile, type ParseStage } from '@noesis/lineage-viewer';
import { ErrorState, LoadingState } from '@noesis/ui/layout/states';
import { LineageHeader } from '../../lineage-header';
import { SharedLineageView } from './shared-lineage-view';

type State =
  | { status: 'loading'; label: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; graph: LineageGraph; sha256: string | null };

const STAGE_LABEL: Record<ParseStage, string> = {
  reading: 'Reading report',
  parsing: 'Parsing report',
  validating: 'Checking report',
};

/** Fetches the signed Storage URL, then a worker parses and Zod-validates it before the shared view renders. */
export function SharedLineageLoader({ title, downloadUrl }: { title: string; downloadUrl: string }) {
  const [state, setState] = useState<State>({ status: 'loading', label: 'Loading report' });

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
        const body = await res.blob();
        const parsed = await parseGraphFile(body, {
          signal: controller.signal,
          onProgress: (stage) => setState({ status: 'loading', label: STAGE_LABEL[stage] }),
        });
        if (!parsed.ok) {
          setState({ status: 'error', message: 'This report is not a valid lineage file.' });
          return;
        }
        setState({ status: 'ready', graph: parsed.graph, sha256: parsed.sha256 });
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: 'Could not load this report.' });
        }
      }
    })();
    return () => controller.abort();
  }, [downloadUrl]);

  if (state.status === 'ready') return <SharedLineageView graph={state.graph} title={title} sha256={state.sha256} />;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <LineageHeader name={title} />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-3 px-6 py-10">
        {state.status === 'loading' ? (
          <LoadingState label={state.label} rows={3} rowHeight={20} />
        ) : (
          <ErrorState title="This report cannot be shown">{state.message}</ErrorState>
        )}
      </main>
    </div>
  );
}
