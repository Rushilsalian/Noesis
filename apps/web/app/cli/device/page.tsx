import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '../../../lib/server/lineage/auth';
import { CenteredCard } from '../../../components/console/centered-card';
import { DeviceApproveForm } from './device-approve-form';

export const metadata: Metadata = {
  title: 'Authorise Noesis CLI',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

/**
 * The code is deliberately never prefilled from the URL (RFC 8628 section 5.4): the user must
 * type what their own terminal shows.
 */
export default async function CliDevicePage() {
  const userId = await getSessionUserId();
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent('/cli/device')}`);

  return (
    <CenteredCard title="Authorise Noesis CLI" description="Type the code shown in your terminal.">
      <DeviceApproveForm />
    </CenteredCard>
  );
}
