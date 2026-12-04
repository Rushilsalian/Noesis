import { DEMO_TENANTS, sessionSecret, type DemoTenant } from '../lib/session';
import { signIn } from './actions';

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="signin">
      <section className="signin-hero" aria-label="About Tallyfold">
        <div className="logo">
          <span className="logo-mark" aria-hidden>
            T
          </span>
          Tallyfold
        </div>
        <div>
          <h2>Every order, every channel, one clear view.</h2>
          
          <blockquote>
            Tallyfold is a fictional order-operations product. Its analytics are Noesis dashboards embedded with the
            React SDK, filtered to your own customers on the server.
          </blockquote>
        </div>
      </section>
      <section className="signin-panel">
        <div className="card signin-card">
          <h1>Sign in (demo)</h1>
          <p>
            Pick a demo tenant. This app&apos;s server mints a Noesis embed token for that tenant only, so each
            tenant sees different data in the same dashboard.
          </p>
          {error || !sessionSecret() ? (
            <p className="alert" role="alert">
              Sign-in is unavailable: check DEMO_SESSION_SECRET (at least 32 characters).
            </p>
          ) : null}
          {(Object.keys(DEMO_TENANTS) as DemoTenant[]).map((t) => (
            <form action={signIn} key={t}>
              <input type="hidden" name="tenant" value={t} />
              <button type="submit" className={t === 'acme' ? 'btn btn-primary' : 'btn'}>
                Sign in as {DEMO_TENANTS[t].label}
              </button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
