import type { NextConfig } from 'next';

// Static marketing site: no Supabase. The only workspace package is the design system.
const nextConfig: NextConfig = {
  transpilePackages: ['@noesis/ui'],
};

export default nextConfig;
