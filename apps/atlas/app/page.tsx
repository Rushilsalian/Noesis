import Link from 'next/link';
import { createServerSupabase } from '@noesis/db/server';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  const signedIn = Boolean(data.user);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Noesis Atlas</h1>
      <p className="text-muted-foreground">Real-estate market maps and trends.</p>
      <div>
        <Link
          href={signedIn ? '/map' : '/sign-in'}
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {signedIn ? 'Open map' : 'Sign in'}
        </Link>
      </div>
    </main>
  );
}
