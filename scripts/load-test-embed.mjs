#!/usr/bin/env node
/**
 * Load test for Noesis Embed public dashboard endpoint.
 * Simulates 50 concurrent viewers hitting cached dashboards, verifying p95 < 1500 ms and 0% 5xx.
 *
 * Usage:
 *   node scripts/load-test-embed.mjs --seed-local --base-url http://127.0.0.1:3000
 *   node scripts/load-test-embed.mjs --base-url https://... --dashboard-id <uuid> --token <jwt>
 */
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const seedLocal = process.argv.includes('--seed-local');
const baseUrl = (arg('base-url', process.env.LOAD_TEST_BASE_URL ?? 'http://127.0.0.1:3000')).replace(/\/+$/, '');
const concurrency = Number(arg('concurrency', '50'));
const totalRequests = Number(arg('requests', '250'));
const originHeader = arg('origin', 'https://loadtest.example.com');

function loadEnvMap(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function newJti() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  while (out.length < 22) {
    for (const b of randomBytes(32)) {
      if (b < 248 && out.length < 22) out += chars[b % 62];
    }
  }
  return out;
}

function signHs256Jwt(claims, rawSigningKey) {
  const m = /^(v[0-9]{1,4}):([A-Za-z0-9+/_-]+={0,2})$/.exec(rawSigningKey.trim());
  if (!m) throw new Error('Invalid NOESIS_EMBED_SIGNING_KEY format');
  const kid = m[1];
  const secret = Buffer.from(m[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid }));
  const payload = b64url(JSON.stringify(claims));
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

async function supabaseRest(env, path, opts = {}) {
  const res = await fetch(`${env.url}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      apikey: env.secretKey,
      Authorization: `Bearer ${env.secretKey}`,
      'Content-Type': 'application/json',
      ...(opts.prefer ? { Prefer: opts.prefer } : {}),
    },
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`Supabase REST ${path} failed (${res.status}): ${text}`);
  }
  return data;
}

async function createLocalFixture() {
  const webEnv = {
    ...loadEnvMap(resolve(repoRoot, '.env.local')),
    ...loadEnvMap(resolve(repoRoot, 'apps/web/.env.local')),
    ...process.env,
  };
  const url = webEnv.NEXT_PUBLIC_SUPABASE_URL || webEnv.NOESIS_TEST_SUPABASE_URL;
  const secretKey = webEnv.SUPABASE_SECRET_KEY || webEnv.NOESIS_TEST_SUPABASE_SECRET_KEY;
  const signingKey = webEnv.NOESIS_EMBED_SIGNING_KEY;
  if (!url || !secretKey || !signingKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, or NOESIS_EMBED_SIGNING_KEY for --seed-local');
  }
  const env = { url: url.replace(/\/+$/, ''), secretKey };
  const runId = randomUUID().slice(0, 8);

  let userId = null;
  let wsId = null;
  const cleanup = async () => {
    if (wsId) {
      await supabaseRest(env, `/rest/v1/noesis_workspaces?id=eq.${wsId}`, { method: 'DELETE' }).catch(() => undefined);
    }
    if (userId) {
      await supabaseRest(env, `/auth/v1/admin/users/${userId}`, { method: 'DELETE' }).catch(() => undefined);
    }
  };

  try {
    const user = await supabaseRest(env, '/auth/v1/admin/users', {
      method: 'POST',
      body: {
        email: `noesis-load+${runId}@example.com`,
        email_confirm: true,
        app_metadata: { noesis_test: true },
      },
    });
    userId = user.id;

    const ws = await supabaseRest(env, '/rest/v1/rpc/noesis_create_workspace', {
      method: 'POST',
      body: { p_name: `Load ${runId}`, p_slug: `load-${runId}`, p_owner: userId },
    });
    wsId = ws.id;

    const keyRaw = `nk_${randomBytes(24).toString('hex').slice(0, 43)}`;
    const keyHash = createHash('sha256').update(keyRaw, 'utf8').digest('hex');
    const [apiKeyRow] = await supabaseRest(env, '/rest/v1/noesis_api_keys', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        workspace_id: wsId,
        name: `load-${runId}`,
        key_prefix: keyRaw.slice(0, 11),
        key_hash: keyHash,
        created_by: userId,
      },
    });

    await supabaseRest(env, '/rest/v1/noesis_embed_origins', {
      method: 'POST',
      body: { workspace_id: wsId, origin: originHeader, created_by: userId },
    });

    const dashboardId = randomUUID();
    const spec = {
      id: dashboardId,
      workspaceId: wsId,
      name: `Load Test Dashboard ${runId}`,
      slug: `load-dash-${runId}`,
      status: 'published',
      version: 1,
      publishedAt: new Date().toISOString(),
      filters: [],
      charts: [],
    };

    await supabaseRest(env, '/rest/v1/noesis_dashboards', {
      method: 'POST',
      body: {
        id: dashboardId,
        workspace_id: wsId,
        name: spec.name,
        slug: spec.slug,
        status: 'published',
        version: 1,
        published_version: 1,
        published_at: spec.publishedAt,
        published_spec: spec,
        created_by: userId,
      },
    });

    const issuerEnv =
      (webEnv.VERCEL_ENV ?? 'development').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'development';
    const iat = Math.floor(Date.now() / 1000);
    const tokens = Array.from({ length: concurrency }, (_, i) =>
      signHs256Jwt(
        {
          v: 1,
          iss: `noesis:embed:${issuerEnv}`,
          aud: dashboardId,
          sub: `u:viewer_${i}`,
          ws: wsId,
          akid: apiKeyRow.id,
          tenant_value: `tenant_${i}`,
          allowed_filters: [],
          iat,
          nbf: iat,
          exp: iat + 900,
          jti: newJti(),
        },
        signingKey,
      ),
    );

    return { dashboardId, tokens, cleanup };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

function percentile(sorted, pct) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((pct / 100) * sorted.length) - 1);
  return Math.round(sorted[idx] * 100) / 100;
}

async function main() {
  let dashboardId = arg('dashboard-id', process.env.NOESIS_LOAD_TEST_DASHBOARD_ID ?? '');
  let tokens = [];
  let cleanup = null;

  if (seedLocal) {
    const fixture = await createLocalFixture();
    dashboardId = fixture.dashboardId;
    tokens = fixture.tokens;
    cleanup = fixture.cleanup;
  } else {
    const tok = arg('token', process.env.NOESIS_LOAD_TEST_TOKEN ?? '');
    if (!dashboardId || !tok) {
      throw new Error('Provide --seed-local or both --dashboard-id and --token');
    }
    tokens = [tok];
  }

  try {
    const url = `${baseUrl}/api/v1/embed/dashboards/${dashboardId}`;
    // Warm up once before measuring concurrency
    const warm = await fetch(url, {
      headers: { Authorization: `Bearer ${tokens[0]}`, Origin: originHeader },
    });
    if (warm.status !== 200) {
      throw new Error(`Warmup request failed with status ${warm.status}: ${await warm.text()}`);
    }

    const latencies = [];
    let ok200 = 0;
    let error5xx = 0;
    let otherStatus = 0;
    let nextIdx = 0;

    async function worker() {
      while (true) {
        const i = nextIdx++;
        if (i >= totalRequests) return;
        const token = tokens[i % tokens.length];
        const t0 = performance.now();
        try {
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${token}`, Origin: originHeader },
          });
          await res.arrayBuffer();
          const dt = performance.now() - t0;
          latencies.push(dt);
          if (res.status === 200) ok200++;
          else if (res.status >= 500) error5xx++;
          else otherStatus++;
        } catch {
          latencies.push(performance.now() - t0);
          error5xx++;
        }
      }
    }

    const startedAt = performance.now();
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    const totalWallMs = Math.round(performance.now() - startedAt);
    latencies.sort((a, b) => a - b);

    const summary = {
      baseUrl,
      concurrency,
      totalRequests,
      totalWallMs,
      ok200,
      error5xx,
      otherStatus,
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      p99Ms: percentile(latencies, 99),
    };
    console.log(JSON.stringify(summary, null, 2));

    if (error5xx > 0 || otherStatus > 0 || summary.p95Ms >= 1500) {
      process.exitCode = 1;
    }
  } finally {
    if (cleanup) await cleanup();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

