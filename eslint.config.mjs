import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['**/.next/**', '**/node_modules/**', '**/.turbo/**', '**/dist/**', '**/next-env.d.ts', 'scripts/**', 'apps/main-site/public/assistant/*/**', 'apps/playnoesis/public/pyodide/**']),
  { settings: { react: { version: '19' } } },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'import/no-default-export': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@noesis/db/service', '**/db/src/service*'],
              message: 'The service-role client is server-only; do not import it from here.',
            },
          ],
        },
      ],
    },
  },
  {
    // No Next pages directory in packages/tests; silence the lint noise.
    files: ['packages/**', 'tests/**', 'tools/**'],
    rules: { '@next/next/no-html-link-for-pages': 'off' },
  },
  {
    files: [
      'apps/*/app/**/{page,layout,loading,error,not-found}.tsx',
      'apps/*/app/**/{sitemap,robots,opengraph-image}.{ts,tsx}',
      '**/*.config.{ts,mts,mjs,js,cjs}',
    ],
    rules: { 'import/no-default-export': 'off' },
  },
  {
    // Server-only internals: auth, mail, API routes, and server lib helpers.
    files: [
      'packages/auth/src/**/*.ts',
      'packages/mail/src/**/*.ts',
      'packages/billing/src/**/*.ts',
      'packages/lineage-server/src/**/*.ts',
      'apps/lineage/app/api/**/*.ts',
      'apps/lineage/lib/server/**/*.ts',
      'apps/web/app/api/**/*.ts',
      'apps/web/lib/server/**/*.ts',
      'apps/atlas/app/api/**/*.ts',
      'apps/atlas/lib/server/**/*.ts',
      'apps/atlas/lib/ingest/**/*.ts',
      'apps/main-site/lib/server/**/*.ts',
    ],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['apps/*/components/**', '**/*.client.{ts,tsx}', 'packages/embed-sdk/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@noesis/db/service',
                '@noesis/db/service/*',
                '**/db/src/service*',
                '@noesis/db/rls',
                '@noesis/auth',
                '@noesis/auth/*',
                '@noesis/mail',
                '@noesis/mail/*',
              ],
              message: 'Server-only DB/auth/mail modules must never reach client code or the embed SDK.',
            },
          ],
        },
      ],
    },
  },
]);
