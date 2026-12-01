import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { createServerSupabase } from '@noesis/db/server';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/sign-in?next=/app');
  return <>{children}</>;
}
