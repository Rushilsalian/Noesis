import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Customer-database drivers must not be bundled (native/dynamic requires).
  serverExternalPackages: ['pg', 'mysql2', 'mssql', 'tedious'],
  transpilePackages: [
    '@noesis/db',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/embed-sdk',
    '@noesis/lineage-viewer',
    '@noesis/query-engine',
  ],
};

export default nextConfig;
