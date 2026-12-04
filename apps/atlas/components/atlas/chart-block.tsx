'use client';

import { useState, type ReactNode } from 'react';
import { LineChart, BarChart, type ChartExportHandle } from '@noesis/charts';
import { Button } from '@noesis/ui/components/button';
import type { AtlasFilters, AtlasSourceMeta, QueryResult } from '@noesis/shared';
import { trendSpec } from './chart-data';
import { chartPngWithFooter, downloadBlob, safeFilename } from './export-image';
import { footerLines } from './format';
import { BOUNDARY_ATTRIBUTION } from './metrics';
import { SourceLine } from './source-line';
import { ErrorState } from './states';
import { tokenColor } from './theme-colors';

export function ChartBlock({
  title,
  kind,
  multi,
  result,
  loading,
  error,
  onRetry,
  sources,
  filters,
}: {
  title: string;
  kind: 'bar' | 'line';
  multi: boolean;
  result: QueryResult | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  sources: readonly AtlasSourceMeta[];
  filters: AtlasFilters;
}): ReactNode {
  const [chartHandle, setChartHandle] = useState<ChartExportHandle | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const spec = trendSpec(kind, title, multi);
  const Chart = kind === 'bar' ? BarChart : LineChart;

  async function exportPng(): Promise<void> {
    if (!chartHandle) return;
    setExporting(true);
    setExportError(null);
    try {
      const url = chartHandle.getDataURL({ pixelRatio: 2, backgroundColor: tokenColor('card') });
      const blob = await chartPngWithFooter(url, footerLines(title, sources, filters, [BOUNDARY_ATTRIBUTION]));
      downloadBlob(`${safeFilename(title)}.png`, blob);
    } catch {
      setExportError('The chart image could not be created. Try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <figure className="m-0 flex flex-col gap-1 rounded-md border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <figcaption className="text-small font-medium">{title}</figcaption>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={exporting || loading || result === null || result.rows.length === 0 || chartHandle === null}
          onClick={() => void exportPng()}
          aria-label={`Download PNG: ${title}`}
        >
          PNG
        </Button>
      </div>
      <Chart
        spec={spec}
        result={result}
        loading={loading}
        error={error}
        onRetry={onRetry}
        height={200}
        onChartReady={setChartHandle}
      />
      {exportError ? <ErrorState message={exportError} /> : null}
      <SourceLine sources={sources} />
    </figure>
  );
}
