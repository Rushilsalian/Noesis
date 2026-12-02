'use client';

import { useEffect, useRef, type DetailedHTMLProps, type HTMLAttributes } from 'react';

type DashboardElement = HTMLElement & { getToken?: () => Promise<string> };

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'noesis-dashboard': DetailedHTMLProps<HTMLAttributes<DashboardElement>, DashboardElement> & {
        'dashboard-id': string;
        'base-url': string;
        height?: string;
        token?: string;
      };
    }
  }
}

async function getToken(): Promise<string> {
  const res = await fetch('/api/noesis-token', { method: 'POST', cache: 'no-store' });
  if (!res.ok) throw new Error('Could not get a dashboard token.');
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new Error('Could not get a dashboard token.');
  return body.token;
}

export function WebComponentClient({
  dashboardId,
  baseUrl,
  initialToken,
}: {
  dashboardId: string;
  baseUrl: string;
  /** First token minted during server render; getToken handles refreshes (and the first token if null). */
  initialToken: string | null;
}) {
  const ref = useRef<DashboardElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Importing the package registers <noesis-dashboard>. It needs the DOM, so load it in the browser only.
    void import('@noesis/embed').then(() => {
      if (!cancelled && ref.current) ref.current.getToken = getToken;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <noesis-dashboard
      ref={ref}
      dashboard-id={dashboardId}
      base-url={baseUrl}
      height="720"
      {...(initialToken ? { token: initialToken } : {})}
    />
  );
}
