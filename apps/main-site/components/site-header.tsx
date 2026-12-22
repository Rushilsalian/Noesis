import Link from 'next/link';
import { NoesisWordmark } from '@noesis/ui/brand/noesis-mark';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { cn } from '@noesis/ui/lib/cn';
import { getCoreProducts, getLabProducts } from '../lib/registry';
import { webAppLinks } from '../lib/site-config';
import { MobileNavMenu, ProductsMegaMenu } from './mega-menu';
import { SignInLink } from './sign-in-link';

const TOP_LINKS = [
  { href: '/lab', label: 'Lab' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/guides', label: 'Guides' },
  { href: '/about', label: 'About' },
  { href: '/open-source', label: 'Open source' },
  { href: '/case-study', label: 'Case study' },
  { href: '/changelog', label: 'Changelog' },
] as const;

const linkClass =
  'inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

const signInClass =
  'inline-flex h-9 items-center justify-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90';

/**
 * Site header. Forced dark scope so it pairs seamlessly with the dark page hero bands,
 * with the Products mega-menu (core products and Noesis Lab) generated from the MDX registry.
 */
export function SiteHeader() {
  const products = { core: getCoreProducts(), lab: getLabProducts() };

  return (
    <header className="dark sticky top-0 z-30 border-b border-border bg-background/90 text-foreground backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-8">
        <Link href="/" className="inline-flex items-center rounded-md pr-1">
          <NoesisWordmark />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          <ProductsMegaMenu products={products} />
          {TOP_LINKS.map((n) => (
            <Link key={n.href} href={n.href} className={linkClass}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <SignInLink signInHref={webAppLinks.signIn} className={cn(signInClass, 'hidden lg:inline-flex')} />
          <MobileNavMenu products={products} links={TOP_LINKS} signInHref={webAppLinks.signIn} />
        </div>
      </div>
    </header>
  );
}
