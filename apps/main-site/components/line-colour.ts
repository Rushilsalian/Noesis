import type { MarketingBand } from '@noesis/ui/tokens/marketing';

export interface LineColour {
  readonly band: MarketingBand | 'ink';
  readonly bg: string;
  readonly text: string;
}

const LINES: Readonly<Record<string, LineColour>> = {
  lineage: { band: 'lineage', bg: 'bg-line-lineage', text: 'text-line-lineage' },
  embed: { band: 'embed', bg: 'bg-line-embed', text: 'text-line-embed' },
  gitql: { band: 'gitql', bg: 'bg-line-gitql', text: 'text-line-gitql' },
};

const LAB_LINE: LineColour = { band: 'ink', bg: 'bg-muted-foreground', text: 'text-muted-foreground' };

/** Each core product owns one line colour across the site; Lab projects share a neutral one. */
export function getLineColour(slug: string): LineColour {
  return LINES[slug] ?? LAB_LINE;
}
