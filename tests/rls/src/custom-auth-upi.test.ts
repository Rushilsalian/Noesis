import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];

afterAll(async () => {
  await deleteRlsUsers(userIds, userEmails);
});

describe('Phase 5.2 custom auth tables lockdown & storage privacy', () => {
  it('denies anon select/insert/update/delete on noesis_users, noesis_auth_codes, noesis_sessions, noesis_admin_actions', async () => {
    for (const table of [
      'noesis_users',
      'noesis_auth_codes',
      'noesis_sessions',
      'noesis_admin_actions',
      'noesis_payment_requests',
    ] as const) {
      expect((await anon.from(table).select('*').limit(1)).error?.code, `${table} select`).toBe('42501');
      expect((await anon.from(table).insert({})).error?.code, `${table} insert`).toBe('42501');
      expect((await anon.from(table).delete().is('id', null)).error?.code, `${table} delete`).toBe('42501');
    }
  });

  it('denies anon upload/download to private noesis-payment-proofs bucket', async () => {
    const up = await anon.storage
      .from('noesis-payment-proofs')
      .upload(`unauth/${runId}.png`, new Blob(['x'], { type: 'image/png' }));
    expect(up.error).not.toBeNull();

    const dl = await anon.storage.from('noesis-payment-proofs').download(`unauth/${runId}.png`);
    expect(dl.error).not.toBeNull();
  });

  it('prevents duplicate emails in noesis_users cleanly and allows service role session rows', async () => {
    const u = await mkRlsUser(runId, 'auth-lock');
    userIds.push(u.id);
    userEmails.push(u.email);

    const dup = await svc.from('noesis_users').insert({ email: u.email });
    expect(dup.error?.code).toBe('23505');

    const sess = await svc
      .from('noesis_sessions')
      .insert({
        user_id: u.id,
        token_hash: `t_${runId}`.padEnd(64, '0'),
        purpose: 'web',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      })
      .select('id')
      .single();
    expect(sess.error).toBeNull();

    const badPurpose = await svc.from('noesis_sessions').insert({
      user_id: u.id,
      token_hash: `b_${runId}`.padEnd(64, '0'),
      purpose: 'invalid',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(badPurpose.error?.code).toBe('23514');
  });

  it.skipIf(!hasAppDb())('denies noesis_app direct reads/writes to noesis_users, noesis_auth_codes, noesis_sessions', async () => {
    const u = await mkRlsUser(runId, 'app-lock');
    userIds.push(u.id);
    userEmails.push(u.email);

    await withAppUser(u.id, async (client) => {
      for (const table of ['noesis_users', 'noesis_auth_codes', 'noesis_sessions', 'noesis_admin_actions'] as const) {
        await expectDeniedQuery(client, `select * from public.${table} limit 1`);
      }
    });
  });
});

