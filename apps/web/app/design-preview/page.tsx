import type { Metadata } from 'next';
import Link from 'next/link';
import { tokens as cartograph } from './cartograph/tokens';
import { tokens as prism } from './prism/tokens';
import { tokens as schematic } from './schematic/tokens';

export const metadata: Metadata = {
  title: 'Design preview',
  robots: { index: false, follow: false },
};

const DIRECTIONS = [schematic, cartograph, prism];

export default function DesignPreviewIndex() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm text-muted">Phase 4.5 step 3 · temporary, not indexed</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Noesis design directions</h1>
      <p className="mt-3 text-muted">
        Three candidate visual languages. Each page renders a marketing hero, an Embed dashboard card and an Atlas
        micro-market panel using only that direction&apos;s tokens. Full rationale: <code>docs/design/direction.md</code>.
      </p>
      <ul className="mt-10 space-y-4">
        {DIRECTIONS.map((d) => (
          <li key={d.slug} className="rounded-lg border border-border bg-surface p-5">
            <h2 className="text-xl font-semibold">{d.name}</h2>
            <p className="mt-1 text-muted">{d.tagline}</p>
            <div className="mt-4 flex gap-4 text-sm font-medium">
              <Link className="text-accent underline underline-offset-4" href={`/design-preview/${d.slug}`}>
                Light
              </Link>
              <Link className="text-accent underline underline-offset-4" href={`/design-preview/${d.slug}?scheme=dark`}>
                Dark
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
