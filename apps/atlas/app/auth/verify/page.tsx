import Link from 'next/link';
import { getAllowedReturnOrigins } from '@noesis/auth';
import { safeSiblingNext } from '@noesis/shared';
import { AppBrandFooter } from '@noesis/ui/brand/app-brand';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../../../components/brand';
import { VerifyLinkForm } from '../../../components/verify-link-form';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<{ token?: string | string[]; next?: string | string[] }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function VerifyLinkPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = first(params.token)?.trim() ?? '';
  const next = safeSiblingNext(first(params.next), '/map', {
    cookieDomain: process.env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(),
  });

  return (
    <div className="atlas-map-backdrop flex min-h-dvh flex-col">
      <header className="flex h-12 items-center justify-between border-b bg-card px-4">
        <Brand />
        <ThemeToggle />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-5 rounded-lg border bg-card p-6 shadow-md">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2 text-foreground">Complete sign-in</h1>
            <p className="text-small text-muted-foreground">Confirm below to open Atlas by Noesis.</p>
          </div>
          {token ? (
            <VerifyLinkForm token={token} next={next} />
          ) : (
            <Link href="/sign-in" className="text-small font-medium underline underline-offset-4">
              Request a new sign-in code
            </Link>
          )}
        </div>
      </main>
      <AppBrandFooter productName="Atlas" />
    </div>
  );
}

