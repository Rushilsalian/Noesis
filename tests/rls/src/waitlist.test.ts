import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;
const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

const userIds: string[] = [];
const waitlistIds: string[] = [];

async function mkAuthedClient(): Promise<SupabaseClient> {
  const email = `noesis-rls+${runId}-waitlist@example.com`;
  const { data, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { noesis_test: true },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  userIds.push(data.user.id);
  appendFileSync(USER_ID_FILE, `${data.user.id}\n`);

  const link = await svc.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error || !link.data.properties?.hashed_token) {
    throw new Error(`generateLink failed: ${link.error?.message}`);
  }
  const client: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);
  const otp = await client.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: 'magiclink',
  });
  if (otp.error || !otp.data.session) throw new Error(`verifyOtp failed: ${otp.error?.message}`);
  return client;
}

afterAll(async () => {
  if (waitlistIds.length > 0) {
    await svc.from('noesis_waitlist').delete().in('id', waitlistIds);
  }
  for (const id of userIds) {
    await svc.auth.admin.deleteUser(id).catch(() => undefined);
  }
});

describe('noesis_waitlist RLS & constraints', () => {
  it('blocks anon and authenticated reads/writes on noesis_waitlist', async () => {
    const authed = await mkAuthedClient();

    const anonSelect = await anon.from('noesis_waitlist').select('*');
    expect(anonSelect.error).not.toBeNull();

    const anonInsert = await anon.from('noesis_waitlist').insert({
      product_slug: 'terra',
      email: `anon-${runId}@example.com`,
      consent: true,
    });
    expect(anonInsert.error).not.toBeNull();

    const authSelect = await authed.from('noesis_waitlist').select('*');
    expect(authSelect.error).not.toBeNull();

    const authInsert = await authed.from('noesis_waitlist').insert({
      product_slug: 'terra',
      email: `auth-${runId}@example.com`,
      consent: true,
    });
    expect(authInsert.error).not.toBeNull();
  });

  it('allows service_role insert, enforces unique (product_slug, email) and consent=true', async () => {
    const email = `partner-${runId}@example.com`;
    const first = await svc
      .from('noesis_waitlist')
      .insert({ product_slug: 'terra', email, name: 'Test', consent: true })
      .select('id')
      .single();
    expect(first.error).toBeNull();
    if (first.data?.id) waitlistIds.push(first.data.id as string);

    const dup = await svc
      .from('noesis_waitlist')
      .insert({ product_slug: 'terra', email, consent: true });
    expect(dup.error?.code).toBe('23505');

    const noConsent = await svc
      .from('noesis_waitlist')
      .insert({ product_slug: 'nook', email, consent: false });
    expect(noConsent.error).not.toBeNull();
  });
});

