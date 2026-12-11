import { describe, expect, it } from 'vitest';
import { LINEAGE_PLAN_DEFINITIONS, type LineagePlanSlug } from '@noesis/shared';
import {
  assertLineageLimit,
  getLineageEntitlement,
  PlanLimitError,
  planLimitResponse,
  type EntitlementTx,
  type LineageLimitKind,
} from './entitlements';

const WS = '11111111-1111-4111-8111-111111111111';

interface SubRow {
  plan: string | null;
  target_plan?: string | null;
  status: string;
  current_period_end?: string | null;
  current_end?: string | null;
}

interface Usage {
  hosted_scans_month: number;
  datasource_count: number;
  stored_scan_count: number;
  private_report_count: number;
  member_count: number;
}

const ZERO: Usage = {
  hosted_scans_month: 0,
  datasource_count: 0,
  stored_scan_count: 0,
  private_report_count: 0,
  member_count: 0,
};

function fakeTx(subs: SubRow[], usage: Usage | ((monthStart: string) => Usage) = ZERO) {
  const log: { sql: string; values: unknown[] }[] = [];
  const tx: EntitlementTx = {
    async query<R>(sql: string, values: unknown[] = []) {
      log.push({ sql, values });
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [] as R[] };
      if (sql.includes('noesis_subscriptions')) {
        return {
          rows: subs.map((s) => ({
            target_plan: null,
            current_period_end: null,
            current_end: null,
            ...s,
          })) as unknown as R[],
        };
      }
      if (sql.includes('noesis_lineage_usage')) {
        const u = typeof usage === 'function' ? usage(String(values[1])) : usage;
        return { rows: [u] as unknown as R[] };
      }
      throw new Error(`unexpected sql: ${sql}`);
    },
  };
  return { tx, log };
}

const KIND_FIELD: Record<
  Exclude<LineageLimitKind, 'storedCompare' | 'scanObjects'>,
  { limit: (p: LineagePlanSlug) => number; set: (n: number) => Usage }
> = {
  hostedScan: {
    limit: (p) => LINEAGE_PLAN_DEFINITIONS[p].limits.hostedScansPerMonth,
    set: (n) => ({ ...ZERO, hosted_scans_month: n }),
  },
  datasource: {
    limit: (p) => LINEAGE_PLAN_DEFINITIONS[p].limits.datasources,
    set: (n) => ({ ...ZERO, datasource_count: n }),
  },
  storedScan: {
    limit: (p) => LINEAGE_PLAN_DEFINITIONS[p].limits.storedScans,
    set: (n) => ({ ...ZERO, stored_scan_count: n }),
  },
  privateReport: {
    limit: (p) => LINEAGE_PLAN_DEFINITIONS[p].limits.privateReports,
    set: (n) => ({ ...ZERO, private_report_count: n }),
  },
  member: {
    limit: (p) => LINEAGE_PLAN_DEFINITIONS[p].limits.members,
    set: (n) => ({ ...ZERO, member_count: n }),
  },
};

const PLANS: LineagePlanSlug[] = ['lineage_free', 'lineage_pro', 'lineage_team'];
const paidSub = (plan: LineagePlanSlug, status = 'active'): SubRow => ({ plan, status });

async function caught(p: Promise<unknown>): Promise<PlanLimitError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof PlanLimitError) return e;
    throw e;
  }
  throw new Error('expected PlanLimitError');
}

describe('assertLineageLimit: every counted limit and plan, at the boundary and one over', () => {
  for (const plan of PLANS) {
    for (const kind of Object.keys(KIND_FIELD) as (keyof typeof KIND_FIELD)[]) {
      const f = KIND_FIELD[kind];
      const limit = f.limit(plan);

      it(`${plan} ${kind}: allows creating up to the limit (limit ${limit})`, async () => {
        if (limit === 0) return; // nothing can be created; covered by the over-limit case
        const { tx } = fakeTx(plan === 'lineage_free' ? [] : [paidSub(plan)], f.set(limit - 1));
        const ent = await assertLineageLimit(tx, WS, kind);
        expect(ent.plan).toBe(plan);
      });

      it(`${plan} ${kind}: blocks one over the limit`, async () => {
        const { tx } = fakeTx(plan === 'lineage_free' ? [] : [paidSub(plan)], f.set(limit));
        const err = await caught(assertLineageLimit(tx, WS, kind));
        expect(err.status).toBe(403);
        expect(err.code).toBe('plan_limit_exceeded');
        expect(err.info).toMatchObject({ limit, used: limit, plan });
        if (kind === 'hostedScan') expect(err.info.resetAt).toBeDefined();
        else expect(err.info.resetAt).toBeUndefined();
      });
    }

    it(`${plan} increment: a batch that crosses the limit is blocked, a batch that fits is not`, async () => {
      const limit = LINEAGE_PLAN_DEFINITIONS[plan].limits.storedScans;
      const subs = plan === 'lineage_free' ? [] : [paidSub(plan)];
      await expect(assertLineageLimit(fakeTx(subs, KIND_FIELD.storedScan.set(limit - 2)).tx, WS, 'storedScan', 2)).resolves.toBeDefined();
      await caught(assertLineageLimit(fakeTx(subs, KIND_FIELD.storedScan.set(limit - 2)).tx, WS, 'storedScan', 3));
    });

    it(`${plan} scanObjects: allows exactly maxObjectsPerScan and blocks one more`, async () => {
      const max = LINEAGE_PLAN_DEFINITIONS[plan].limits.maxObjectsPerScan;
      const subs = plan === 'lineage_free' ? [] : [paidSub(plan)];
      await expect(assertLineageLimit(fakeTx(subs).tx, WS, 'scanObjects', max)).resolves.toBeDefined();
      const err = await caught(assertLineageLimit(fakeTx(subs).tx, WS, 'scanObjects', max + 1));
      expect(err.info).toMatchObject({ limit: max, plan });
    });

    it(`${plan} storedCompare: ${LINEAGE_PLAN_DEFINITIONS[plan].limits.storedCompare ? 'allowed' : 'blocked'}`, async () => {
      const subs = plan === 'lineage_free' ? [] : [paidSub(plan)];
      const run = assertLineageLimit(fakeTx(subs).tx, WS, 'storedCompare');
      if (LINEAGE_PLAN_DEFINITIONS[plan].limits.storedCompare) {
        await expect(run).resolves.toBeDefined();
      } else {
        const err = await caught(run);
        expect(err.info).toMatchObject({ limit: 0, used: 0, plan });
      }
    });
  }

  it('free plan: private workspace reports have a zero limit, so the first one is blocked', async () => {
    const err = await caught(assertLineageLimit(fakeTx([]).tx, WS, 'privateReport'));
    expect(err.info).toMatchObject({ limit: 0, used: 0, plan: 'lineage_free' });
  });
});

describe('plan resolution', () => {
  it('no subscription row means lineage_free', async () => {
    const ent = await getLineageEntitlement(fakeTx([]).tx, WS);
    expect(ent).toMatchObject({ plan: 'lineage_free', status: 'free', currentPeriodEnd: null });
  });

  it('grace keeps the paid limits', async () => {
    const { tx } = fakeTx([{ plan: 'lineage_pro', status: 'grace', current_period_end: '2027-01-05T00:00:00.000Z' }]);
    const ent = await getLineageEntitlement(tx, WS);
    expect(ent.plan).toBe('lineage_pro');
    expect(ent.status).toBe('grace');
    expect(ent.limits).toEqual(LINEAGE_PLAN_DEFINITIONS.lineage_pro.limits);
    expect(ent.currentPeriodEnd).toBe('2027-01-05T00:00:00.000Z');
  });

  it('expired or cancelled falls back to the free limits', async () => {
    for (const status of ['expired', 'cancelled']) {
      const ent = await getLineageEntitlement(fakeTx([{ plan: 'lineage_team', status }]).tx, WS);
      expect(ent.plan).toBe('lineage_free');
      expect(ent.status).toBe('expired');
      expect(ent.limits).toEqual(LINEAGE_PLAN_DEFINITIONS.lineage_free.limits);
    }
  });

  it('an expired plan blocks new creates over the free limit without deleting anything', async () => {
    const used = { ...ZERO, stored_scan_count: 40 };
    const { tx } = fakeTx([{ plan: 'lineage_pro', status: 'expired' }], used);
    const err = await caught(assertLineageLimit(tx, WS, 'storedScan'));
    expect(err.info).toMatchObject({ limit: 5, used: 40, plan: 'lineage_free' });
  });

  it('prefers an active subscription over a grace one, and ignores non-lineage plan values', async () => {
    const both = await getLineageEntitlement(
      fakeTx([
        { plan: 'lineage_pro', status: 'grace' },
        { plan: 'lineage_team', status: 'active' },
      ]).tx,
      WS,
    );
    expect(both.plan).toBe('lineage_team');
    const odd = await getLineageEntitlement(fakeTx([{ plan: 'growth', status: 'active' }]).tx, WS);
    expect(odd.plan).toBe('lineage_free');
  });

  it('falls back to target_plan and current_end for legacy-shaped rows', async () => {
    const ent = await getLineageEntitlement(
      fakeTx([{ plan: null, target_plan: 'lineage_pro', status: 'active', current_end: '2027-03-01T00:00:00.000Z' }]).tx,
      WS,
    );
    expect(ent.plan).toBe('lineage_pro');
    expect(ent.currentPeriodEnd).toBe('2027-03-01T00:00:00.000Z');
  });
});

describe('monthly scan quota', () => {
  const quota = (monthStart: string): Usage =>
    // 3 hosted scans were made in January 2027; February starts clean.
    monthStart.startsWith('2027-01-01') ? { ...ZERO, hosted_scans_month: 3 } : ZERO;

  it('resets at the start of the UTC month and reports when', async () => {
    const lastSecond = new Date('2027-01-31T23:59:59.999Z');
    const blocked = await caught(assertLineageLimit(fakeTx([], quota).tx, WS, 'hostedScan', 1, lastSecond));
    expect(blocked.info).toMatchObject({ limit: 3, used: 3, plan: 'lineage_free', resetAt: '2027-02-01T00:00:00.000Z' });

    const firstMs = new Date('2027-02-01T00:00:00.000Z');
    const { tx, log } = fakeTx([], quota);
    const ent = await assertLineageLimit(tx, WS, 'hostedScan', 1, firstMs);
    expect(ent.usage.hostedScansThisMonth).toBe(0);
    expect(log.find((l) => l.sql.includes('noesis_lineage_usage'))?.values[1]).toBe('2027-02-01T00:00:00.000Z');
    expect(ent.hostedScansResetAt).toBe('2027-03-01T00:00:00.000Z');
  });

  it('rolls the reset over the year boundary in UTC', async () => {
    const ent = await getLineageEntitlement(fakeTx([]).tx, WS, new Date('2026-12-31T23:30:00.000Z'));
    expect(ent.hostedScansResetAt).toBe('2027-01-01T00:00:00.000Z');
  });
});

describe('concurrency lock', () => {
  it('takes the per-workspace advisory lock before any read, so concurrent creates serialize', async () => {
    const { tx, log } = fakeTx([paidSub('lineage_pro')]);
    await assertLineageLimit(tx, WS, 'datasource');
    expect(log[0]?.sql).toContain('pg_advisory_xact_lock');
    expect(log[0]?.sql).toContain("pg_catalog.hashtext('noesis_lineage:' || $1::text)");
    expect(log[0]?.values).toEqual([WS]);
    expect(log.slice(1).every((l) => !l.sql.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(log).toHaveLength(3);
  });

  it('the lock is requested even when the limit check then fails', async () => {
    const { tx, log } = fakeTx([], KIND_FIELD.datasource.set(1));
    await caught(assertLineageLimit(tx, WS, 'datasource'));
    expect(log[0]?.sql).toContain('pg_advisory_xact_lock');
  });

  it('two overlapping creators through a serialising fake see each other (no double spend)', async () => {
    // A lock-aware fake: the second transaction waits for the first to finish, then reads the new count.
    let count = 0;
    let holder: Promise<void> = Promise.resolve();
    const run = async (): Promise<'ok' | 'blocked'> => {
      let release!: () => void;
      const prev = holder;
      holder = new Promise<void>((r) => (release = r));
      const tx: EntitlementTx = {
        async query<R>(sql: string) {
          if (sql.includes('pg_advisory_xact_lock')) {
            await prev;
            return { rows: [] as R[] };
          }
          if (sql.includes('noesis_subscriptions')) return { rows: [] as R[] };
          return { rows: [{ ...ZERO, datasource_count: count }] as unknown as R[] };
        },
      };
      try {
        await assertLineageLimit(tx, WS, 'datasource'); // free: 1 datasource
        await Promise.resolve();
        count += 1; // the insert
        return 'ok';
      } catch {
        return 'blocked';
      } finally {
        release();
      }
    };
    const results = await Promise.all([run(), run()]);
    expect(results.sort()).toEqual(['blocked', 'ok']);
  });
});

describe('planLimitResponse', () => {
  it('is a 403 plan_limit_exceeded with the limit details next to the error envelope', async () => {
    const err = new PlanLimitError({ limit: 3, used: 3, plan: 'lineage_free', resetAt: '2027-02-01T00:00:00.000Z' });
    const res = planLimitResponse(err, 'req-1');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: 'plan_limit_exceeded', message: 'The plan limit has been reached', requestId: 'req-1' },
      limit: 3,
      used: 3,
      plan: 'lineage_free',
      resetAt: '2027-02-01T00:00:00.000Z',
    });
  });
});
