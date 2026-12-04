import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '../../../lib/server/lineage/auth';
import { CenteredCard } from '../../../components/console/centered-card';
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
    <CenteredCard
      wide
      title="CLI tokens"
      description="Tokens issued to the Noesis CLI on your behalf. Revoke any you do not recognise."
    >
      <CliTokensList />
    </CenteredCard>
  );
}
