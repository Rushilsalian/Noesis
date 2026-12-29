import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Always define the assistant flag at build time so flag-off builds drop the widget code entirely
  // (Turbopack only inlines NEXT_PUBLIC_* values that exist; an unset one stays a runtime lookup).
  env: { NEXT_PUBLIC_ASSISTANT: process.env.NEXT_PUBLIC_ASSISTANT ?? '0' },
  serverExternalPackages: ['pg', 'nodemailer'],
  transpilePackages: ['@noesis/ui', '@noesis/shared', '@noesis/db', '@noesis/auth', '@noesis/mail'],
  async redirects() {
    return [
      { source: '/lineage', destination: '/products/lineage', statusCode: 301 },
      { source: '/embed', destination: '/products/embed', statusCode: 301 },
      { source: '/atlas', destination: '/products/atlas', statusCode: 301 },
      { source: '/gitql', destination: '/products/gitql', statusCode: 301 },
      // PlayNoesis has its own host. Temporary, so the path can change later.
      { source: '/play/:path*', destination: 'https://play.usenoesis.dev/:path*', permanent: false },
      { source: '/playnoesis/:path*', destination: 'https://play.usenoesis.dev/:path*', permanent: false },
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
        // Model and ONNX runtime sit under /assistant/<assetVersion>/ (first 8 hex of model.lock.json's hash),
        // so a given URL never changes content.
        source: '/assistant/:v/:dir(models|ort)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // index.json is unversioned (it names the asset version): always revalidate.
        source: '/assistant/index.json',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
    ];
  },
};

export default nextConfig;
