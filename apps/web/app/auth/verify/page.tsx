import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllowedReturnOrigins } from '@noesis/auth';
import { safeSiblingNext } from '@noesis/shared';
import { CenteredCard } from '../../../components/console/centered-card';
import { VerifyLinkForm } from '../../../components/verify-link-form';

export const metadata: Metadata = {
  title: 'Complete sign-in',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

type Search = Promise<{ token?: string | string[]; next?: string | string[] }>;

function first(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export default async function VerifyLinkPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const token = first(sp.token)?.trim() ?? '';
  const next = safeSiblingNext(first(sp.next), '/app', {
    cookieDomain: process.env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(),
  });

  if (!token) {
    return (
      <CenteredCard title="Invalid sign-in link" description="This sign-in link is missing or expired.">
        <Link href="/sign-in" className="text-small font-medium underline underline-offset-4">
          Request a new sign-in code
        </Link>
      </CenteredCard>
    );
  }

  return (
    <CenteredCard title="Complete sign-in" description="Confirm below to finish signing in to Noesis.">
      <VerifyLinkForm token={token} next={next} />
    </CenteredCard>
  );
}

