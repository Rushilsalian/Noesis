'use client';

import { useId, useState } from 'react';
import { AnalysisInputError, downloadText, mergeGraphs, toJson } from '@noesis/lineage-viewer';
import type { LineageGraph } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Download, Plus, X } from 'lucide-react';
import { readGraphFile } from './read-file';

interface MergeRow {
  key: number;
  fileName: string;
  alias: string;
  graph: LineageGraph | null;
  errors: string[];
}

type MergeStatus =
  | { status: 'idle' }
  | { status: 'working' }
  | { status: 'done'; fileCount: number; nodes: number }
  | { status: 'error'; message: string };

function defaultAlias(fileName: string): string {
  const base = fileName.replace(/\.json$/i, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return base === '' ? 'db' : base.slice(0, 120);
}

let nextKey = 1;

/** Merge N lineage files into one multi-database graph (CLI: `noesis-lineage merge -i a.json:alias ...`). */
export function MergeSection() {
  const inputId = useId();
  const [rows, setRows] = useState<MergeRow[]>([]);
  const [status, setStatus] = useState<MergeStatus>({ status: 'idle' });

  async function addFiles(files: FileList | null): Promise<void> {
    if (!files) return;
    for (const file of Array.from(files)) {
      const outcome = await readGraphFile(file);
      const row: MergeRow = {
        key: nextKey++,
        fileName: file.name,
        alias: defaultAlias(file.name),
        graph: outcome.ok ? outcome.graph : null,
        errors: outcome.ok ? [] : outcome.errors,
      };
      setRows((prev) => [...prev, row]);
    }
    setStatus({ status: 'idle' });
  }

  const usable = rows.filter((r) => r.graph !== null);

  async function merge(): Promise<void> {
    setStatus({ status: 'working' });
    try {
      const merged = await mergeGraphs(
        usable.map((r) => ({ graph: r.graph as LineageGraph, alias: r.alias.trim() })),
      );
      downloadText('merged.json', toJson(merged));
      setStatus({ status: 'done', fileCount: usable.length, nodes: merged.nodes.length });
    } catch (error) {
      setStatus({
        status: 'error',
        message: error instanceof AnalysisInputError || error instanceof Error ? error.message : 'Merge failed.',
      });
    }
  }

  return (
    <details className="group rounded-lg border bg-card">
      <summary className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-3 text-h3 text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        Merge several files into one graph
      </summary>
      <div className="flex flex-col gap-3 border-t p-4">
        <p className="text-small text-muted-foreground">
          Give each file an alias. Objects become <code className="font-mono">[alias].[schema].[name]</code>; an alias may
          hold one dot (<code className="font-mono">server.db</code>). The merged file downloads as{' '}
          <code className="font-mono">merged.json</code>; nothing is uploaded.
        </p>

        {rows.length === 0 ? (
          <p className="text-small text-muted-foreground">No files added yet.</p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Files to merge">
            {rows.map((row) => (
              <li key={row.key} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                <span className="min-w-0 flex-1 basis-40 truncate font-mono text-small" title={row.fileName}>
                  {row.fileName}
                </span>
                {row.graph !== null ? (
                  <>
                    <label className="sr-only" htmlFor={`${inputId}-alias-${row.key}`}>
                      Alias for {row.fileName}
                    </label>
                    <Input
                      id={`${inputId}-alias-${row.key}`}
                      value={row.alias}
                      maxLength={120}
                      className="w-48"
                      onChange={(e) =>
                        setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, alias: e.target.value } : r)))
                      }
                    />
                  </>
                ) : (
                  <p role="alert" className="basis-full text-small text-danger">
                    {row.errors[0] ?? 'This file is not a lineage graph.'}
                  </p>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${row.fileName}`}
                  onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <input
            id={inputId}
            type="file"
            multiple
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              void addFiles(event.target.files);
              event.target.value = '';
            }}
          />
          <Button asChild variant="outline" className="has-[:focus-visible]:outline-2">
            <label htmlFor={inputId} className="cursor-pointer">
              <Plus aria-hidden="true" />
              Add files
            </label>
          </Button>
          <Button type="button" disabled={usable.length === 0 || status.status === 'working'} onClick={() => void merge()}>
            <Download aria-hidden="true" />
            Merge and download merged.json
          </Button>
        </div>

        <div aria-live="polite">
          {status.status === 'done' ? (
            <p role="status" className="text-small text-success">
              Merged {status.fileCount} files into {status.nodes.toLocaleString('en-US')} objects.
            </p>
          ) : null}
          {status.status === 'error' ? (
            <p role="alert" className="text-small text-danger">
              Could not merge: {status.message}
            </p>
          ) : null}
        </div>
      </div>
    </details>
  );
}
