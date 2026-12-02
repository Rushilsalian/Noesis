import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['**/.next/**', '**/node_modules/**', '**/next-env.d.ts']),
  { settings: { react: { version: '19' } } },
  {
    rules: { '@typescript-eslint/no-explicit-any': 'error', 'import/no-default-export': 'error' },
  },
  {
    files: ['app/**/{page,layout}.tsx', '**/*.config.{ts,mts,mjs}'],
    rules: { 'import/no-default-export': 'off' },
  },
]);
