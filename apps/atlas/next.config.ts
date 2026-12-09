import type { NextConfig } from 'next';

/** CSP for /map (docs/specs/atlas.md §6). MapLibre needs blob: workers; tiles come from OpenFreeMap. */
function mapCsp(): string {
  const isDev = process.env.NODE_ENV !== 'production';
  const connect = ["'self'", 'https://tiles.openfreemap.org'];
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
  serverExternalPackages: ['pg', 'nodemailer'],
  transpilePackages: [
    '@noesis/auth',
    '@noesis/db',
    '@noesis/mail',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/query-engine',
    '@noesis/ui',
  ],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        source: '/sign-in',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/auth/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/map/:path*',
        headers: [{ key: 'Content-Security-Policy', value: mapCsp() }],
      },
    ];
  },
};

export default nextConfig;
