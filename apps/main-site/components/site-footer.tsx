import Link from 'next/link';
import { NoesisMark } from './logo';
import { GITHUB_URL, webAppLinks } from '../lib/site-config';

const COLUMNS = [
  {
    title: 'Products',
    links: [
      { href: '/lineage', label: 'Noesis Lineage' },
      { href: '/embed', label: 'Noesis Embed' },
      { href: '/atlas', label: 'Noesis Atlas' },
      { href: '/gitql', label: 'GitQL' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { href: webAppLinks.embedDocs, label: 'Embed docs' },
      { href: webAppLinks.lineageViewer, label: 'Lineage viewer' },
      { href: GITHUB_URL, label: 'GitHub', external: true },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/legal/terms', label: 'Terms of Service' },
      { href: '/legal/privacy', label: 'Privacy Policy' },
      { href: '/legal/acceptable-use', label: 'Acceptable Use' },
      { href: '/legal/atlas-data', label: 'Atlas Data Licenses' },
    ],
  },
] as const;

const linkClass =
  'inline-flex min-h-6 items-center rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground';

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1">
          <p className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <NoesisMark className="size-6" />
            Noesis
          </p>
          <p className="mt-4 max-w-xs font-display text-h3 font-medium text-foreground">See your data clearly.</p>
          <p className="mt-3 max-w-xs text-small text-muted-foreground">
            Lineage and the Embed SDK are open source under Apache-2.0.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={`Footer: ${col.title}`}>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {col.title}
            </p>
            <ul className="mt-4 grid gap-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  {'external' in l ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {l.label}
                    </a>
                  ) : l.href.startsWith('https://') ? (
                    <a href={l.href} className={linkClass}>
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className={linkClass}>
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-5 py-6 text-caption text-muted-foreground sm:px-8">
          Noesis (Greek): pure understanding.
        </p>
      </div>
    </footer>
  );
}
