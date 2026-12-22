import Link from 'next/link';
import type { GuideEntry } from '../lib/registry';

export function GuideList({ guides }: { guides: readonly GuideEntry[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {guides.map((g) => (
        <li key={g.slug} className="flex">
          <Link
            href={`/guides/${g.slug}`}
            className="flex w-full flex-col rounded-xl border border-border bg-card p-6 transition-colors hover:border-input"
          >
            <span className="text-base font-semibold text-pretty text-foreground">{g.title}</span>
            <span className="mt-2 text-sm text-pretty text-muted-foreground">{g.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
