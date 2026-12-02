// Playwright is a devDependency of apps/web only; re-export it so these files can resolve it.
export { test, expect, defineConfig } from '../../../apps/web/node_modules/@playwright/test/index.js';
export type { Page } from '../../../apps/web/node_modules/@playwright/test/index.js';
