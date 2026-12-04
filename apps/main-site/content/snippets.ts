/** Code snippets adapted from docs/specs/embed-sdk.md, the Embed quickstart and the GitQL CLI help. */

export const embedMintSnippet = `// Server code only. Take the tenant from YOUR session, never from the request body.
const res = await fetch(\`\${process.env.NOESIS_BASE_URL}/api/v1/embed-tokens\`, {
  method: 'POST',
  headers: {
    authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ dashboardId, tenantValue }),
});
const { token } = await res.json();`;

export const embedReactSnippet = `'use client';
import { NoesisDashboard } from '@noesis/embed/react';

export function SalesDashboard() {
  return (
    <NoesisDashboard
      dashboardId={dashboardId}
      getToken={async () => {
        const res = await fetch('/api/noesis-token', { method: 'POST' });
        return (await res.json()).token;
      }}
    />
  );
}`;

export const gitqlQuickstartSnippet = `gitql init
gitql target add dev "postgres://app@localhost:5432/app"
gitql target use dev
gitql commit -m "baseline"          # snapshots the live schema
gitql diff --live                   # semantic diff: live database vs HEAD
gitql plan --to main                # migration SQL and risk report; nothing runs
gitql apply --to main --dry-run`;
