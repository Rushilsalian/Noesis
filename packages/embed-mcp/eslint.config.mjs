import { defineConfig, globalIgnores } from 'eslint/config';
import root from '../../eslint.config.mjs';

// A local stdio tool: it calls only the public Noesis API with the customer's API key.
export default defineConfig([
  ...root,
  globalIgnores(['dist/**']),
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@noesis/db', '@noesis/db/*', '@noesis/auth', '@noesis/auth/*'], message: 'No database or session access from the MCP server.' },
            { group: ['@noesis/query-engine', '@noesis/query-engine/*'], message: 'Server-only package.' },
            { group: ['@supabase/*'], message: 'The MCP server talks only to the public Noesis API.' },
          ],
        },
      ],
    },
  },
]);
