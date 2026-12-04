import type { Metadata } from 'next';
import { safeNext } from '@noesis/shared';
import { SignInForm } from '../../components/sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

type Search = Promise<{ next?: string | string[]; error?: string | string[] }>;

function first(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to Noesis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          We will email you a magic link. No password needed.
        </p>
      </div>
      <SignInForm next={safeNext(first(sp.next), '/app')} callbackError={first(sp.error) === 'callback'} />
    </main>
  );
}
