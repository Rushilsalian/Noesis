import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];
const waitlistIds: string[] = [];

afterAll(async () => {
  if (waitlistIds.length > 0) {
    await svc.from('noesis_waitlist').delete().in('id', waitlistIds);
  }
  await deleteRlsUsers(userIds, userEmails);
});

describe('noesis_waitlist RLS & constraints', () => {
  it('blocks anon reads/writes on noesis_waitlist', async () => {
    const anonSelect = await anon.from('noesis_waitlist').select('*');
    expect(anonSelect.error).not.toBeNull();
    expect(anonSelect.error?.code).toBe('42501');

    const anonInsert = await anon.from('noesis_waitlist').insert({
      product_slug: 'terra',
      email: `anon-${runId}@example.com`,
      consent: true,
    });
    expect(anonInsert.error).not.toBeNull();
    expect(anonInsert.error?.code).toBe('42501');
  });

  it.skipIf(!hasAppDb())('blocks noesis_app reads/writes on noesis_waitlist', async () => {
    const u = await mkRlsUser(runId, 'waitlist');
    userIds.push(u.id);
    userEmails.push(u.email);

    await withAppUser(u.id, async (client) => {
      await expectDeniedQuery(client, 'select * from public.noesis_waitlist');
      await expectDeniedQuery(
        client,
        "insert into public.noesis_waitlist (product_slug, email, consent) values ('terra', $1, true)",
        [`app-${runId}@example.com`],
      );
    });
  });

  it('allows service_role insert, enforces unique (product_slug, email) and consent=true', async () => {
    const email = `waitlist-${runId}@example.com`;
    const ins = await svc
      .from('noesis_waitlist')
      .insert({
        product_slug: 'patchwire',
        email,
        role: 'Data engineer',
        company: 'Noesis Test',
        source: 'marketing',
        consent: true,
      })
      .select('id')
      .single();

    expect(ins.error).toBeNull();
    if (ins.data?.id) waitlistIds.push(ins.data.id as string);

    const dup = await svc.from('noesis_waitlist').insert({
      product_slug: 'patchwire',
      email,
      consent: true,
    });
    expect(dup.error?.code).toBe('23505');

    const noConsent = await svc.from('noesis_waitlist').insert({
      product_slug: 'terra',
      email: `noconsent-${runId}@example.com`,
      consent: false,
    });
    expect(noConsent.error?.code).toBe('23514');
  });
});
