import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '../../../lib/server/lineage/auth';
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
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Authorise Noesis CLI</h1>
        <p className="mt-1 text-sm text-muted-foreground">Type the code shown in your terminal.</p>
      </div>
      <DeviceApproveForm />
    </main>
  );
}
