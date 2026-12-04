'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { QueryResult } from '@noesis/shared';
import { echarts } from './echarts-setup';
import { buildOption, type ChartSpecInput } from './options';
import { resolveTheme, type ChartTheme } from './theme';

export interface ChartCanvasProps {
  spec: ChartSpecInput;
  result: QueryResult;
  theme: ChartTheme;
  height: number | string;
  ariaLabel: string;
  /** Called with an export handle once the chart exists, and with null on dispose. */
  onReady?: (handle: ChartExportHandle | null) => void;
}

/** Minimal export surface of a live chart (PNG via ECharts `getDataURL`). */
export interface ChartExportHandle {
  getDataURL(opts?: { pixelRatio?: number; backgroundColor?: string }): string;
}

type EChartsInstance = ReturnType<typeof echarts.init>;

/** The only module that touches ECharts at runtime; NoesisChart loads it lazily. */
export function ChartCanvas({ spec, result, theme, height, ariaLabel, onReady }: ChartCanvasProps) {
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsInstance | null>(null);
  const [resolved, setResolved] = useState<ChartTheme | null>(null);

  // Create once, resize with the container, dispose on unmount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const chart = echarts.init(host, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    onReadyRef.current?.({
      getDataURL: (opts) => chart.getDataURL({ type: 'png', pixelRatio: opts?.pixelRatio ?? 2, ...(opts?.backgroundColor ? { backgroundColor: opts.backgroundColor } : {}) }),
    });
    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      onReadyRef.current?.(null);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  // Canvas cannot read CSS variables: resolve tokens now and whenever the colour scheme flips
  // (OS setting, or the light/dark class the theme toggle sets on <html>).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const apply = (): void => {
      const style = getComputedStyle(host);
      setResolved(resolveTheme(theme, (name) => style.getPropertyValue(name)));
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(apply);
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      mq.removeEventListener('change', apply);
      mo?.disconnect();
    };
  }, [theme]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !resolved) return;
    const option = buildOption(spec, result, resolved);
    if (!option) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    chart.setOption({ ...option, animation: !reduced }, { notMerge: true });
  }, [spec, result, resolved]);

  const style: CSSProperties = { width: '100%', height };
  return <div ref={hostRef} style={style} role="img" aria-label={ariaLabel} />;
}
