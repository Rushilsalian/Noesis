import Link from 'next/link';
import { GITHUB_URL } from '../../lib/marketing/site-config';

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:px-6 md:flex-row md:items-center md:justify-between">
        <p>Noesis. Lineage and the Embed SDK are open source under Apache-2.0.</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li>
            <Link href="/about" className="underline">
              About
            </Link>
          </li>
          <li>
            <Link href="/contact" className="underline">
              Contact
            </Link>
          </li>
          <li>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="underline">
              GitHub
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
