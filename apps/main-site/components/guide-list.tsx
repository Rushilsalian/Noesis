import Link from 'next/link';
import type { GuideEntry } from '../lib/registry';

export function GuideList({ guides }: { guides: readonly GuideEntry[] }) {
  return (
    <ul className="grid gap-x-16 md:grid-cols-2">
      {guides.map((g) => (
        <li key={g.slug} className="border-t border-border">
          <Link
            href={`/guides/${g.slug}`}
            className="group block h-full py-6"
          >
            <span className="text-h3 font-semibold text-balance underline-offset-4 group-hover:underline">{g.title}</span>
            <span className="mt-2 block text-pretty text-muted-foreground">{g.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
