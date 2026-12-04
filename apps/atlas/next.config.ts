import type { NextConfig } from 'next';

function supabaseOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/** CSP for /map (docs/specs/atlas.md §6). MapLibre needs blob: workers; tiles come from OpenFreeMap. */
function mapCsp(): string {
  const supabase = supabaseOrigin();
  const isDev = process.env.NODE_ENV !== 'production';
  const connect = ["'self'", 'https://tiles.openfreemap.org', ...(supabase ? [supabase] : [])];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data: https://tiles.openfreemap.org",
    `connect-src ${connect.join(' ')}`,
    'worker-src blob:',
    "child-src blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

const nextConfig: NextConfig = {
  transpilePackages: [
    '@noesis/db',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/query-engine',
    '@noesis/ui',
  ],
  async headers() {
    return [
      {
        source: '/map/:path*',
        headers: [{ key: 'Content-Security-Policy', value: mapCsp() }],
      },
    ];
  },
};

export default nextConfig;
