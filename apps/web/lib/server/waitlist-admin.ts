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

const DEFAULT_ADMIN_EMAIL = 'rushilsalian13@gmail.com';

/**
 * Checks whether the signed-in user is permitted to inspect the studio-wide `noesis_waitlist`.
 * Requires BOTH workspace `owner` membership AND a verified email matching `NOESIS_STUDIO_ADMIN_EMAILS`
 * (or `BILLING_ADMIN_EMAIL` / `DEFAULT_ADMIN_EMAIL` when unset), so regular SaaS tenants cannot read
 * other products' waitlist signups.
 */
export function isStudioWaitlistAdmin(
  userEmail: string | null | undefined,
  isWorkspaceOwner: boolean,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!isWorkspaceOwner || !userEmail) return false;
  const normalized = userEmail.trim().toLowerCase();
  if (!normalized) return false;

  const rawList = env.NOESIS_STUDIO_ADMIN_EMAILS?.trim();
  const allowed = rawList
    ? rawList
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    : [(env.BILLING_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL).toLowerCase()];

  return allowed.includes(normalized);
}

/** Reads `noesis_waitlist` via the service client after explicit owner/admin authorization. */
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
