import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '../../../lib/server/lineage/auth';
import { CliTokensList } from './cli-tokens-list';

export const metadata: Metadata = {
  title: 'CLI tokens',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function CliTokensPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent('/cli/tokens')}`);
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">CLI tokens</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tokens issued to the Noesis CLI on your behalf. Revoke any you do not recognise.
        </p>
      </div>
      <CliTokensList />
    </main>
  );
}
