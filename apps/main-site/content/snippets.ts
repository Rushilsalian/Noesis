/** Code snippets adapted from docs/specs/embed-sdk.md and the Embed quickstart. */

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
