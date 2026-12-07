export interface FamilyAccentStyle {
  /** CSS custom property reference, e.g. `var(--family-data)`. */
  readonly cssVar: string;
  /** CSS foreground custom property reference, e.g. `var(--family-data-foreground)`. */
  readonly foregroundCssVar: string;
  /** Tailwind text colour utility using the family token. */
  readonly textClass: string;
  /** Tailwind background colour utility using the family token. */
  readonly bgClass: string;
  /** Tailwind border colour utility using the family token. */
  readonly borderClass: string;
}

const FAMILY_ACCENTS: Readonly<Record<string, FamilyAccentStyle>> = {
  data: {
    cssVar: 'var(--family-data)',
    foregroundCssVar: 'var(--family-data-foreground)',
    textClass: 'text-family-data',
    bgClass: 'bg-family-data',
    borderClass: 'border-family-data',
  },
  geo: {
    cssVar: 'var(--family-geo)',
    foregroundCssVar: 'var(--family-geo-foreground)',
    textClass: 'text-family-geo',
    bgClass: 'bg-family-geo',
    borderClass: 'border-family-geo',
  },
  'developer-ai': {
    cssVar: 'var(--family-developer-ai)',
    foregroundCssVar: 'var(--family-developer-ai-foreground)',
    textClass: 'text-family-developer-ai',
    bgClass: 'bg-family-developer-ai',
    borderClass: 'border-family-developer-ai',
  },
  cloud: {
    cssVar: 'var(--family-cloud)',
    foregroundCssVar: 'var(--family-cloud-foreground)',
    textClass: 'text-family-cloud',
    bgClass: 'bg-family-cloud',
    borderClass: 'border-family-cloud',
  },
};

const FALLBACK_ACCENT: FamilyAccentStyle = {
  cssVar: 'var(--primary)',
  foregroundCssVar: 'var(--primary-foreground)',
  textClass: 'text-primary',
  bgClass: 'bg-primary',
  borderClass: 'border-primary',
};

/** Returns the design-token accent styles for a product family slug. */
export function getFamilyAccent(family: string): FamilyAccentStyle {
  return FAMILY_ACCENTS[family] ?? FALLBACK_ACCENT;
}

