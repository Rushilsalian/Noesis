import { redirect } from 'next/navigation';
import { currentTenant } from '../../lib/current';
import { mintForTenant } from '../../lib/token';
import { WebComponentClient } from './WebComponentClient';

export const dynamic = 'force-dynamic';

const SNIPPET = `<noesis-dashboard dashboard-id="..." base-url="https://..."></noesis-dashboard>
<script type="module">
  import 'noesis-embed';
  document.querySelector('noesis-dashboard').getToken = async () => {
    const r = await fetch('/api/noesis-token', { method: 'POST' });
    return (await r.json()).token;
  };
</script>`;

export default async function WebComponentPage() {
  const tenant = await currentTenant();
  if (!tenant) redirect('/');
  const dashboardId = process.env.NOESIS_DASHBOARD_ID;
  const baseUrl = process.env.NOESIS_BASE_URL;
  if (!dashboardId || !baseUrl) return <p className="alert" role="alert">The demo is not configured (see README).</p>;
  // Mint the first token while rendering (server side, tenant from the verified cookie) so the
  // browser skips one round trip. On failure the SDK falls back to getToken.
  const first = await mintForTenant(tenant);
  const initialToken = first.ok ? first.token : null;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Web component usage</h1>
          <p>The same dashboard through the framework-neutral element.</p>
        </div>
      </div>
      <pre className="code" tabIndex={0} aria-label="Web component snippet">
        {SNIPPET}
      </pre>
      <section className="card" aria-labelledby="wc-title">
        <div className="embed-card-head">
          <h2 id="wc-title">&lt;noesis-dashboard&gt;</h2>
          <p>Themed by brand.css, with no theme prop.</p>
        </div>
        <div className="embed-card-body">
          <WebComponentClient key={tenant} dashboardId={dashboardId} baseUrl={baseUrl} initialToken={initialToken} />
        </div>
      </section>
    </>
  );
}
