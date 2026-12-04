import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Customer-database drivers must not be bundled (native/dynamic requires).
  serverExternalPackages: ['pg', 'mysql2', 'mssql', 'tedious'],
  transpilePackages: [
    '@noesis/db',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/lineage-viewer',
    '@noesis/query-engine',
    '@noesis/ui',
  ],
  // No iframe embed mode (spec section 8): the console must not be framed. Embed API routes and
  // docs are intentionally excluded.
  async headers() {
    return [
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
