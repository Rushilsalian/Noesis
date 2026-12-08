import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: vi.fn() }));

import { computeWatchDelta, evaluateAtlasWatches, formatAlertSummary } from './alerts-evaluator';
import type { AtlasDb } from './atlas-rpc';
import { GET as getAlertsCron } from '../../app/api/cron/atlas/alerts/route';

describe('computeWatchDelta', () => {
  it('initializes baseline when last_value is null without firing false alerts', () => {
    expect(computeWatchDelta(null, 42, 1)).toEqual({ triggered: false, delta: 0 });
  });

  it('triggers when absolute delta meets minDelta (positive or negative)', () => {
    expect(computeWatchDelta(10, 10, 1)).toEqual({ triggered: false, delta: 0 });
    expect(computeWatchDelta(10, 11, 2)).toEqual({ triggered: false, delta: 1 });
    expect(computeWatchDelta(10, 12, 2)).toEqual({ triggered: true, delta: 2 });
    expect(computeWatchDelta(15, 10, 3)).toEqual({ triggered: true, delta: -5 });
  });

  it('formats alert summary clearly', () => {
    expect(
      formatAlertSummary({
        marketName: 'Indiranagar',
        city: 'BLR',
        metric: 'projects_total',
        previousValue: 20,
        currentValue: 25,
        delta: 5,
      }),
    ).toBe('Indiranagar (BLR): Mapped features changed from 20 to 25 (+5).');
  });
});

describe('evaluateAtlasWatches', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('records alert with email_status=skipped when SMTP_HOST is unset', async () => {
    vi.stubEnv('SMTP_HOST', '');
    const insertedAlerts: Record<string, unknown>[] = [];
    const updatedWatches: Record<string, unknown>[] = [];
    const mmId = '22222222-2222-4222-8222-222222222222';
    const watchId = '33333333-3333-4333-8333-333333333333';

    const db = {
      rpc: (fn: string) => {
        if (fn === 'noesis_atlas_micromarket_summary') {
          return Promise.resolve({
            data: [
              {
                micromarket_id: mmId,
                projects_total: 18,
                projects_registered: 15,
                units_launched: 500,
                units_known_projects: 10,
                completions_due: 2,
                unmatched_count: 0,
                ambiguous_count: 0,
              },
            ],
            error: null,
          });
        }
        return Promise.resolve({
          data: {
            type: 'FeatureCollection',
            boundaryVersion: 1,
            features: [
              {
                type: 'Feature',
                geometry: { type: 'MultiPolygon', coordinates: [[[[77.6, 12.9], [77.7, 12.9], [77.7, 13.0], [77.6, 13.0], [77.6, 12.9]]]] },
                properties: { id: mmId, slug: 'indiranagar', name: 'Indiranagar', district: 'Bengaluru Urban' },
              },
            ],
          },
          error: null,
        });
      },
      from: (table: string) => {
        if (table === 'noesis_atlas_watches') {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    id: watchId,
                    workspace_id: '11111111-1111-4111-8111-111111111111',
                    user_id: '44444444-4444-4444-8444-444444444444',
                    micromarket_id: mmId,
                    city: 'BLR',
                    metric: 'projects_total',
                    min_delta: 2,
                    email_enabled: true,
                    last_value: 14,
                  },
                ],
                error: null,
              }),
            update: (patch: Record<string, unknown>) => ({
              eq: () => {
                updatedWatches.push(patch);
                return Promise.resolve({ error: null });
              },
            }),
          };
        }
        return {
          insert: (row: Record<string, unknown>) => {
            insertedAlerts.push(row);
            return Promise.resolve({ error: null });
          },
        };
      },
      auth: { admin: { getUserById: vi.fn() } },
    } as unknown as AtlasDb;

    const out = await evaluateAtlasWatches(db, { now: new Date('2026-12-05T10:00:00Z') });
    expect(out).toEqual({ evaluated: 1, triggered: 1, emailed: 0, skippedEmail: 1 });
    expect(insertedAlerts[0]).toMatchObject({
      watch_id: watchId,
      previous_value: 14,
      current_value: 18,
      delta: 4,
      email_status: 'skipped',
    });
    expect(updatedWatches[0]).toMatchObject({ last_value: 18 });
  });

  it('sends SMTP email and records email_status=sent when SMTP_HOST is configured', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_PORT', '587');
    vi.stubEnv('SMTP_USER', 'alerts@noesis.test');
    vi.stubEnv('SMTP_PASS', 'app-pass');
    const insertedAlerts: Record<string, unknown>[] = [];
    const mmId = '22222222-2222-4222-8222-222222222222';
    const watchId = '33333333-3333-4333-8333-333333333333';

    const db = {
      rpc: (fn: string) =>
        fn === 'noesis_atlas_micromarket_summary'
          ? Promise.resolve({
              data: [
                {
                  micromarket_id: mmId,
                  projects_total: 25,
                  projects_registered: 20,
                  units_launched: 500,
                  units_known_projects: 10,
                  completions_due: 2,
                  unmatched_count: 0,
                  ambiguous_count: 0,
                },
              ],
              error: null,
            })
          : Promise.resolve({
              data: {
                type: 'FeatureCollection',
                boundaryVersion: 1,
                features: [
                  {
                    type: 'Feature',
                    geometry: { type: 'MultiPolygon', coordinates: [[[[77.6, 12.9], [77.7, 12.9], [77.7, 13.0], [77.6, 13.0], [77.6, 12.9]]]] },
                    properties: { id: mmId, slug: 'indiranagar', name: 'Indiranagar', district: 'Bengaluru Urban' },
                  },
                ],
              },
              error: null,
            }),
      from: (table: string) =>
        table === 'noesis_atlas_watches'
          ? {
              select: () =>
                Promise.resolve({
                  data: [
                    {
                      id: watchId,
                      workspace_id: '11111111-1111-4111-8111-111111111111',
                      user_id: '44444444-4444-4444-8444-444444444444',
                      micromarket_id: mmId,
                      city: 'BLR',
                      metric: 'projects_total',
                      min_delta: 2,
                      email_enabled: true,
                      last_value: 20,
                    },
                  ],
                  error: null,
                }),
              update: () => ({ eq: () => Promise.resolve({ error: null }) }),
            }
          : table === 'noesis_users'
            ? {
                select: () => ({
                  eq: () => ({
                    maybeSingle: () =>
                      Promise.resolve({ data: { email: 'investor@example.com' }, error: null }),
                  }),
                }),
              }
            : {
                insert: (row: Record<string, unknown>) => {
                  insertedAlerts.push(row);
                  return Promise.resolve({ error: null });
                },
              },
    } as unknown as AtlasDb;

    const sendMail = vi.fn().mockResolvedValue(undefined);
    const out = await evaluateAtlasWatches(db, { now: new Date('2026-12-05T10:00:00Z'), sendMail });
    expect(out).toEqual({ evaluated: 1, triggered: 1, emailed: 1, skippedEmail: 0 });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.example.com', port: 587 }),
      expect.objectContaining({ to: 'investor@example.com', subject: '[Atlas by Noesis Alert] Indiranagar' }),
    );
    expect(insertedAlerts[0]).toMatchObject({ email_status: 'sent' });
  });

  it('rejects cron without valid CRON_SECRET', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-test-value');
    const res = await getAlertsCron(new Request('https://atlas.test/api/cron/atlas/alerts'));
    expect(res.status).toBe(401);
  });
});
