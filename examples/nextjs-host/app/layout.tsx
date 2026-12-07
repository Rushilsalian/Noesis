import type { ReactNode } from 'react';
import Link from 'next/link';
import { DEMO_TENANTS } from '../lib/session';
import { currentTenant } from '../lib/current';
import { signIn, signOut } from './actions';
import { NavLinks } from './nav-links';
import './globals.css';

export const metadata = {
  title: 'Tallyfold (Embed by Noesis example)',
  description: 'A fictional SaaS product embedding Noesis dashboards. Demo data only.',
};
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const tenant = await currentTenant();
  const other = tenant === 'acme' ? 'globex' : 'acme';
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <div className="demo-banner" role="note">
          DEMO: the sign-in is fake and the data is synthetic. Do not enter real credentials or data.
        </div>
        {tenant ? (
          <div className="shell">
            <aside className="sidebar">
              <Link href="/dashboard" className="logo">
                <span className="logo-mark" aria-hidden>
                  T
                </span>
                Tallyfold
              </Link>
              <NavLinks />
            </aside>
            <div className="main-col">
              <header className="topbar">
                <span className="topbar-title">Order operations</span>
                <div className="user">
                  <span className="avatar" aria-hidden>
                    {DEMO_TENANTS[tenant].label.slice(0, 1)}
                  </span>
                  <span>
                    Signed in as <strong data-testid="tenant">{DEMO_TENANTS[tenant].label}</strong> ({tenant})
                  </span>
                  <form action={signIn}>
                    <input type="hidden" name="tenant" value={other} />
                    <button type="submit" className="btn btn-sm">
                      Switch to {DEMO_TENANTS[other].label}
                    </button>
                  </form>
                  <form action={signOut}>
                    <button type="submit" className="btn btn-sm btn-ghost">
                      Sign out
                    </button>
                  </form>
                </div>
              </header>
              <main id="main" className="content">
                {children}
              </main>
            </div>
          </div>
        ) : (
          <main id="main">{children}</main>
        )}
      </body>
    </html>
  );
}
