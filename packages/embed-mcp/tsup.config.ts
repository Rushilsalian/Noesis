import { defineConfig } from 'tsup';

// One self-contained Node entry: @noesis/shared and zod are bundled so the bin runs from `dist`.
export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  sourcemap: false,
  dts: false,
  noExternal: [/^@noesis\//, 'zod'],
  banner: { js: '#!/usr/bin/env node' },
});
