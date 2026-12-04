import Link from 'next/link';

export const DOCS_NAV = [
  { href: '/docs/embed', label: 'Overview' },
  { href: '/docs/embed/quickstart', label: 'Quickstart' },
  { href: '/docs/embed/security', label: 'Security model' },
  { href: '/docs/embed/theming', label: 'Theming and locale' },
  { href: '/docs/embed/api', label: 'API reference' },
] as const;

export function DocsNav() {
  return (
    <nav aria-label="Embed documentation" className="md:w-56 md:shrink-0">
      <p className="mb-2 text-sm font-semibold">Noesis Embed</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 md:flex-col md:gap-y-2">
        {DOCS_NAV.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
