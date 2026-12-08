import type { Metadata } from 'next';
import { getAllowedReturnOrigins } from '@noesis/auth';
import { safeSiblingNext } from '@noesis/shared';
import { CenteredCard } from '../../components/console/centered-card';
import { SignInForm } from '../../components/sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

type Search = Promise<{ next?: string | string[]; error?: string | string[] }>;

function first(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const next = safeSiblingNext(first(sp.next), '/app', {
    cookieDomain: process.env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(),
  });
  return (
    <CenteredCard title="Sign in to Noesis" description="We will email you a 6-digit code. No password needed.">
      <SignInForm next={next} callbackError={first(sp.error) === 'callback'} />
    </CenteredCard>
  );
}
