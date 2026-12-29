import { expect, test, type Page } from '@playwright/test';
import { EMBED_INSTALL_STEPS, EMBED_REAL_STEPS } from '../lib/sandbox/embed-install';
import { LINEAGE_INSTALL_STEPS } from '../lib/sandbox/lineage-install';
import type { Step } from '../lib/sandbox/types';

const pick = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true }).click();

async function play(page: Page, steps: readonly Step[], typed: boolean) {
  for (const s of steps) {
    await expect(page.getByRole('heading', { name: s.title, exact: true })).toBeVisible();
    if (typed && s.accept) {
      await page.getByRole('textbox').fill(s.answer);
      await page.getByRole('textbox').press('Enter');
    } else {
      await pick(page, s.answer);
    }
  }
  await pick(page, 'Mission debrief');
  await expect(page.getByText('Mission complete')).toBeVisible();
}

test('a new player must install first, then level 2 opens', async ({ page }) => {
  await page.goto('/lineage/kirana-mart');
  await expect(page.getByRole('heading', { name: /is locked/ })).toBeVisible();
  await page.getByRole('link', { name: 'Play level 1' }).click();
  await page.getByRole('button', { name: /Click-through/ }).click();

  // A wrong pick explains itself, and switching style keeps finished steps.
  await pick(page, 'npm install noesis-lineage');
  await expect(page.getByRole('status').filter({ hasText: 'not an npm package' })).toBeVisible();
  await pick(page, LINEAGE_INSTALL_STEPS[0]!.answer);
  await pick(page, 'Guided terminal');
  await expect(page.getByText(`Step 2 of ${LINEAGE_INSTALL_STEPS.length}`)).toBeVisible();
  await pick(page, 'Click-through');
  await play(page, LINEAGE_INSTALL_STEPS.slice(1), false);

  await page.getByRole('link', { name: /next level · kirana/i }).click();
  await expect(page.getByRole('button', { name: /accept mission/i })).toBeVisible();
  await page.goto('/lineage/citycare-billing');
  await expect(page.getByRole('link', { name: 'Play level 2' })).toBeVisible();
});

test('Lineage install in the guided terminal', async ({ page }) => {
  await page.goto('/lineage/install');
  await page.getByRole('button', { name: /Guided terminal/ }).click();
  await play(page, LINEAGE_INSTALL_STEPS, true);
});

for (const [name, steps, typed] of [
  ['Guided terminal', EMBED_INSTALL_STEPS, true],
  ['Click-through', EMBED_INSTALL_STEPS, false],
  ['Use your own workspace', EMBED_REAL_STEPS, false],
] as const) {
  test(`Embed install: ${name}`, async ({ page }) => {
    await page.goto('/embed/install');
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await play(page, steps, typed);
  });
}

test('the real CLI runs in the browser', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/lineage/install');
  await page.getByRole('button', { name: /Run it for real/ }).click();
  const log = page.getByRole('log');
  const run = page.getByRole('button', { name: 'Run', exact: true });
  await expect(log).toContainText('Ready.', { timeout: 120_000 });
  for (const [command, output] of [
    ['noesis-lineage share', 'nothing leaves this tab'],
    ['uvx noesis-lineage scan-files kirana', 'Wrote lineage.json: 13 nodes, 12 edges'],
    ['noesis-lineage render', 'Wrote lineage.html'],
  ] as const) {
    await page.getByRole('textbox').fill(command);
    await run.click();
    await expect(log).toContainText(output, { timeout: 30_000 });
    await expect(run).toBeEnabled();
  }
  await pick(page, 'Open the map');
  await expect(page.frameLocator('iframe').getByText(/13 of 13 objects shown/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('textbox').fill('noesis-lineage impact dbo.Sales');
  await run.click();
  await expect(log).toContainText('6 hop(s)', { timeout: 30_000 });
  await pick(page, 'Mission debrief');
  await expect(page.getByText('Mission complete')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a blocked download offers the guided terminal', async ({ page }) => {
  await page.context().route(/jsdelivr\.net|pypi\.org|pythonhosted\.org/, (r) => r.abort());
  await page.goto('/lineage/install');
  await page.getByRole('button', { name: /Run it for real/ }).click();
  // Python itself comes from this site, so it starts and then misses its first package.
  await expect(page.getByRole('alert').filter({ hasText: 'could not run here' })).toContainText('micropip', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Use the guided terminal' }).click({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: LINEAGE_INSTALL_STEPS[0]!.title })).toBeVisible();
});
