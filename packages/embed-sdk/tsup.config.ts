import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Options } from 'tsup';

// scripts/check-embed-size.mjs sets this to measure the bundles without ECharts.
const echartsExternal = process.env['NOESIS_EMBED_ECHARTS_EXTERNAL'] === '1';
const ECHARTS = [/^echarts(\/.*)?$/, /^zrender(\/.*)?$/];

const common: Options = {
  platform: 'browser',
  target: 'es2022',
  minify: true,
  treeshake: true,
  sourcemap: false,
  clean: false,
  define: { 'process.env.NODE_ENV': '"production"' },
};

export default defineConfig([
  // <noesis-dashboard>: bundles its own React; ECharts becomes a lazy chunk (or stays external).
  {
    ...common,
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    splitting: true,
    dts: true,
    noExternal: [/^@noesis\//, 'react', 'react-dom', ...(echartsExternal ? [] : ECHARTS)],
    external: echartsExternal ? ECHARTS : [],
  },
  // React component: host React and ECharts stay external.
  {
    ...common,
    entry: { react: 'src/react.tsx' },
    format: ['esm'],
    // Keep the chart canvas (the only ECharts importer) in a lazy chunk.
    splitting: true,
    dts: true,
    define: {},
    // Rollup's tree-shaking pass drops module directives, so the build re-adds it below.
    async onSuccess() {
      const file = 'dist/react.js';
      const code = readFileSync(file, 'utf8');
      if (!code.startsWith('"use client"')) writeFileSync(file, `"use client";
${code}`);
    },
    noExternal: [/^@noesis\//],
    external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', ...ECHARTS],
  },
  // Docs-only subpath: the default token values, no runtime code.
  {
    ...common,
    entry: { 'theme-defaults': 'src/theme-defaults.ts' },
    format: ['esm'],
    dts: true,
  },
  // Script-tag build: one file, everything inlined (ECharts included, no code splitting in IIFE).
  {
    ...common,
    entry: { 'noesis-embed': 'src/global.ts' },
    format: ['iife'],
    globalName: 'NoesisEmbed',
    dts: false,
    noExternal: [/^@noesis\//, 'react', 'react-dom', ...(echartsExternal ? [] : ECHARTS)],
    external: echartsExternal ? ECHARTS : [],
  },
]);
