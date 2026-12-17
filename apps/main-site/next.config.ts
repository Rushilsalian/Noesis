import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', 'nodemailer'],
  transpilePackages: ['@noesis/ui', '@noesis/shared', '@noesis/db', '@noesis/auth', '@noesis/mail'],
  async redirects() {
    return [
      { source: '/lineage', destination: '/products/lineage', statusCode: 301 },
      { source: '/embed', destination: '/products/embed', statusCode: 301 },
      { source: '/atlas', destination: '/products/atlas', statusCode: 301 },
      { source: '/gitql', destination: '/products/gitql', statusCode: 301 },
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
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
      {
        // P2 assets live under a versioned path, so they never change in place.
        source: '/assistant/models/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/assistant/ort/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // P1 index is unversioned: always revalidate.
        source: '/assistant/index.json',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
    ];
  },
};

export default nextConfig;
