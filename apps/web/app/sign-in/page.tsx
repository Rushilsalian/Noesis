import type { Metadata } from 'next';
import { safeNext } from '@noesis/shared';
import { CenteredCard } from '../../components/console/centered-card';
import { SignInForm } from '../../components/sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

type Search = Promise<{ next?: string | string[]; error?: string | string[] }>;

function first(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  return (
    <CenteredCard title="Sign in to Noesis" description="We will email you a magic link. No password needed.">
      <SignInForm next={safeNext(first(sp.next), '/app')} callbackError={first(sp.error) === 'callback'} />
    </CenteredCard>
  );
}
