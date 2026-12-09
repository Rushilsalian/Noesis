import { Uuid } from '@noesis/shared';
import { DEFAULT_API_URL, ToolError } from './mint';

export const FRAMEWORKS = ['nextjs-app-router', 'express', 'react', 'web-component'] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export interface SnippetInput {
  framework: Framework;
  dashboardId: string;
  /** Expression in the host's server code that yields the tenant id of the signed-in user. */
  tenantExpr?: string;
}

export interface SnippetFile {
  path: string;
  language: string;
  code: string;
}

/**
 * A dotted path on the server-verified `user` object, e.g. `user.tenantId`. Anything else would be
 * pasted into code, and request data (`req.body.tenant`) must never become the tenant.
 */
const EXPR = /^user(\.[A-Za-z_$][\w$]*){1,4}$/;

/** The host's own server mint helper: tenant from the session, key from env, never from the request. */
function serverMint(tenantExpr: string): string {
  return `const NOESIS_URL = process.env.NOESIS_BASE_URL ?? '${DEFAULT_API_URL}';

// Call only after you have verified the signed-in user on YOUR server.
// The tenant comes from that session, never from the request body or query string.
// Replace with your own signed-in user type.
type SessionUser = { id: string; tenantId: string | number };

export async function mintNoesisToken(user: SessionUser) {
  const res = await fetch(new URL('/api/v1/embed-tokens', NOESIS_URL), {
    method: 'POST',
    headers: {
      authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`, // server env only
      'content-type': 'application/json',
    },
    redirect: 'error',
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue: ${tenantExpr},
      userId: user.id,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(\`Noesis token mint failed: \${res.status}\`); // log status only
  return (await res.json()) as { token: string; expiresAt: string };
}`;
}

const CLIENT_GET_TOKEN = `async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}`;

function reactComponent(dashboardId: string, useClient: boolean): string {
  return `${useClient ? "'use client';\n\n" : ''}import { NoesisDashboard } from 'noesis-embed/react';

${CLIENT_GET_TOKEN}

export function AnalyticsDashboard() {
  return (
    <NoesisDashboard
      dashboardId="${dashboardId}"
      baseUrl="${DEFAULT_API_URL}"
      getToken={getToken}
      height={640}
    />
  );
}`;
}

export function embedSnippet(input: SnippetInput): { files: SnippetFile[]; env: string[]; steps: string[] } {
  if (!(FRAMEWORKS as readonly string[]).includes(input.framework)) {
    throw new ToolError(`framework must be one of ${FRAMEWORKS.join(', ')}`);
  }
  if (!Uuid.safeParse(input.dashboardId).success) throw new ToolError('dashboardId must be a UUID');
  const tenantExpr = input.tenantExpr ?? 'user.tenantId';
  if (!EXPR.test(tenantExpr)) throw new ToolError('tenantExpr must be a path on the signed-in user, such as user.tenantId or user.org.id');
  const id = input.dashboardId;
  const files: SnippetFile[] = [];

  switch (input.framework) {
    case 'nextjs-app-router':
      files.push(
        { path: 'lib/noesis.ts', language: 'ts', code: `import 'server-only';\n\n${serverMint(tenantExpr)}` },
        {
          path: 'app/api/noesis-token/route.ts',
          language: 'ts',
          code: `import { mintNoesisToken } from '@/lib/noesis';
import { getCurrentUser } from '@/lib/auth'; // your session helper

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  // Same-origin callers only.
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return new Response(null, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  const { token, expiresAt } = await mintNoesisToken(user);
  return Response.json({ token, expiresAt }, { headers: { 'Cache-Control': 'no-store' } });
}`,
        },
        { path: 'app/dashboard/AnalyticsDashboard.tsx', language: 'tsx', code: reactComponent(id, true) },
      );
      break;
    case 'express':
      files.push(
        { path: 'server/noesis.ts', language: 'ts', code: serverMint(tenantExpr) },
        {
          path: 'server/routes/noesis-token.ts',
          language: 'ts',
          code: `import { Router } from 'express';
import { mintNoesisToken } from '../noesis';
import { requireUser } from '../auth'; // your middleware that sets req.user from the session

export const noesisToken = Router();

noesisToken.post('/api/noesis-token', requireUser, async (req, res) => {
  // Same-origin callers only.
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return res.sendStatus(403);
  // The tenant comes from req.user (the session), never from req.body or req.query.
  const { token, expiresAt } = await mintNoesisToken(req.user);
  res.set('Cache-Control', 'no-store').json({ token, expiresAt });
});`,
        },
        { path: 'client/AnalyticsDashboard.tsx', language: 'tsx', code: reactComponent(id, false) },
      );
      break;
    case 'react':
      files.push({ path: 'src/AnalyticsDashboard.tsx', language: 'tsx', code: reactComponent(id, false) });
      break;
    case 'web-component':
      files.push({
        path: 'dashboard.html',
        language: 'html',
        code: `<script type="module">
  import 'noesis-embed';

  const el = document.querySelector('noesis-dashboard');
  // The SDK calls getToken on load and before each token expires.
  el.getToken = async () => {
    const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
    if (!res.ok) throw new Error('Could not get a dashboard token.');
    return (await res.json()).token;
  };
</script>
<noesis-dashboard dashboard-id="${id}" base-url="${DEFAULT_API_URL}" height="640"></noesis-dashboard>`,
      });
      break;
  }

  const serverSide = input.framework === 'nextjs-app-router' || input.framework === 'express';
  return {
    files,
    env: serverSide ? ['NOESIS_API_KEY=nk_... (server only)', `NOESIS_DASHBOARD_ID=${id}`] : [],
    steps: [
      'npm install noesis-embed',
      ...(serverSide ? [] : ['Add a POST /api/noesis-token route on your server (embed_snippet with framework nextjs-app-router or express).']),
      'Publish the dashboard in the Noesis console.',
      'Add your site origin under Settings → Embed settings → Allowed origins.',
      'Never send NOESIS_API_KEY to the browser or accept the tenant from the client.',
    ],
  };
}
