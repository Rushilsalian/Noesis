import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { safeNext } from '@noesis/shared';
import { getSessionUserId } from '../../../lib/server/lineage/auth';
import { normaliseUserCode } from '../../../lib/server/lineage/generators';
import { DeviceApproveForm } from './device-approve-form';

export const metadata: Metadata = {
  title: 'Authorise Noesis CLI',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

type Search = Promise<{ code?: string | string[] }>;

export default async function CliDevicePage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const rawCode = Array.isArray(sp.code) ? sp.code[0] : sp.code;
  const code = rawCode ? normaliseUserCode(rawCode) : null;

  const userId = await getSessionUserId();
  if (!userId) {
    const here = code ? `/cli/device?code=${code}` : '/cli/device';
    redirect(`/sign-in?next=${encodeURIComponent(safeNext(here, '/app'))}`);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Authorise Noesis CLI</h1>
        <p className="mt-1 text-sm text-muted">
          Enter the code shown in your terminal. Only approve codes you started yourself.
        </p>
      </div>
      <DeviceApproveForm initialCode={code ?? ''} />
    </main>
  );
}
