'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FAIL_ON_MODES,
  dialectWarning,
  diffGraphs,
  downloadText,
  matchedConditions,
  toJson,
  type FailOnMode,
} from '@noesis/lineage-viewer';
import type { LineageDiff, LineageGraph } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Checkbox } from '@noesis/ui/components/checkbox';
import { AppBrandFooter } from '@noesis/ui/brand/app-brand';
import { EmptyState, ErrorState, LoadingState } from '@noesis/ui/layout/states';
import { StatTile } from '@noesis/ui/layout/stat-tile';
import { Check, Copy, Download, GitCompareArrows } from 'lucide-react';
import { LineageHeader } from '../lineage-header';
import { DiffResults } from './diff-results';
import { FileSlot, type SlotState } from './file-slot';
import { MergeSection } from './merge-section';
import { readGraphFile } from './read-file';

type Outcome =
  | { status: 'error'; a: LineageGraph; b: LineageGraph; message: string }
  | { status: 'ready'; a: LineageGraph; b: LineageGraph; diff: LineageDiff };

type DiffState = { status: 'idle' } | { status: 'working' } | Outcome;

const FAIL_ON_HELP: Record<FailOnMode, string> = {
  removed: 'any object was removed',
  'removed-dependents': 'something removed is still referenced',
  'parse-regressions': 'a module parses worse than before',
  any: 'anything at all differs',
};

function useSlot(): [SlotState, (file: File) => void] {
  const [state, setState] = useState<SlotState>({ status: 'empty' });
  const open = useCallback((file: File) => {
    setState({ status: 'reading', fileName: file.name });
    void readGraphFile(file).then((outcome) =>
      setState(
        outcome.ok
          ? { status: 'ready', fileName: file.name, graph: outcome.graph }
          : { status: 'error', fileName: file.name, errors: outcome.errors },
      ),
    );
  }, []);
  return [state, open];
}

function CliCommand({ modes }: { modes: readonly FailOnMode[] }) {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const command = `noesis-lineage diff a.json b.json${modes.map((m) => ` --fail-on ${m}`).join('')}`;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(command);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
    setTimeout(() => setCopied('idle'), 2500);
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-small text-muted-foreground">Run the same comparison in CI with the CLI:</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 basis-80 overflow-x-auto rounded-md border bg-muted px-3 py-1.5 font-mono text-small text-foreground">
          {command}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          {copied === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          Copy command
        </Button>
        <span role="status" className="text-caption text-muted-foreground">
          {copied === 'copied' ? 'Copied.' : copied === 'failed' ? 'Copy failed; select the text instead.' : ''}
        </span>
      </div>
    </div>
  );
}

function FailOnPicker({
  modes,
  onChange,
  exitCode,
  matched,
}: {
  modes: readonly FailOnMode[];
  onChange(next: FailOnMode[]): void;
  exitCode: 0 | 1;
  matched: readonly FailOnMode[];
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-mono text-caption uppercase tracking-wide text-muted-foreground">
        Fail the build when
      </legend>
      {FAIL_ON_MODES.map((mode) => {
        const id = `fail-on-${mode}`;
        return (
          <div key={mode} className="flex min-h-7 items-center gap-2">
            <Checkbox
              id={id}
              className="size-6 rounded-sm"
              checked={modes.includes(mode)}
              onCheckedChange={(checked) => onChange(checked === true ? [...modes, mode] : modes.filter((m) => m !== mode))}
            />
            <label htmlFor={id} className="cursor-pointer text-small text-foreground">
              <span className="font-mono">{mode}</span>
              <span className="text-muted-foreground">: {FAIL_ON_HELP[mode]}</span>
            </label>
          </div>
        );
      })}
      <p role="status" className="mt-1 text-small text-foreground">
        {modes.length === 0
          ? 'No --fail-on mode selected: the CLI would exit 0.'
          : exitCode === 1
            ? `The CLI would exit 1 (matched: ${matched.join(', ')}).`
            : 'The CLI would exit 0 (no selected condition matched).'}
      </p>
    </fieldset>
  );
}

/** /compare: two local lineage files in, a diff out. Parsing, diffing and merging all run in this tab. */
export function CompareClient() {
  const [slotA, openA] = useSlot();
  const [slotB, openB] = useSlot();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [modes, setModes] = useState<FailOnMode[]>(['removed-dependents']);

  const graphA = slotA.status === 'ready' ? slotA.graph : null;
  const graphB = slotB.status === 'ready' ? slotB.graph : null;

  useEffect(() => {
    if (graphA === null || graphB === null) return;
    let cancelled = false;
    diffGraphs(graphA, graphB).then(
      (diff) => {
        if (!cancelled) setOutcome({ status: 'ready', a: graphA, b: graphB, diff });
      },
      (error: unknown) => {
        if (!cancelled) {
          setOutcome({
            status: 'error',
            a: graphA,
            b: graphB,
            message: error instanceof Error ? error.message : 'The comparison failed.',
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [graphA, graphB]);

  // An outcome only counts while it belongs to the two files currently loaded.
  const diffState: DiffState =
    graphA === null || graphB === null
      ? { status: 'idle' }
      : outcome !== null && outcome.a === graphA && outcome.b === graphB
        ? outcome
        : { status: 'working' };

  const ready = diffState.status === 'ready' ? diffState : null;
  const matched = ready ? matchedConditions(ready.diff, ready.a, ready.b, modes) : [];
  const warning = ready ? dialectWarning(ready.a, ready.b) : null;
  const s = ready?.diff.summary;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <LineageHeader current="compare" name="Compare" note="Runs in your browser; nothing is uploaded." />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div>
          <h2 className="text-h2 text-foreground">Compare two lineage files</h2>
          <p className="mt-2 max-w-3xl text-muted-foreground">
            Pick the <code className="rounded-sm bg-muted px-1 font-mono text-small">lineage.json</code> from before (A)
            and after (B). You get the added, removed and changed objects, and what still depends on something that
            went away. Both files are read in this tab and never leave your machine.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FileSlot title="A: before" hint="The base scan, for example from main." state={slotA} onFile={openA} />
          <FileSlot title="B: after" hint="The head scan, for example from your branch." state={slotB} onFile={openB} />
        </div>

        {diffState.status === 'idle' ? (
          <EmptyState icon={GitCompareArrows} title="Choose both files to compare">
            The differences appear here as soon as A and B are loaded.
          </EmptyState>
        ) : diffState.status === 'working' ? (
          <LoadingState label="Comparing the two files" rows={4} rowHeight={48} />
        ) : diffState.status === 'error' ? (
          <ErrorState title="The comparison failed" className="items-start text-left">
            {diffState.message}
          </ErrorState>
        ) : (
          <>
            {warning ? (
              <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-small text-foreground">
                {warning.replace(/^warning: /, 'Note: ')}
              </p>
            ) : null}

            {s ? (
              <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <StatTile label="Nodes" value={`+${s.nodesAdded} -${s.nodesRemoved} ~${s.nodesChanged}`} />
                <StatTile label="Edges" value={`+${s.edgesAdded} -${s.edgesRemoved} ~${s.edgesChanged}`} />
                <StatTile label="Column edges" value={`+${s.columnEdgesAdded} -${s.columnEdgesRemoved}`} />
                <StatTile label="Rules" value={`+${s.rulesAdded} -${s.rulesRemoved}`} />
                <StatTile label="Findings" value={s.findings} hint={s.findings === 0 ? 'None' : 'See the Findings tab'} />
              </section>
            ) : null}

            <section aria-label="Export and CI" className="grid gap-4 rounded-lg border bg-card p-4 lg:grid-cols-2">
              <div className="flex flex-col gap-3">
                <div>
                  <Button
                    type="button"
                    onClick={() => downloadText('lineage-diff.json', toJson(ready?.diff))}
                  >
                    <Download aria-hidden="true" />
                    Download diff JSON
                  </Button>
                  <p className="mt-1 text-caption text-muted-foreground">
                    Same format as <code className="font-mono">noesis-lineage diff --json</code>.
                  </p>
                </div>
                <CliCommand modes={modes} />
              </div>
              <FailOnPicker
                modes={modes}
                onChange={setModes}
                exitCode={matched.length > 0 ? 1 : 0}
                matched={matched}
              />
            </section>

            {ready ? <DiffResults a={ready.a} b={ready.b} diff={ready.diff} /> : null}
          </>
        )}

        <MergeSection />
      </main>
      <AppBrandFooter productName="Lineage" />
    </div>
  );
}
