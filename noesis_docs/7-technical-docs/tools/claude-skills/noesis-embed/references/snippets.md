# Integration snippets

Generated from the `embed_snippet` tool of `packages/embed-mcp` (same templates). Replace the placeholder dashboard id and the `user.tenantId` expression with the app's own.

## nextjs-app-router

`lib/noesis.ts`

```ts
import 'server-only';

const NOESIS_URL = process.env.NOESIS_BASE_URL ?? 'https://app.usenoesis.dev';

// Call only after you have verified the signed-in user on YOUR server.
// The tenant comes from that session, never from the request body or query string.
// Replace with your own signed-in user type.
type SessionUser = { id: string; tenantId: string | number };

export async function mintNoesisToken(user: SessionUser) {
  const res = await fetch(new URL('/api/v1/embed-tokens', NOESIS_URL), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.NOESIS_API_KEY}`, // server env only
      'content-type': 'application/json',
    },
    redirect: 'error',
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue: user.tenantId,
      userId: user.id,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Noesis token mint failed: ${res.status}`); // log status only
  return (await res.json()) as { token: string; expiresAt: string };
}
```

`app/api/noesis-token/route.ts`

```ts
import { mintNoesisToken } from '@/lib/noesis';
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
}
```

`app/dashboard/AnalyticsDashboard.tsx`

```tsx
'use client';

import { NoesisDashboard } from 'noesis-embed/react';

async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}

export function AnalyticsDashboard() {
  return (
    <NoesisDashboard
      dashboardId="00000000-0000-4000-8000-000000000000"
      baseUrl="https://app.usenoesis.dev"
      getToken={getToken}
      height={640}
    />
  );
}
```

Env: `NOESIS_API_KEY=nk_... (server only)`, `NOESIS_DASHBOARD_ID=00000000-0000-4000-8000-000000000000`

## express

`server/noesis.ts`

```ts
const NOESIS_URL = process.env.NOESIS_BASE_URL ?? 'https://app.usenoesis.dev';

// Call only after you have verified the signed-in user on YOUR server.
// The tenant comes from that session, never from the request body or query string.
// Replace with your own signed-in user type.
type SessionUser = { id: string; tenantId: string | number };

export async function mintNoesisToken(user: SessionUser) {
  const res = await fetch(new URL('/api/v1/embed-tokens', NOESIS_URL), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.NOESIS_API_KEY}`, // server env only
      'content-type': 'application/json',
    },
    redirect: 'error',
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue: user.tenantId,
      userId: user.id,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Noesis token mint failed: ${res.status}`); // log status only
  return (await res.json()) as { token: string; expiresAt: string };
}
```

`server/routes/noesis-token.ts`

```ts
import { Router } from 'express';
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
});
```

`client/AnalyticsDashboard.tsx`

```tsx
import { NoesisDashboard } from 'noesis-embed/react';

async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}

export function AnalyticsDashboard() {
  return (
    <NoesisDashboard
      dashboardId="00000000-0000-4000-8000-000000000000"
      baseUrl="https://app.usenoesis.dev"
      getToken={getToken}
      height={640}
    />
  );
}
```

Env: `NOESIS_API_KEY=nk_... (server only)`, `NOESIS_DASHBOARD_ID=00000000-0000-4000-8000-000000000000`

## react

`src/AnalyticsDashboard.tsx`

```tsx
import { NoesisDashboard } from 'noesis-embed/react';

async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}

export function AnalyticsDashboard() {
  return (
    <NoesisDashboard
      dashboardId="00000000-0000-4000-8000-000000000000"
      baseUrl="https://app.usenoesis.dev"
      getToken={getToken}
      height={640}
    />
  );
}
```

## web-component

`dashboard.html`

```html
<script type="module">
  import 'noesis-embed';

  const el = document.querySelector('noesis-dashboard');
  // The SDK calls getToken on load and before each token expires.
  el.getToken = async () => {
    const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
    if (!res.ok) throw new Error('Could not get a dashboard token.');
    return (await res.json()).token;
  };
</script>
<noesis-dashboard dashboard-id="00000000-0000-4000-8000-000000000000" base-url="https://app.usenoesis.dev" height="640"></noesis-dashboard>
```
