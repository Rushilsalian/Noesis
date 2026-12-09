#!/usr/bin/env node
// Mint a short-lived Embed by Noesis token to check what one tenant sees. Zero dependencies.
//
//   NOESIS_API_KEY=nk_... node mint-token.mjs <dashboardId> <tenantValue> [--ttl 300] [--user id] [--number]
//
// The key is read from the environment only. Output: {"token","expiresAt","dashboardId"} on stdout.
// For testing only: production tokens are minted by the host app's server per request.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^nk_[A-Za-z0-9]{43}$/;

function die(msg, code = 2) {
  console.error(`error: ${msg}`);
  process.exit(code);
}

const args = process.argv.slice(2);
const positional = [];
const opts = { ttl: 300, user: undefined, number: false };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--ttl') opts.ttl = Number(args[++i]);
  else if (a === '--user') opts.user = args[++i];
  else if (a === '--number') opts.number = true;
  else if (a === '-h' || a === '--help') {
    console.log('usage: node mint-token.mjs <dashboardId> <tenantValue> [--ttl 60-900] [--user id] [--number]');
    process.exit(0);
  }
  else positional.push(a);
}
const [dashboardId, tenantRaw] = positional;
if (!dashboardId || !UUID.test(dashboardId)) die('dashboardId must be a UUID');
if (tenantRaw === undefined || tenantRaw === '' || tenantRaw !== tenantRaw.trim()) die('tenantValue is required and must not have surrounding spaces');
if (!Number.isInteger(opts.ttl) || opts.ttl < 60 || opts.ttl > 900) die('--ttl must be an integer from 60 to 900');
const tenantValue = opts.number ? Number(tenantRaw) : tenantRaw;
if (opts.number && !Number.isSafeInteger(tenantValue)) die('--number needs an integer tenant value');

const apiKey = process.env.NOESIS_API_KEY;
if (!apiKey || !KEY.test(apiKey)) die('set NOESIS_API_KEY (nk_...) in the environment');

let base;
try {
  base = new URL(process.env.NOESIS_BASE_URL ?? 'https://app.usenoesis.dev');
} catch {
  die('NOESIS_BASE_URL is not a valid URL');
}
const local = base.hostname === 'localhost' || base.hostname === '127.0.0.1';
if (base.protocol !== 'https:' && !(local && base.protocol === 'http:')) die('NOESIS_BASE_URL must be https');

const body = { dashboardId, tenantValue, expiresIn: opts.ttl, ...(opts.user ? { userId: opts.user } : {}) };
let res;
try {
  res = await fetch(new URL('/api/v1/embed-tokens', base.origin), {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error', // never follow a redirect with the API key attached
    signal: AbortSignal.timeout(10_000),
  });
} catch {
  die(`could not reach ${base.origin}`, 1);
}
const json = await res.json().catch(() => null);
if (!res.ok) {
  const e = json?.error;
  die(e ? `${res.status} ${e.code}: ${e.message} (see references/errors.md)` : `HTTP ${res.status}`, 1);
}
console.log(JSON.stringify({ token: json.token, expiresAt: json.expiresAt, dashboardId: json.dashboardId }));
