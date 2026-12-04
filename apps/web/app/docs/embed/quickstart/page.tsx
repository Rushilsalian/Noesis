import type { Metadata } from 'next';
import Link from 'next/link';
import { C, Callout, CodeBlock, H1, H2, Lead, P, Ul } from '../../../../components/docs/blocks';

export const metadata: Metadata = { title: 'Embed quickstart' };

const MINT_SERVER = `// Server code only (for example a Next.js route handler). Plain fetch: do not set Origin or
  // Sec-Fetch-Site. Never run this in the browser.
export async function POST() {
  // Take the tenant from YOUR session, never from the request body.
  const tenantValue = await getTenantForSignedInUser();

  const res = await fetch(\`\${process.env.NOESIS_BASE_URL}/api/v1/embed-tokens\`, {
    method: 'POST',
    headers: {
      authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`, // nk_xxxxxxxx...
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue,
    }),
    cache: 'no-store',
  });
  if (!res.ok) return new Response('Could not mint token', { status: 502 });

  const { token, expiresAt } = await res.json();
  return Response.json({ token, expiresAt });
}`;

const REACT = `'use client';
import { NoesisDashboard } from 'noesis-embed/react';

export function SalesDashboard() {
  return (
    <NoesisDashboard
      dashboardId="00000000-0000-0000-0000-000000000000"
      getToken={async () => {
        const res = await fetch('/api/noesis-token', { method: 'POST' });
        const { token } = await res.json();
        return token;
      }}
      onError={(e) => console.error(e.code, e.requestId)}
    />
  );
}`;

const WEBC = `<script type="module">
  import 'noesis-embed';
</script>

<noesis-dashboard
  id="sales"
  dashboard-id="00000000-0000-0000-0000-000000000000"
  locale="en-IN"
></noesis-dashboard>

<script type="module">
  const el = document.getElementById('sales');
  el.getToken = async () => {
    const res = await fetch('/api/noesis-token', { method: 'POST' });
    return (await res.json()).token;
  };
  el.addEventListener('noesis:error', (e) => console.error(e.detail.code));
</script>`;

const CSP = `Content-Security-Policy: connect-src 'self' https://<your-noesis-host>`;

export default function QuickstartPage() {
  return (
    <article>
      <H1>Quickstart</H1>
      <Lead>Five steps from a published dashboard to a tenant-isolated embed.</Lead>
      <P>
        Before you start: the dashboard must be <strong>published</strong>, and every dataset it
        uses must be enabled for embedding with a tenant column.
      </P>

      <H2 id="api-key">1. Create an API key</H2>
      <P>
        In the console, open Settings, then <strong>Embed settings</strong> (<C>/app/&lt;slug&gt;/settings/embed</C>), and create an API key. Only workspace owners and admins can see this page. The full key (<C>nk_</C> followed by 43
        characters) is shown <strong>once</strong>. Copy it into your server&apos;s secret store,
        for example as <C>NOESIS_API_KEY</C>.
      </P>
      <Callout tone="warning" title="Keep the key on your server">
        A key can mint tokens for any tenant of any published dashboard in the workspace. Never
        ship it to a browser, a mobile app or a public repository. If it leaks, revoke it in Embed settings: every token it minted stops working at its next request.
      </Callout>

      <H2 id="origin">2. Add an allowed origin</H2>
      <P>
        In the same settings page, add the exact origin of the site that will show the dashboard,
        for example <C>https://app.example.com</C>. Origins are matched exactly: no wildcards, no
        path, no trailing slash. Input is normalised, so <C>https://X.com:443/</C> is stored as <C>https://x.com</C>. <C>http://</C> is accepted only for <C>localhost</C> and{' '}
        <C>127.0.0.1</C>, so add <C>http://localhost:3000</C> for local development. A workspace
        can have up to 20 origins, and an empty list denies every embed.
      </P>

      <H2 id="mint">3. Mint a token on your server</H2>
      <P>
        Call <C>POST /api/v1/embed-tokens</C> from your backend, after you have identified the
        signed-in user and worked out which tenant they belong to. The tenant value must come from
        your own session, not from anything the browser sends. This call must be server to server: a request that carries an <C>Origin</C> or <C>Sec-Fetch-Site</C> header is rejected with 403. Use a plain server-side <C>fetch</C> as below and do not set either header. The body is limited to 8 KB.
      </P>
      <CodeBlock title="app/api/noesis-token/route.ts">{MINT_SERVER}</CodeBlock>
      <P>
        The response is <C>{'{ token, expiresAt, dashboardId }'}</C>. Tokens last 10 minutes by
        default (60 to 900 seconds with <C>expiresIn</C>). The SDK asks your <C>getToken</C>{' '}
        function for a fresh one shortly before expiry, so keep that endpoint cheap and
        authenticated.
      </P>

      <H2 id="react">4a. Embed with React</H2>
      <P>
        Install <C>noesis-embed</C>. The React entry needs React 19 as a peer dependency. <C>baseUrl</C> defaults to <C>https://noesis-web-six.vercel.app</C>; set it explicitly so a future change of default cannot affect you.
      </P>
      <CodeBlock title="Install">{'pnpm add noesis-embed'}</CodeBlock>
      <CodeBlock title="components/sales-dashboard.tsx">{REACT}</CodeBlock>

      <H2 id="web-component">4b. Embed with the web component</H2>
      <P>
        The default entry registers <C>&lt;noesis-dashboard&gt;</C> and bundles its own React, so
        it works in any framework or plain HTML. <C>getToken</C> and <C>theme</C> are element
        properties (as are <C>filters</C> and <C>defaultFilters</C>); <C>token</C>, <C>dashboard-id</C>, <C>base-url</C>, <C>locale</C>, <C>number-notation</C>, <C>hide-filter-bar</C> and <C>height</C> are attributes.
      </P>
      <CodeBlock title="index.html">{WEBC}</CodeBlock>

      <H2 id="csp">5. Check your Content Security Policy</H2>
      <P>
        If your site sends a CSP, allow the SDK to call Noesis. Styles use constructable
        stylesheets (<C>adoptedStyleSheets</C>), so no inline-style allowance is needed in current
        browsers.
      </P>
      <CodeBlock>{CSP}</CodeBlock>
      <Callout title="Strict style-src">
        Browsers without <C>adoptedStyleSheets</C> get one inline <C>&lt;style&gt;</C> element
        instead. A <C>style-src</C> that does not allow <C>&apos;unsafe-inline&apos;</C> blocks that
        fallback, and the dashboard will render unstyled in those browsers. If you must support
        them, allow inline styles (or a nonce policy that covers it) for your embed page.
      </Callout>

      <H2 id="example">Working example</H2>
      <P>
        <C>examples/nextjs-host</C> in the Noesis repository is a small Next.js app that embeds one
        dashboard for two synthetic tenants, with a server-side token route, a React page and a web
        component page. See its <C>README.md</C> for setup.
      </P>

      <H2 id="troubleshooting">Troubleshooting</H2>
      <Ul>
        <li>
          <C>origin_not_allowed</C> (403): the page&apos;s origin is not in the list from step 2.
        </li>
        <li>
          <C>invalid_api_key</C> (401): the key is wrong or revoked.
        </li>
        <li>
          <C>dashboard_not_published</C> (409): publish the dashboard, then mint again.
        </li>
        <li>
          <C>invalid_tenant_value</C> (422): the value does not fit the tenant column type of
          every dataset in the dashboard.
        </li>
        <li>
          <C>validation_failed</C> (400): the body is invalid, for example an empty fixed
          multi-select filter or an unknown filter id. See <C>details</C> in the response.
        </li>
        <li>
          <C>invalid_token</C> (401): the token is malformed, for the wrong dashboard or
          environment, or its key was revoked.
        </li>
      </Ul>
      <P>
        See the{' '}
        <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/api">
          API reference
        </Link>{' '}
        for every error code and the{' '}
        <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/security">
          security model
        </Link>{' '}
        for why these checks exist.
      </P>
    </article>
  );
}
