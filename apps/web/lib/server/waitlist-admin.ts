import { createServiceSupabase } from '@noesis/db/service';

export interface WaitlistAdminRow {
  id: string;
  product_slug: string;
  email: string;
  name: string | null;
  company: string | null;
  role: string | null;
  source: string | null;
  consent: boolean;
  created_at: string;
}

/** Reads `noesis_waitlist` via the service client after `requirePlatformAdmin()` authorization. */
export async function listStudioWaitlistEntries(): Promise<WaitlistAdminRow[]> {
  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_waitlist')
    .select('id, product_slug, email, name, company, role, source, consent, created_at')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    throw new Error('Failed to load waitlist entries');
  }

  return (data ?? []) as WaitlistAdminRow[];
}
