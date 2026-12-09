import { getAllowedReturnOrigins } from '@noesis/auth';
import { safeSiblingNext } from '@noesis/shared';
import { AppBrandFooter } from '@noesis/ui/brand/app-brand';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../../components/brand';
import { SignInForm } from '../../components/sign-in-form';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<{ next?: string | string[]; error?: string | string[] }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeSiblingNext(first(params.next), '/map', {
    cookieDomain: process.env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(),
  });
  const callbackError = first(params.error) === 'callback';

  return (
    <div className="atlas-map-backdrop flex min-h-dvh flex-col">
      <header className="flex h-12 items-center justify-between border-b bg-card px-4">
        <Brand />
        <ThemeToggle />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-5 rounded-lg border bg-card p-6 shadow-md">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2 text-foreground">Sign in to Atlas by Noesis</h1>
            <p className="text-small text-muted-foreground">We email you a 6-digit code. No password.</p>
          </div>
          <SignInForm next={next} callbackError={callbackError} />
        </div>
      </main>
      <AppBrandFooter productName="Atlas" />
    </div>
  );
}
