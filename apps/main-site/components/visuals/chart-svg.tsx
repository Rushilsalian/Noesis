import { useId } from 'react';
import { cn } from '@noesis/ui/lib/cn';
import type { HeroChart } from './generated';

/**
 * Inlines an ECharts SSR SVG rendered at authoring time from @noesis/charts option builders
 * (scripts/gen-hero-visuals.mjs). The markup is generated from our own sample data and contains only
 * token variables (no literals, no scripts). Zero client JS.
 */
export function ChartSvg({ chart, label, className }: { chart: HeroChart; label: string; className?: string }) {
  // The same chart may appear twice on a page: make its clip-path ids unique per instance.
  const uid = useId().replace(/[^\w-]/g, '');
  const svg = chart.svg.replace(/zr(\d+)-/g, `zr$1-${uid}-`);
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('[&_svg]:h-auto [&_svg]:w-full [&_text]:tabular-nums', className)}
      style={{ aspectRatio: `${chart.width} / ${chart.height}` }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
