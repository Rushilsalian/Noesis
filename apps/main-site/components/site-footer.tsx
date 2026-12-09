import Link from 'next/link';
import { STUDIO_TAGLINE } from '@noesis/shared';
import { NoesisWordmark } from '@noesis/ui/brand/noesis-mark';
import { groupProductsByFamily } from '../lib/registry';
import { GITHUB_URL, webAppLinks } from '../lib/site-config';
import { SignInLink } from './sign-in-link';

const STUDIO_COLUMNS = [
  {
    title: 'Studio',
    links: [
      { href: '/products', label: 'All products' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/about', label: 'About' },
      { href: '/open-source', label: 'Open source' },
      { href: '/case-study', label: 'Case study' },
      { href: '/changelog', label: 'Changelog' },
      { href: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { href: webAppLinks.embedDocs, label: 'Embed docs' },
      { href: webAppLinks.lineageViewer, label: 'Lineage viewer' },
      { href: webAppLinks.atlasDocs, label: 'Atlas docs' },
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
  const groups = groupProductsByFamily();

  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Link href="/" className="inline-flex items-center">
              <NoesisWordmark markClassName="size-6" />
            </Link>
            <p className="mt-4 max-w-xs font-display text-h3 font-medium text-foreground">{STUDIO_TAGLINE}</p>
            <p className="mt-3 max-w-xs text-small text-muted-foreground">
              Focused software that turns complexity into understanding across data, places, code and cloud.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {groups.map(({ family, products }) => (
              <nav key={family.slug} aria-label={`Footer family: ${family.name}`}>
                <Link
                  href={`/families/${family.slug}`}
                  className="font-mono text-caption font-medium uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
                >
                  {family.name}
                </Link>
                <ul className="mt-4 grid gap-2">
                  {products.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/products/${p.slug}`} className={linkClass}>
                        {p.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-8 border-t border-border pt-10 sm:grid-cols-3">
          {STUDIO_COLUMNS.map((col) => (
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
                {col.title === 'Studio' ? (
                  <li>
                    <SignInLink signInHref={webAppLinks.signIn} className={linkClass} />
                  </li>
                ) : null}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-5 py-6 text-caption text-muted-foreground sm:px-8">
          Noesis (Greek): pure understanding.
        </p>
      </div>
    </footer>
  );
}
