import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * Builds `dist/viewer.html`: one self-contained file (JS, CSS and the layout worker inlined).
 * The page reads its data from <script id="noesis-lineage-data" type="application/json">.
 */
export default defineConfig({
  root,
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    // No CSS minify: lightningcss converts colours to lab() with platform-dependent
    // float rounding, which breaks the byte-for-byte viewer drift check in CI.
    cssMinify: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rollupOptions: { input: 'viewer.html' },
  },
});
