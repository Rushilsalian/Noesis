import Link from 'next/link';
import { ArrowRight, FileText, GitCompareArrows, Map as MapIcon } from 'lucide-react';
import { createServerSupabase } from '@noesis/db/server';
import { ATLAS_MAX_COMPARE } from '@noesis/shared';
import { AppBrandFooter, DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { Button } from '@noesis/ui/components/button';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../components/brand';
import { LandingIllustration } from '../components/landing-illustration';

export const dynamic = 'force-dynamic';

const FACTS = [
  { Icon: MapIcon, title: 'Micro-market map', body: 'Open-source urban & housing features per micro-market, shaded in quantile classes.' },
  { Icon: FileText, title: 'Source on every figure', body: 'Each count shows its source, as-of date and attribution (OSM ODbL & data.gov.in GODL).' },
  { Icon: GitCompareArrows, title: 'Compare', body: `Put up to ${ATLAS_MAX_COMPARE} micro-markets side by side with monthly trends.` },
] as const;

export default async function Page() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  const signedIn = Boolean(data.user);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-12 items-center justify-between border-b bg-card px-4">
        <Brand />
        <div className="flex items-center gap-3">
          <a
            href={`${DEFAULT_STUDIO_URL}/products`}
            className="hidden text-caption text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
          >
            All Noesis products
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">Atlas by Noesis</p>
          <h1 className="text-h1 text-foreground">Real-estate market maps and trends.</h1>
          <p className="max-w-prose text-muted-foreground">Explore open-source urban, residential, construction, and transit data across the Mumbai Metropolitan Region, micro-market by micro-market.</p>
          <div>
            <Button asChild size="lg">
              <Link href={signedIn ? '/map' : '/sign-in'}>
                {signedIn ? 'Open map' : 'Sign in'}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <ul className="mt-2 flex flex-col gap-4">
            {FACTS.map(({ Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="text-small font-medium text-foreground">{title}</p>
                  <p className="text-small text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <LandingIllustration />
      </main>
      <AppBrandFooter productName="Atlas" />
    </div>
  );
}
