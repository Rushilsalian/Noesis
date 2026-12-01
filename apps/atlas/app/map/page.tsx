import { redirect } from 'next/navigation';
import { createServerSupabase } from '@noesis/db/server';

export const dynamic = 'force-dynamic';

export default async function MapPage() {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect('/sign-in?next=%2Fmap');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <section className="rounded-lg border border-border p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Map arrives in Phase 4</h1>
        <p className="mt-2 text-sm text-muted">
          Signed in as <span className="font-medium text-foreground">{data.user.email}</span>
        </p>
      </section>
      <form action="/auth/sign-out" method="post">
        <button
          type="submit"
          className="min-h-11 rounded-md border border-border px-5 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
