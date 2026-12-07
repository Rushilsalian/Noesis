'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import type { Dataset, GenerateDashboardResponse } from '@noesis/shared';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { inputClass } from '../ui';
import { describeError } from './api';
import { Badge, checkClass, selectClass } from './console-ui';
import { saveGeneratedDashboard, selectDraftCharts } from './ai-dashboard-logic';
import { dashboardsApi, datasetsApi } from './resources';

const EXAMPLE_PROMPTS = [
  'Executive KPI summary with monthly trend and top regions bar chart',
  'Performance breakdown by category, comparison chart, and detail table',
] as const;

export function AiDashboardDrawer({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated: (dashboardId: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetsLoaded, setDatasetsLoaded] = useState(false);
  const [datasetId, setDatasetId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<GenerateDashboardResponse | null>(null);
  const [draftName, setDraftName] = useState('');
  const [excludedCharts, setExcludedCharts] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!open || datasetsLoaded) return;
    let active = true;
    void (async () => {
      const res = await datasetsApi.list(workspaceId);
      if (!active) return;
      if (res.ok) {
        setDatasets(res.data);
        if (res.data[0]) setDatasetId(res.data[0].id);
      }
      setDatasetsLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [open, datasetsLoaded, workspaceId]);

  async function handleGenerate() {
    setError(null);
    if (!datasetId) {
      setError('Select a dataset first.');
      return;
    }
    if (prompt.trim().length < 5) {
      setError('Enter a short description of what charts you want.');
      return;
    }
    setGenerating(true);
    const res = await dashboardsApi.generate({
      workspaceId,
      datasetId,
      prompt: prompt.trim(),
      maxCharts: 4,
    });
    setGenerating(false);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setDraft(res.data);
    setDraftName(res.data.name);
    setExcludedCharts(new Set());
  }

  async function handleSave() {
    if (!draft) return;
    const kept = selectDraftCharts(draft.charts, excludedCharts);
    if (kept.length === 0) {
      setError('Keep at least one generated chart before creating the dashboard.');
      return;
    }
    setSaving(true);
    setError(null);
    const saved = await saveGeneratedDashboard(dashboardsApi, {
      workspaceId,
      name: draftName,
      charts: kept,
      filters: draft.filters,
    });
    setSaving(false);
    if (!saved.ok) {
      setError(describeError(saved.error));
      return;
    }
    onCreated(saved.dashboardId);
  }

  function toggleChart(index: number) {
    setExcludedCharts((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  return (
    <div className="mb-6">
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="toggle-ai-dashboard"
        onClick={() => setOpen((v) => !v)}
      >
        <Sparkles aria-hidden="true" />
        {open ? 'Hide AI generator' : 'Generate with AI'}
      </Button>

      {open ? (
        <div
          data-testid="ai-dashboard-panel"
          className="mt-3 space-y-4 rounded-lg border bg-card p-5"
        >
          <div>
            <h2 className="text-base font-semibold text-foreground">Describe a dashboard in words</h2>
            <p className="mt-1 text-small text-muted-foreground">
              Only dataset field names and metric types are shared with the AI model — never database credentials or
              customer rows.
            </p>
          </div>

          {datasetsLoaded && datasets.length === 0 ? (
            <p className="text-small text-muted-foreground">
              Create a dataset first so the AI assistant has measures and dimensions to build charts from.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ai-dataset-select" className="text-sm font-medium text-foreground">
                    Dataset
                  </label>
                  <select
                    id="ai-dataset-select"
                    value={datasetId}
                    onChange={(e) => setDatasetId(e.target.value)}
                    className={selectClass}
                    disabled={!datasetsLoaded}
                  >
                    {datasets.map((ds) => (
                      <option key={ds.id} value={ds.id}>
                        {ds.name} ({ds.measures.length} metrics, {ds.dimensions.length} dimensions)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="ai-dashboard-prompt" className="text-sm font-medium text-foreground">
                  Prompt
                </label>
                <textarea
                  id="ai-dashboard-prompt"
                  data-testid="ai-dashboard-prompt"
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Monthly revenue trend, order volume KPI, and top regions bar chart"
                  className={`${inputClass} min-h-20 py-2`}
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  {EXAMPLE_PROMPTS.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setPrompt(ex)}
                      className="rounded-md border px-2.5 py-1 text-caption text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  disabled={generating || !datasetsLoaded || datasets.length === 0}
                  data-testid="ai-generate-btn"
                  onClick={() => void handleGenerate()}
                >
                  <Sparkles aria-hidden="true" />
                  {generating ? 'Generating draft…' : 'Generate draft'}
                </Button>
              </div>
            </div>
          )}

          {error ? (
            <Alert variant="destructive" data-testid="ai-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {draft ? (
            <div data-testid="ai-draft-preview" className="space-y-4 border-t pt-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ai-draft-name" className="text-sm font-medium text-foreground">
                    Generated dashboard name
                  </label>
                  <input
                    id="ai-draft-name"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className={`${inputClass} sm:!w-80`}
                  />
                </div>
                <Button
                  type="button"
                  disabled={saving}
                  data-testid="ai-save-btn"
                  onClick={() => void handleSave()}
                >
                  {saving ? 'Saving dashboard…' : 'Create dashboard'}
                </Button>
              </div>

              {draft.warnings.length > 0 ? (
                <div role="note" className="rounded-md border bg-muted/40 p-3 text-small text-muted-foreground">
                  {draft.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                {draft.charts.map((c, idx) => {
                  const kept = !excludedCharts.has(idx);
                  return (
                    <label
                      key={`${c.title}-${idx}`}
                      className="flex cursor-pointer items-start gap-3 rounded-md border bg-background p-3"
                    >
                      <input
                        type="checkbox"
                        checked={kept}
                        onChange={() => toggleChart(idx)}
                        className={`${checkClass} mt-1`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-foreground">{c.title}</span>
                          <Badge tone="neutral">{c.type}</Badge>
                        </div>
                        <p className="mt-1 text-caption text-muted-foreground">
                          Metrics: {c.query.measures.join(', ') || 'none'}
                          {c.query.dimensions.length > 0
                            ? ` · By ${c.query.dimensions.map((d) => (d.grain ? `${d.field} (${d.grain})` : d.field)).join(', ')}`
                            : ''}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {draft.filters.length > 0 ? (
                <p className="text-small text-muted-foreground">
                  Suggested filters: {draft.filters.map((f) => `${f.label} (${f.control})`).join(', ')}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

