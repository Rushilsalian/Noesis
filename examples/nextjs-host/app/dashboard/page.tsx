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
  if (!dashboardId || !baseUrl) return <p className="alert" role="alert">The demo is not configured (see README).</p>;
  // Mint the first token while rendering (server side, tenant from the verified cookie) so the
  // browser skips one round trip. On failure the SDK falls back to getToken.
  const first = await mintForTenant(tenant);
  const initialToken = first.ok ? first.token : null;
  const label = DEMO_TENANTS[tenant].label;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sales analytics</h1>
          <p>Orders and revenue for {label}.</p>
        </div>
      </div>
      <dl className="kpis" aria-label="Account summary">
        <div className="card kpi">
          <dt>Plan</dt>
          <dd>Growth</dd>
        </div>
        <div className="card kpi">
          <dt>Seats</dt>
          <dd>
            12 <small>of 25 used</small>
          </dd>
        </div>
        <div className="card kpi">
          <dt>Connected channels</dt>
          <dd>
            4 <small>all syncing</small>
          </dd>
        </div>
        <div className="card kpi">
          <dt>Embedded reports</dt>
          <dd>
            1 <small>powered by Noesis</small>
          </dd>
        </div>
      </dl>
      <section className="card" aria-labelledby="embed-title">
        <div className="embed-card-head">
          <h2 id="embed-title">Sales dashboard: {label}</h2>
          <p>Live from Noesis, filtered to {label} on the server.</p>
        </div>
        <div className="embed-card-body">
          {/* key remounts the embed when the tenant changes, so a new token is minted. */}
          <DashboardClient key={tenant} dashboardId={dashboardId} baseUrl={baseUrl} initialToken={initialToken} />
        </div>
      </section>
    </>
  );
}
