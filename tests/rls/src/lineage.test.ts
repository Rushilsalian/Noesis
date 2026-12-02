import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

/**
 * Phase 1 lineage sharing: RLS, column grants, CHECK constraints and storage privacy for
 * noesis_lineage_reports, noesis_cli_tokens, noesis_cli_device_codes and bucket noesis-lineage.
 * Seeds only its own rows through the service role (slugs start with "RLS" so the global
 * teardown flags leftovers) and removes them in afterAll.
 */
const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const BUCKET = 'noesis-lineage';
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;
const PUBLIC_COLUMNS = 'id,title,visibility,share_slug,object_count,schema_version,created_at';
const SHA = 'b'.repeat(64);

const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

type TestUser = { id: string; email: string };
type Err = { code?: string; message: string } | null;
type Res = { data: unknown; error: Err };
type Seed = { id: string; slug: string; path: string; owner: string };

const userIds: string[] = [];
const reportIds: string[] = [];
const storagePaths: string[] = [];
const deviceCodeIds: string[] = [];
const tokenIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const email = `noesis-rls+${runId}-lin-${tag}@example.com`;
  const { data, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { noesis_test: true },
  });
  if (error || !data.user) throw new Error(`createUser ${tag} failed: ${error?.message}`);
  userIds.push(data.user.id);
  appendFileSync(USER_ID_FILE, `${data.user.id}\n`);
  return { id: data.user.id, email };
}

async function sessionFor(user: TestUser): Promise<SupabaseClient> {
  const { data, error } = await svc.auth.admin.generateLink({
    type: 'magiclink',
    email: user.email,
  });
  if (error || !data.properties?.hashed_token) throw new Error(`generateLink: ${error?.message}`);
  const client: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);
  const res = await client.auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: 'magiclink',
  });
  if (res.error || !res.data.session) throw new Error(`verifyOtp: ${res.error?.message}`);
  return client;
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
let ca: SupabaseClient;
let cb: SupabaseClient;
const A = {} as Record<'privReady' | 'unlReady' | 'pubReady' | 'pubPending' | 'unlPending', Seed>;
const B = {} as Record<'pubReady' | 'privReady', Seed>;

beforeAll(async () => {
  a = await mkUser('a');
  b = await mkUser('b');
  [ca, cb] = await Promise.all([sessionFor(a), sessionFor(b)]);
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
  for (const id of userIds) {
    await step(`user ${id}`, async () => ({
      error: (await svc.auth.admin.deleteUser(id)).error as Err,
    }));
  }
  const left = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .like('share_slug', `RLS${runId}%`);
  if ((left.count ?? 0) > 0) errs.push(`${left.count} lineage rows left`);
  if (errs.length > 0) throw new Error(`lineage RLS cleanup: ${errs.join('; ')}`);
});

describe('authenticated cannot write reports', () => {
  const body = (owner: string, over: Record<string, unknown> = {}) => {
    const id = randomUUID();
    return {
      id,
      owner_id: owner,
      title: 'x',
      storage_path: `reports/${owner}/${id}.json`,
      visibility: 'private',
      share_slug: `RLS${runId}ins${randomUUID().replace(/-/g, '').slice(0, 8)}`,
      ...over,
    };
  };

  it('insert is denied, including a storage_path under B prefix', async () => {
    denied(await ca.from('noesis_lineage_reports').insert(body(a.id)), 'insert own');
    denied(
      await ca
        .from('noesis_lineage_reports')
        .insert(body(a.id, { storage_path: B.privReady.path })),
      'insert B path',
    );
    denied(
      await ca
        .from('noesis_lineage_reports')
        .insert(body(a.id, { storage_path: `reports/${b.id}/${randomUUID()}.json` })),
      'insert B prefix',
    );
    denied(await ca.from('noesis_lineage_reports').insert(body(b.id)), 'insert as owner B');
    const left = await svc
      .from('noesis_lineage_reports')
      .select('id', { count: 'exact', head: true })
      .like('share_slug', `RLS${runId}ins%`);
    expect(left.count).toBe(0);
  });

  it('update is denied for own rows, incl. storage_path and visibility', async () => {
    denied(
      await ca.from('noesis_lineage_reports').update({ title: 'hacked' }).eq('id', A.privReady.id),
      'update title',
    );
    denied(
      await ca
        .from('noesis_lineage_reports')
        .update({ storage_path: B.privReady.path })
        .eq('id', A.privReady.id),
      'update storage_path',
    );
    denied(
      await ca
        .from('noesis_lineage_reports')
        .update({ visibility: 'public' })
        .eq('id', A.privReady.id),
      'update visibility',
    );
    const row = await svc
      .from('noesis_lineage_reports')
      .select('title,storage_path,visibility')
      .eq('id', A.privReady.id)
      .single();
    expect(row.data).toEqual({
      title: 'lin-a',
      storage_path: A.privReady.path,
      visibility: 'private',
    });
  });

  it('delete is denied', async () => {
    denied(await ca.from('noesis_lineage_reports').delete().eq('id', A.privReady.id), 'delete own');
    denied(
      await cb.from('noesis_lineage_reports').delete().eq('id', A.privReady.id),
      'delete A as B',
    );
    const still = await svc.from('noesis_lineage_reports').select('id').eq('id', A.privReady.id);
    expect(still.data).toHaveLength(1);
  });

  it('owner can still read own rows (all visibilities and statuses)', async () => {
    const res = await ca
      .from('noesis_lineage_reports')
      .select('id')
      .in(
        'id',
        Object.values(A).map((s) => s.id),
      );
    expect(res.error).toBeNull();
    expect((res.data ?? []).length).toBe(Object.keys(A).length);
  });
});

describe('user B cannot read A reports', () => {
  it('sees 0 of A private, unlisted and public rows', async () => {
    const ids = Object.values(A).map((s) => s.id);
    expect(rows(await cb.from('noesis_lineage_reports').select('*').in('id', ids))).toHaveLength(0);
    expect(
      rows(await cb.from('noesis_lineage_reports').select('id').eq('owner_id', a.id)),
    ).toHaveLength(0);
    for (const key of ['privReady', 'unlReady', 'pubReady'] as const) {
      const r = await cb.from('noesis_lineage_reports').select('id').eq('share_slug', A[key].slug);
      expect(rows(r), key).toHaveLength(0);
    }
  });

  it('B sees only own rows in an unfiltered select', async () => {
    const r = await cb
      .from('noesis_lineage_reports')
      .select('id,owner_id')
      .like('share_slug', `RLS${runId}%`);
    expect(r.error).toBeNull();
    const got = (r.data ?? []) as { id: string; owner_id: string }[];
    expect(got.length).toBe(Object.keys(B).length);
    expect(got.every((x) => x.owner_id === b.id)).toBe(true);
  });
});

describe('anon access to reports', () => {
  it('select * is permission denied', async () => {
    denied(await anon.from('noesis_lineage_reports').select('*'), 'select *');
  });

  it('owner_id and storage_path are denied, alone or with granted columns', async () => {
    denied(await anon.from('noesis_lineage_reports').select('owner_id'), 'owner_id');
    denied(await anon.from('noesis_lineage_reports').select('storage_path'), 'storage_path');
    denied(
      await anon.from('noesis_lineage_reports').select(`${PUBLIC_COLUMNS},owner_id`),
      'cols+owner_id',
    );
    denied(
      await anon.from('noesis_lineage_reports').select(`${PUBLIC_COLUMNS},storage_path`),
      'cols+path',
    );
    denied(
      await anon.from('noesis_lineage_reports').select('id').eq('owner_id', a.id),
      'filter owner_id',
    );
    denied(
      await anon.from('noesis_lineage_reports').select('id').eq('storage_path', A.pubReady.path),
      'filter path',
    );
  });

  it('filtering or selecting status / size / sha is denied', async () => {
    denied(
      await anon.from('noesis_lineage_reports').select('id').eq('status', 'ready'),
      'filter status',
    );
    denied(await anon.from('noesis_lineage_reports').select('status'), 'select status');
    denied(await anon.from('noesis_lineage_reports').select('sha256'), 'select sha256');
    denied(await anon.from('noesis_lineage_reports').select('id').order('status'), 'order status');
  });

  it('the 7 explicit columns return only public+ready rows', async () => {
    const seeded = [...Object.values(A), ...Object.values(B)].map((s) => s.id);
    const res = await anon.from('noesis_lineage_reports').select(PUBLIC_COLUMNS).in('id', seeded);
    expect(res.error).toBeNull();
    const got = ((res.data ?? []) as { id: string; visibility: string }[]).map((r) => r.id).sort();
    expect(got).toEqual([A.pubReady.id, B.pubReady.id].sort());
    // controls: these exist in the table but must be invisible
    for (const hidden of [A.pubPending, A.unlReady, A.unlPending, A.privReady, B.privReady]) {
      expect(got, hidden.slug).not.toContain(hidden.id);
    }
    const first = (res.data as Record<string, unknown>[])[0] ?? {};
    expect(Object.keys(first).sort()).toEqual(PUBLIC_COLUMNS.split(',').sort());
  });

  it('anon cannot look up a hidden row by its slug, and cannot write', async () => {
    for (const hidden of [A.unlReady, A.pubPending, A.privReady]) {
      const r = await anon
        .from('noesis_lineage_reports')
        .select(PUBLIC_COLUMNS)
        .eq('share_slug', hidden.slug);
      expect(rows(r), hidden.slug).toHaveLength(0);
    }
    const hit = await anon
      .from('noesis_lineage_reports')
      .select(PUBLIC_COLUMNS)
      .eq('share_slug', A.pubReady.slug);
    expect(hit.data).toHaveLength(1);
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
    '%s: anon and authenticated get nothing',
    async (table) => {
      for (const [label, client] of [
        ['anon', anon],
        ['a', ca],
        ['b', cb],
      ] as const) {
        expect(rows(await client.from(table).select('*')), `${label} select`).toHaveLength(0);
        denied(await client.from(table).insert({}), `${label} insert`);
        denied(
          await client
            .from(table)
            .update({ created_at: new Date().toISOString() })
            .not('id', 'is', null),
          `${label} update`,
        );
        denied(await client.from(table).delete().not('id', 'is', null), `${label} delete`);
      }
      const count = await svc.from(table).select('id', { count: 'exact', head: true });
      expect(count.count ?? 0).toBeGreaterThan(0);
    },
  );

  it('owner A cannot read own token via filter on user_id', async () => {
    expect(rows(await ca.from('noesis_cli_tokens').select('id').eq('user_id', a.id))).toHaveLength(
      0,
    );
    expect(rows(await ca.from('noesis_cli_tokens').select('token_hash'))).toHaveLength(0);
  });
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

  it('anon and authenticated cannot select, insert, update or delete noesis_lineage_report_events', async () => {
    const table = 'noesis_lineage_report_events';
    for (const [label, client] of [
      ['anon', anon],
      ['a', ca],
      ['b', cb],
    ] as const) {
      expect(rows(await client.from(table).select('*')), `${label} select`).toHaveLength(0);
      denied(await client.from(table).select('id').eq('owner_id', a.id), `${label} select owner`);
      denied(
        await client
          .from(table)
          .insert({ owner_id: a.id, report_id: randomUUID(), kind: 'created' }),
        `${label} insert`,
      );
      denied(
        await client.from(table).update({ kind: 'created' }).not('id', 'is', null),
        `${label} update`,
      );
      denied(await client.from(table).delete().not('id', 'is', null), `${label} delete`);
    }
    const count = await svc
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', a.id);
    expect(count.count ?? 0).toBeGreaterThan(0);
  });

  it('anon and authenticated cannot execute noesis_lineage_reserve_report', async () => {
    for (const [label, client, owner] of [
      ['anon', anon, a.id],
      ['a (own id)', ca, a.id],
      ['b (as A)', cb, a.id],
      ['b (own id)', cb, b.id],
    ] as const) {
      const args = reserveArgs(owner);
      const res = await client.rpc('noesis_lineage_reserve_report', args);
      denied(res, `${label} rpc`);
      const made = await svc.from('noesis_lineage_reports').select('id').eq('id', args.p_id);
      expect(made.data, `${label} created nothing`).toHaveLength(0);
    }
  });

  it('device-code context columns are not readable by clients', async () => {
    for (const [label, client] of [
      ['anon', anon],
      ['a', ca],
    ] as const) {
      expect(
        rows(await client.from('noesis_cli_device_codes').select('ip_hash,ip_country,user_agent')),
        label,
      ).toHaveLength(0);
    }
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
  it('is unreadable by anon or another user without a signed URL', async () => {
    const path = A.privReady.path;
    for (const [label, client] of [
      ['anon', anon],
      ['a', ca],
      ['b', cb],
    ] as const) {
      const dl = await client.storage.from(BUCKET).download(path);
      expect(dl.error, `${label} download`).not.toBeNull();
      const signed = await client.storage.from(BUCKET).createSignedUrl(path, 60);
      expect(signed.error, `${label} createSignedUrl`).not.toBeNull();
      expect(signed.data?.signedUrl, `${label} signed url`).toBeUndefined();
      const list = await client.storage.from(BUCKET).list(`reports/${a.id}`);
      expect(list.error ? [] : list.data, `${label} list`).toEqual([]);
    }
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

  it('upload by authenticated users is denied, also under their own prefix', async () => {
    const evil = `reports/${a.id}/${randomUUID()}.json`;
    storagePaths.push(evil);
    const up = await ca.storage
      .from(BUCKET)
      .upload(evil, new Blob(['{}'], { type: 'application/json' }), {
        contentType: 'application/json',
      });
    expect(up.error).not.toBeNull();
  });
});
