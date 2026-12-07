import { describe, expect, it, vi } from 'vitest';
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: vi.fn() }));
import { isStudioWaitlistAdmin } from './waitlist-admin';

describe('isStudioWaitlistAdmin', () => {
  it('requires workspace owner role', () => {
    expect(isStudioWaitlistAdmin('rushilsalian13@gmail.com', false, {})).toBe(false);
  });

  it('allows default studio owner when NOESIS_STUDIO_ADMIN_EMAILS is unset', () => {
    expect(isStudioWaitlistAdmin('RushilSalian13@gmail.com', true, {})).toBe(true);
    expect(isStudioWaitlistAdmin('customer@example.com', true, {})).toBe(false);
  });

  it('enforces explicit NOESIS_STUDIO_ADMIN_EMAILS allowlist when set', () => {
    const env = { NOESIS_STUDIO_ADMIN_EMAILS: 'founder@noesis.in, ops@noesis.in' };
    expect(isStudioWaitlistAdmin('ops@noesis.in', true, env)).toBe(true);
    expect(isStudioWaitlistAdmin('rushilsalian13@gmail.com', true, env)).toBe(false);
  });
});
