'use client';

import { NoesisDashboard } from '@noesis/embed/react';

/** Asks this app's server for a fresh token. The SDK calls it on load and before expiry. */
async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}

export function DashboardClient({
  dashboardId,
  baseUrl,
  initialToken,
}: {
  dashboardId: string;
  baseUrl: string;
  /** First token minted during server render; getToken handles refreshes (and the first token if null). */
  initialToken: string | null;
}) {
  return (
    <NoesisDashboard
      dashboardId={dashboardId}
      baseUrl={baseUrl}
      {...(initialToken ? { token: initialToken } : {})}
      getToken={getToken}
      height={720}
    />
  );
}
