/** Decorative CSS/SVG illustrations. Schematic only; they show no data. */

const box = 'fill-surface stroke-border';

export function LineageIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: tables flowing into a stored procedure and on to a report table" className="h-auto w-full max-w-md">
      <g strokeWidth="1.5" className="stroke-accent" fill="none">
        <path d="M100 35 H140 V70 H170" />
        <path d="M100 105 H140 V70" />
        <path d="M230 70 H250" />
      </g>
      <rect x="10" y="20" width="90" height="30" rx="6" className={box} />
      <rect x="10" y="90" width="90" height="30" rx="6" className={box} />
      <rect x="170" y="52" width="60" height="36" rx="6" className="fill-accent" />
      <rect x="250" y="52" width="60" height="36" rx="6" className={box} />
    </svg>
  );
}

export function EmbedIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: a dashboard embedded inside a host application" className="h-auto w-full max-w-md">
      <rect x="10" y="10" width="300" height="120" rx="8" className={box} strokeWidth="1.5" />
      <rect x="30" y="30" width="260" height="90" rx="6" className="fill-background stroke-accent" strokeWidth="1.5" />
      <rect x="44" y="84" width="20" height="24" className="fill-accent" />
      <rect x="74" y="68" width="20" height="40" className="fill-accent" />
      <rect x="104" y="76" width="20" height="32" className="fill-accent" />
      <path d="M160 100 L190 70 L220 84 L270 48" fill="none" strokeWidth="2" className="stroke-accent" />
    </svg>
  );
}

export function AtlasIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: a stylised map with location markers" className="h-auto w-full max-w-md">
      <rect x="10" y="10" width="300" height="120" rx="8" className={box} strokeWidth="1.5" />
      <path d="M10 90 L90 60 L160 80 L240 40 L310 70" fill="none" strokeWidth="1.5" className="stroke-border" />
      <circle cx="90" cy="60" r="7" className="fill-accent" />
      <circle cx="160" cy="80" r="7" className="fill-accent" />
      <circle cx="240" cy="40" r="7" className="fill-accent" />
    </svg>
  );
}
