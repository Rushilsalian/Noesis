import type { NextConfig } from 'next';
import { lineageCsp } from './lib/csp';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', 'nodemailer'],
  transpilePackages: [
    '@noesis/auth',
    '@noesis/billing',
    '@noesis/db',
    '@noesis/lineage-server',
    '@noesis/lineage-viewer',
    '@noesis/mail',
    '@noesis/shared',
    '@noesis/ui',
  ],
  // The CLI prints share links as `{apiBase}/lineage/s/<slug>`; keep those (and the old viewer path) working here.
  async redirects() {
    return [
      { source: '/lineage', destination: '/', permanent: true },
      { source: '/lineage/s/:slug', destination: '/s/:slug', permanent: true },
      { source: '/docs/lineage', destination: '/docs', permanent: true },
    ];
  },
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
          { key: 'Content-Security-Policy', value: lineageCsp() },
        ],
      },
      { source: '/sign-in', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/auth/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/cli/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
