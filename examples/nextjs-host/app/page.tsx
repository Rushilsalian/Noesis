import { DEMO_TENANTS, sessionSecret, type DemoTenant } from '../lib/session';
import { signIn } from './actions';

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <section style={{ maxWidth: 560 }}>
      <h1>Sign in (demo)</h1>
      <p>
        Pick a demo tenant. Your server mints a Noesis embed token for that tenant only, so each tenant sees
        different data in the same dashboard.
      </p>
      {error || !sessionSecret() ? (
        <p role="alert">Sign-in is unavailable: check DEMO_SESSION_SECRET (at least 32 characters).</p>
      ) : null}
      {(Object.keys(DEMO_TENANTS) as DemoTenant[]).map((t) => (
        <form action={signIn} key={t} style={{ marginBottom: 8 }}>
          <input type="hidden" name="tenant" value={t} />
          <button type="submit">Sign in as {DEMO_TENANTS[t].label}</button>
        </form>
      ))}
    </section>
  );
}
