import type { NextConfig } from 'next';
import { lineageRedirects } from './lib/lineage-redirects';

const nextConfig: NextConfig = {
  // Customer-database drivers must not be bundled (native/dynamic requires).
  serverExternalPackages: ['pg', 'mysql2', 'mssql', 'tedious', 'nodemailer'],
  transpilePackages: [
    '@noesis/auth',
    '@noesis/billing',
    '@noesis/db',
    '@noesis/mail',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/lineage-server',
    '@noesis/query-engine',
    '@noesis/ui',
  ],
  async redirects() {
    return lineageRedirects();
  },
  // No iframe embed mode (spec section 8): the console must not be framed. Embed API routes and
  // docs are intentionally excluded from X-Frame-Options / frame-ancestors.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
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
        source: '/cli/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/app/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
