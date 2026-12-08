#!/usr/bin/env node
// Verifies every public URL in docs/brand/url-inventory-before.md returns 200 or 301 -> 200.
// Usage: node scripts/verify-url-inventory.mjs --base-url https://noesis-site.vercel.app

const LEGACY_PATHS = [
  '/',
  '/lineage',
  '/embed',
  '/atlas',
  '/gitql',
  '/about',
  '/contact',
  '/legal/terms',
  '/legal/privacy',
  '/legal/acceptable-use',
  '/legal/atlas-data',
];

function parseBaseUrl(argv) {
  const idx = argv.indexOf('--base-url');
  if (idx === -1 || !argv[idx + 1]) {
    throw new Error('Usage: node scripts/verify-url-inventory.mjs --base-url <url>');
  }
  return argv[idx + 1].replace(/\/+$/, '');
}

async function checkPath(baseUrl, path) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, { redirect: 'manual' });
  if (res.status === 200) {
    return { path, status: 200, finalStatus: 200, location: null, ok: true };
  }
  if (res.status === 301) {
    const location = res.headers.get('location');
    if (!location) {
      return { path, status: 301, finalStatus: 0, location: null, ok: false };
    }
    const target = new URL(location, baseUrl).toString();
    const next = await fetch(target, { redirect: 'follow' });
    return { path, status: 301, finalStatus: next.status, location: target, ok: next.status === 200 };
  }
  return { path, status: res.status, finalStatus: res.status, location: null, ok: false };
}

async function main() {
  const baseUrl = parseBaseUrl(process.argv.slice(2));
  let failures = 0;
  for (const path of LEGACY_PATHS) {
    const result = await checkPath(baseUrl, path);
    const label = result.location
      ? `${result.status} -> ${result.location} (${result.finalStatus})`
      : `${result.status}`;
    console.log(`${result.ok ? 'PASS' : 'FAIL'} ${path} : ${label}`);
    if (!result.ok) failures++;
  }
  if (failures > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

