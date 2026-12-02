import { defineConfig } from './pw';

export default defineConfig({ testDir: '.', testMatch: '**/*.e2e.ts', workers: 1, retries: 0, timeout: 180_000, reporter: [['list']] });
