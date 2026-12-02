import { redirect } from 'next/navigation';
import { currentTenant } from '../../lib/current';
import { DEMO_TENANTS } from '../../lib/session';
import { mintForTenant } from '../../lib/token';
import { DashboardClient } from './DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const tenant = await currentTenant();
  if (!tenant) redirect('/');
  const dashboardId = process.env.NOESIS_DASHBOARD_ID;
  const baseUrl = process.env.NOESIS_BASE_URL;
  if (!dashboardId || !baseUrl) return <p role="alert">The demo is not configured (see README).</p>;
  // Mint the first token while rendering (server side, tenant from the verified cookie) so the
  // browser skips one round trip. On failure the SDK falls back to getToken.
  const first = await mintForTenant(tenant);
  const initialToken = first.ok ? first.token : null;
  return (
    <>
      <h1>Sales dashboard: {DEMO_TENANTS[tenant].label}</h1>
      {/* key remounts the embed when the tenant changes, so a new token is minted. */}
      <DashboardClient key={tenant} dashboardId={dashboardId} baseUrl={baseUrl} initialToken={initialToken} />
    </>
  );
}
