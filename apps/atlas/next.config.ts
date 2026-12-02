import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@noesis/db',
    '@noesis/shared',
    '@noesis/charts',
    '@noesis/query-engine',
  ],
};

export default nextConfig;
