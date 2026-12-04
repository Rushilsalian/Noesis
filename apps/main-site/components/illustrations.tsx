/** Decorative CSS/SVG illustrations. Schematic only; they show no data. */

const box = 'fill-surface stroke-border';

export function LineageIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: tables flowing into a stored procedure and on to a report table" className="h-auto w-full max-w-md">
      <g strokeWidth="1.5" className="stroke-primary" fill="none">
        <path d="M100 35 H140 V70 H170" />
        <path d="M100 105 H140 V70" />
        <path d="M230 70 H250" />
      </g>
      <rect x="10" y="20" width="90" height="30" rx="6" className={box} />
      <rect x="10" y="90" width="90" height="30" rx="6" className={box} />
      <rect x="170" y="52" width="60" height="36" rx="6" className="fill-primary" />
      <rect x="250" y="52" width="60" height="36" rx="6" className={box} />
    </svg>
  );
}

export function EmbedIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: a dashboard embedded inside a host application" className="h-auto w-full max-w-md">
      <rect x="10" y="10" width="300" height="120" rx="8" className={box} strokeWidth="1.5" />
      <rect x="30" y="30" width="260" height="90" rx="6" className="fill-background stroke-primary" strokeWidth="1.5" />
      <rect x="44" y="84" width="20" height="24" className="fill-primary" />
      <rect x="74" y="68" width="20" height="40" className="fill-primary" />
      <rect x="104" y="76" width="20" height="32" className="fill-primary" />
      <path d="M160 100 L190 70 L220 84 L270 48" fill="none" strokeWidth="2" className="stroke-primary" />
    </svg>
  );
}

export function AtlasIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: a stylised map with location markers" className="h-auto w-full max-w-md">
      <rect x="10" y="10" width="300" height="120" rx="8" className={box} strokeWidth="1.5" />
      <path d="M10 90 L90 60 L160 80 L240 40 L310 70" fill="none" strokeWidth="1.5" className="stroke-border" />
      <circle cx="90" cy="60" r="7" className="fill-primary" />
      <circle cx="160" cy="80" r="7" className="fill-primary" />
      <circle cx="240" cy="40" r="7" className="fill-primary" />
    </svg>
  );
}

export function GitqlIllustration() {
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Diagram: a schema branch splitting from main and merging back, then deploying to a database" className="h-auto w-full max-w-md">
      <g strokeWidth="2" fill="none">
        <path d="M20 90 H210" className="stroke-border" />
        <path d="M60 90 C80 90 80 45 100 45 H150 C170 45 170 90 190 90" className="stroke-primary" />
        <path d="M210 90 H240" className="stroke-primary" />
      </g>
      <circle cx="40" cy="90" r="7" className={box} strokeWidth="1.5" />
      <circle cx="100" cy="45" r="7" className="fill-primary" />
      <circle cx="150" cy="45" r="7" className="fill-primary" />
      <circle cx="190" cy="90" r="7" className={box} strokeWidth="1.5" />
      <ellipse cx="275" cy="62" rx="32" ry="9" className={box} strokeWidth="1.5" />
      <path d="M243 62 V112 A32 9 0 0 0 307 112 V62" className={box} strokeWidth="1.5" />
    </svg>
  );
}
