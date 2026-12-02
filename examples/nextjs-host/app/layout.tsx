import type { ReactNode } from 'react';
import Link from 'next/link';
import { DEMO_TENANTS } from '../lib/session';
import { currentTenant } from '../lib/current';
import { signIn, signOut } from './actions';

export const metadata = { title: 'Noesis embed example (demo)' };
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const tenant = await currentTenant();
  const other = tenant === 'acme' ? 'globex' : 'acme';
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, color: '#1a1a1a' }}>
        <div style={{ background: '#fff4d6', padding: '8px 16px', fontSize: 13 }}>
          DEMO: the sign-in below is fake and the data is synthetic. Do not enter real credentials or data.
        </div>
        <header
          style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #ddd' }}
        >
          <strong>Example SaaS</strong>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/web-component">Web component</Link>
          <span style={{ marginLeft: 'auto' }}>
            {tenant ? (
              <>
                Signed in as <strong data-testid="tenant">{DEMO_TENANTS[tenant].label}</strong> ({tenant}){' '}
                <form action={signIn} style={{ display: 'inline' }}>
                  <input type="hidden" name="tenant" value={other} />
                  <button type="submit">Switch to {DEMO_TENANTS[other].label}</button>
                </form>{' '}
                <form action={signOut} style={{ display: 'inline' }}>
                  <button type="submit">Sign out</button>
                </form>
              </>
            ) : (
              'Not signed in'
            )}
          </span>
        </header>
        <main style={{ padding: 16 }}>{children}</main>
      </body>
    </html>
  );
}
