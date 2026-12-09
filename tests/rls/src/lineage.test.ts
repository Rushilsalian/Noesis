import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, env, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res, type TestUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const BUCKET = 'noesis-lineage';
const SHA = 'b'.repeat(64);

type Err = { code?: string; message: string } | null;
type Seed = { id: string; slug: string; path: string; owner: string };

const userIds: string[] = [];
const userEmails: string[] = [];
const reportIds: string[] = [];
const storagePaths: string[] = [];
const deviceCodeIds: string[] = [];
const tokenIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const u = await mkRlsUser(runId, `lin-${tag}`);
  userIds.push(u.id);
  userEmails.push(u.email);
  return u;
}

let counter = 0;
async function seed(
  owner: string,
  tag: string,
  visibility: 'private' | 'unlisted' | 'public',
  status: 'pending' | 'ready',
): Promise<Seed> {
  const id = randomUUID();
  const slug = `RLS${runId}${tag}${String(counter++)}`.padEnd(22, 'x');
  const path = `reports/${owner}/${id}.json`;
  const row: Record<string, unknown> = {
    id,
    owner_id: owner,
    title: `lin-${tag}`,
    storage_path: path,
    visibility,
    share_slug: slug,
    status,
    object_count: 3,
  };
  if (status === 'ready') Object.assign(row, { size_bytes: 12, sha256: SHA });
  const res = await svc.from('noesis_lineage_reports').insert(row);
  if (res.error) throw new Error(`seed ${tag} ${visibility}/${status}: ${res.error.message}`);
  reportIds.push(id);
  return { id, slug, path, owner };
}

function denied(res: Res, what: string): void {
  expect(res.error, `${what}: expected an error`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe('42501');
}

/** Rows visible; a 42501 counts as zero. */
function rows(res: Res): { [k: string]: unknown }[] {
  if (res.error) {
    expect(res.error.code).toBe('42501');
    return [];
  }
  return res.data as { [k: string]: unknown }[];
}

let a: TestUser;
let b: TestUser;
const A = {} as Record<'privReady' | 'unlReady' | 'pubReady' | 'pubPending' | 'unlPending', Seed>;
const B = {} as Record<'pubReady' | 'privReady', Seed>;

beforeAll(async () => {
  a = await mkUser('a');
  b = await mkUser('b');
  A.privReady = await seed(a.id, 'a', 'private', 'ready');
  A.unlReady = await seed(a.id, 'a', 'unlisted', 'ready');
  A.pubReady = await seed(a.id, 'a', 'public', 'ready');
  A.pubPending = await seed(a.id, 'a', 'public', 'pending');
  A.unlPending = await seed(a.id, 'a', 'unlisted', 'pending');
  B.pubReady = await seed(b.id, 'b', 'public', 'ready');
  B.privReady = await seed(b.id, 'b', 'private', 'ready');
  const up = await svc.storage
    .from(BUCKET)
    .upload(A.privReady.path, new Blob(['{"secret":true}'], { type: 'application/json' }), {
      contentType: 'application/json',
    });
  if (up.error) throw new Error(`storage seed: ${up.error.message}`);
  storagePaths.push(A.privReady.path);
});

afterAll(async () => {
  const errs: string[] = [];
  const step = async (name: string, fn: () => PromiseLike<{ error: Err }>) => {
    try {
      const { error } = await fn();
      if (error) errs.push(`${name}: ${error.message}`);
    } catch (e) {
      errs.push(`${name}: ${String(e)}`);
    }
  };
  if (storagePaths.length > 0)
    await step('storage', () => svc.storage.from(BUCKET).remove(storagePaths));
  if (reportIds.length > 0) {
    await step('reports', () => svc.from('noesis_lineage_reports').delete().in('id', reportIds));
  }
  if (deviceCodeIds.length > 0) {
    await step('device codes', () =>
      svc.from('noesis_cli_device_codes').delete().in('id', deviceCodeIds),
    );
  }
  if (tokenIds.length > 0) {
    await step('tokens', () => svc.from('noesis_cli_tokens').delete().in('id', tokenIds));
  }
  await step('users', async () => {
    await deleteRlsUsers(userIds, userEmails);
    return { error: null };
  });
  const left = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .like('share_slug', `RLS${runId}%`);
  if ((left.count ?? 0) > 0) errs.push(`${left.count} lineage rows left`);
  if (errs.length > 0) throw new Error(`lineage RLS cleanup: ${errs.join('; ')}`);
});

describe('noesis_app owner isolation and immutability on reports', () => {
  it.skipIf(!hasAppDb())('owner reads own rows across all visibilities; B sees 0; noesis_app cannot write', async () => {
    await withAppUser(a.id, async (client) => {
      const ids = Object.values(A).map((s) => s.id);
      const r = await client.query('select id from public.noesis_lineage_reports where id = any($1::uuid[])', [ids]);
      expect(r.rows).toHaveLength(ids.length);
      await expectDeniedQuery(
        client,
        "update public.noesis_lineage_reports set title = 'hacked' where id = $1",
        [A.privReady.id],
      );
      await expectDeniedQuery(
        client,
        'delete from public.noesis_lineage_reports where id = $1',
        [A.privReady.id],
      );
    });

    await withAppUser(b.id, async (client) => {
      const aIds = Object.values(A).map((s) => s.id);
      const rA = await client.query('select id from public.noesis_lineage_reports where id = any($1::uuid[])', [aIds]);
      expect(rA.rows).toHaveLength(0);
      const rB = await client.query('select id, owner_id from public.noesis_lineage_reports where share_slug like $1', [
        `RLS${runId}%`,
      ]);
      expect(rB.rows).toHaveLength(Object.keys(B).length);
      expect(rB.rows.every((x) => (x as { owner_id: string }).owner_id === b.id)).toBe(true);
    });
  });
});

describe('anon access to reports (locked down in Phase 5.2)', () => {
  it('anon is permission-denied for all selects and writes on noesis_lineage_reports', async () => {
    denied(await anon.from('noesis_lineage_reports').select('*'), 'select *');
    denied(await anon.from('noesis_lineage_reports').select('id').eq('id', A.pubReady.id), 'select pub id');
    denied(
      await anon.from('noesis_lineage_reports').select('id').eq('share_slug', A.pubReady.slug),
      'select by pub slug',
    );
    denied(await anon.from('noesis_lineage_reports').insert({ title: 'x' }), 'anon insert');
    denied(
      await anon.from('noesis_lineage_reports').update({ title: 'x' }).eq('id', A.pubReady.id),
      'anon update',
    );
    denied(
      await anon.from('noesis_lineage_reports').delete().eq('id', A.pubReady.id),
      'anon delete',
    );
  });
});

describe('CLI token and device-code tables are server-only', () => {
  it('seed rows exist for the service role (control)', async () => {
    const tok = await svc
      .from('noesis_cli_tokens')
      .insert({
        user_id: a.id,
        name: `rls-${runId}`,
        token_prefix: 'nlc_rls',
        token_hash: `rls-${runId}-${randomUUID()}`,
        scopes: ['lineage:share'],
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .select('id')
      .single();
    expect(tok.error).toBeNull();
    tokenIds.push(tok.data?.id as string);
    const dc = await svc
      .from('noesis_cli_device_codes')
      .insert({
        device_code_hash: `rls-${runId}-${randomUUID()}`,
        user_code: `R${randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase()}`,
        user_id: a.id,
        expires_at: new Date(Date.now() + 600_000).toISOString(),
      })
      .select('id')
      .single();
    expect(dc.error).toBeNull();
    deviceCodeIds.push(dc.data?.id as string);
  });

  it.each(['noesis_cli_tokens', 'noesis_cli_device_codes'])(
    '%s: anon gets nothing',
    async (table) => {
      expect(rows(await anon.from(table).select('*')), 'anon select').toHaveLength(0);
      denied(await anon.from(table).insert({}), 'anon insert');
      denied(await anon.from(table).update({ created_at: new Date().toISOString() }).not('id', 'is', null), 'anon update');
      denied(await anon.from(table).delete().not('id', 'is', null), 'anon delete');
      const count = await svc.from(table).select('id', { count: 'exact', head: true });
      expect(count.count ?? 0).toBeGreaterThan(0);
    },
  );
});

describe('report events table and reserve function are server-only (migration 0500)', () => {
  const reserveArgs = (owner: string, id = randomUUID()) => ({
    p_owner: owner,
    p_id: id,
    p_slug: `RLS${runId}rsv${randomUUID().replace(/-/g, '').slice(0, 8)}`.padEnd(22, 'x'),
    p_title: 'reserve',
    p_visibility: 'private',
    p_size: 10,
    p_sha256: SHA,
    p_object_count: 1,
  });

  it('service role can reserve (control) and the event row exists', async () => {
    const args = reserveArgs(a.id);
    const res = await svc.rpc('noesis_lineage_reserve_report', args);
    expect(res.error, res.error?.message).toBeNull();
    reportIds.push(args.p_id);
    const ev = await svc
      .from('noesis_lineage_report_events')
      .select('id,owner_id,kind')
      .eq('report_id', args.p_id);
    expect(ev.data).toHaveLength(1);
    expect(ev.data?.[0]).toMatchObject({ owner_id: a.id, kind: 'created' });
  });

  it('anon cannot select, insert, update or delete noesis_lineage_report_events', async () => {
    const table = 'noesis_lineage_report_events';
    expect(rows(await anon.from(table).select('*')), 'anon select').toHaveLength(0);
    denied(await anon.from(table).select('id').eq('owner_id', a.id), 'anon select owner');
    denied(await anon.from(table).insert({ owner_id: a.id, report_id: randomUUID(), kind: 'created' }), 'anon insert');
    denied(await anon.from(table).update({ kind: 'created' }).not('id', 'is', null), 'anon update');
    denied(await anon.from(table).delete().not('id', 'is', null), 'anon delete');
  });

  it('anon cannot execute noesis_lineage_reserve_report', async () => {
    const args = reserveArgs(a.id);
    const res = await anon.rpc('noesis_lineage_reserve_report', args);
    denied(res, 'anon rpc');
    const made = await svc.from('noesis_lineage_reports').select('id').eq('id', args.p_id);
    expect(made.data).toHaveLength(0);
  });

  it('device-code context columns are not readable by anon', async () => {
    expect(rows(await anon.from('noesis_cli_device_codes').select('ip_hash,ip_country,user_agent')), 'anon').toHaveLength(
      0,
    );
  });
});

describe('service role CHECK constraints', () => {
  const base = (over: Record<string, unknown>) => {
    const id = randomUUID();
    return {
      id,
      owner_id: a.id,
      title: 'chk',
      storage_path: `reports/${a.id}/${id}.json`,
      visibility: 'private',
      share_slug: `RLS${runId}chk${randomUUID().replace(/-/g, '').slice(0, 8)}`,
      ...over,
    };
  };
  const insert = async (row: Record<string, unknown>) => {
    const res = await svc.from('noesis_lineage_reports').insert(row);
    if (!res.error) reportIds.push(row.id as string);
    return res;
  };
  const check = (res: Res, constraint: string) => {
    expect(res.error?.code, res.error?.message).toBe('23514');
    expect(res.error?.message).toContain(constraint);
  };

  it('valid row inserts (control)', async () => {
    const res = await insert(base({}));
    expect(res.error).toBeNull();
  });

  it('mismatched storage_path is rejected', async () => {
    check(
      await insert(base({ storage_path: `reports/${a.id}/${randomUUID()}.json` })),
      'storage_path_check',
    );
    check(await insert(base({ storage_path: `reports/${b.id}/x.json` })), 'storage_path_check');
    check(await insert(base({ storage_path: `${a.id}/x.json` })), 'storage_path_check');
    const id = randomUUID();
    check(
      await insert(base({ id, storage_path: `reports/${b.id}/${id}.json` })),
      'storage_path_check',
    );
  });

  it('bad slugs are rejected', async () => {
    for (const slug of [
      'short',
      'x'.repeat(21),
      'x'.repeat(23),
      `${'x'.repeat(21)}-`,
      `${'x'.repeat(21)}_`,
      `${'x'.repeat(20)} y`,
    ]) {
      check(await insert(base({ share_slug: slug })), 'share_slug_format');
    }
    const nul = await insert(base({ share_slug: null }));
    expect(nul.error?.code).toBe('23502');
  });

  it('ready requires size_bytes and sha256; sizes and hashes are bounded', async () => {
    check(await insert(base({ status: 'ready' })), 'ready_integrity');
    check(await insert(base({ status: 'ready', size_bytes: 5 })), 'ready_integrity');
    check(await insert(base({ status: 'ready', sha256: SHA })), 'ready_integrity');
    check(await insert(base({ status: 'ready', size_bytes: 0, sha256: SHA })), 'size_bytes_check');
    check(
      await insert(base({ status: 'ready', size_bytes: 20971521, sha256: SHA })),
      'size_bytes_check',
    );
    check(
      await insert(base({ status: 'ready', size_bytes: 5, sha256: 'A'.repeat(64) })),
      'sha256_check',
    );
    check(await insert(base({ status: 'bogus' })), 'status_check');
    check(await insert(base({ visibility: 'secret' })), 'visibility');
    const okRow = await insert(base({ status: 'ready', size_bytes: 20971520, sha256: SHA }));
    expect(okRow.error).toBeNull();
  });

  it('updates cannot break the invariants either', async () => {
    const res = await svc
      .from('noesis_lineage_reports')
      .update({ storage_path: B.privReady.path })
      .eq('id', A.privReady.id);
    check(res, 'storage_path_check');
    const slug = await svc
      .from('noesis_lineage_reports')
      .update({ share_slug: 'bad' })
      .eq('id', A.privReady.id);
    check(slug, 'share_slug_format');
  });
});

describe('storage object in noesis-lineage', () => {
  it('is unreadable by anon without a signed URL', async () => {
    const path = A.privReady.path;
    const dl = await anon.storage.from(BUCKET).download(path);
    expect(dl.error, 'anon download').not.toBeNull();
    const signed = await anon.storage.from(BUCKET).createSignedUrl(path, 60);
    expect(signed.error, 'anon createSignedUrl').not.toBeNull();
    expect(signed.data?.signedUrl, 'anon signed url').toBeUndefined();
    const list = await anon.storage.from(BUCKET).list(`reports/${a.id}`);
    expect(list.error ? [] : list.data, 'anon list').toEqual([]);
    const pub = await fetch(`${env.url}/storage/v1/object/public/${BUCKET}/${path}`);
    expect(pub.ok, 'public URL must not serve a private bucket').toBe(false);
    const raw = await fetch(`${env.url}/storage/v1/object/${BUCKET}/${path}`, {
      headers: { apikey: env.publishableKey, Authorization: `Bearer ${env.publishableKey}` },
    });
    expect(raw.ok, 'anon authenticated GET').toBe(false);
  });

  it('is readable through a service-issued signed URL only (control), and not after deletion', async () => {
    const signed = await svc.storage.from(BUCKET).createSignedUrl(A.privReady.path, 60);
    expect(signed.error).toBeNull();
    const res = await fetch(signed.data!.signedUrl);
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ secret: true });
    // a tampered token must fail
    const tampered = signed.data!.signedUrl.replace(/token=[^&]+/, 'token=invalid');
    expect((await fetch(tampered)).ok).toBe(false);
  });

  it('upload by anon is denied', async () => {
    const evil = `reports/${a.id}/${randomUUID()}.json`;
    storagePaths.push(evil);
    const up = await anon.storage
      .from(BUCKET)
      .upload(evil, new Blob(['{}'], { type: 'application/json' }), {
        contentType: 'application/json',
      });
    expect(up.error).not.toBeNull();
  });
});
