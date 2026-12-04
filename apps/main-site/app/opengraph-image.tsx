import { renderOgCard, ogContentType, ogSize } from './_og/og-card';

export const dynamic = 'force-static';
export const alt = 'Noesis: see your data clearly. Lineage, Embed, Atlas and GitQL.';
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Lineage · Embed · Atlas · GitQL',
    title: 'See your data clearly.',
    body: 'Clear, explorable visuals for legacy databases, customer dashboards and property markets.',
  });
}
