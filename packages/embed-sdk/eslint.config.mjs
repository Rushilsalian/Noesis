import { defineConfig, globalIgnores } from 'eslint/config';
import root from '../../eslint.config.mjs';

// The SDK runs in customers' browsers: no server clients, query engine or Node built-ins.
export default defineConfig([
  ...root,
  globalIgnores(['dist/**']),
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@noesis/db', '@noesis/db/*', '**/db/src/**'], message: 'The SDK must not import database or service clients.' },
            { group: ['@noesis/query-engine', '@noesis/query-engine/*'], message: 'Server-only package.' },
            { group: ['@supabase/*'], message: 'The SDK talks only to the Noesis API with the embed token.' },
            { group: ['node:*'], message: 'Browser code: no Node built-ins.' },
          ],
        },
      ],
    },
  },
]);
