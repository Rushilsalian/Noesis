import type { ReactNode } from 'react';
import './atlas/backdrop.css';

/** Decorative sketch of a choropleth on the warm basemap. Not data: hidden from assistive tech. */
export function LandingIllustration(): ReactNode {
  const shapes: { d: string; fill: string }[] = [
    { d: 'M20 40 L120 20 L150 90 L70 130 L25 100 Z', fill: 'fill-seq-3' },
    { d: 'M120 20 L230 35 L240 100 L150 90 Z', fill: 'fill-seq-5' },
    { d: 'M230 35 L330 60 L320 130 L240 100 Z', fill: 'fill-seq-2' },
    { d: 'M70 130 L150 90 L240 100 L225 190 L110 200 Z', fill: 'fill-seq-7' },
    { d: 'M240 100 L320 130 L300 210 L225 190 Z', fill: 'fill-seq-4' },
    { d: 'M25 100 L70 130 L110 200 L45 230 Z', fill: 'fill-seq-6' },
  ];
  return (
    <div className="atlas-map-backdrop relative overflow-hidden rounded-lg border shadow-md" aria-hidden="true">
      <svg viewBox="0 0 350 260" className="block h-auto w-full">
        {shapes.map((s) => (
          <path key={s.d} d={s.d} className={`${s.fill} stroke-map-boundary`} fillOpacity={0.72} strokeWidth={1} />
        ))}
        <circle cx="180" cy="145" r="14" className="fill-foreground stroke-card" fillOpacity={0.28} strokeWidth={1.5} />
        <circle cx="95" cy="75" r="9" className="fill-foreground stroke-card" fillOpacity={0.28} strokeWidth={1.5} />
      </svg>
      <p className="absolute bottom-2 left-2 rounded-sm bg-card/90 px-2 py-0.5 text-caption text-muted-foreground">Illustration, not data</p>
    </div>
  );
}
