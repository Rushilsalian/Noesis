import { expect, test, type Page } from '@playwright/test';

const press = (page: Page, name: RegExp | string) => page.getByRole('button', { name }).click();
const long = { timeout: 120_000 };

/** Start as a player who finished the install level. */
const installed = (page: Page, mode: 'lineage' | 'embed') =>
  page.addInitScript((key) => {
    if (!localStorage.getItem('playnoesis-progress-v1')) {
      localStorage.setItem('playnoesis-progress-v1', JSON.stringify({ [key]: { best: 100, max: 100, stars: 3, completedAt: '2026-01-01T00:00:00Z' } }));
    }
  }, `${mode}:install`);

const type = async (page: Page, text: string) => {
  const line = page.getByRole('textbox');
  await line.fill(text);
  await line.press('Enter');
};

test('Lineage: Kirana Mart from briefing to debrief', async ({ page }) => {
  await installed(page, 'lineage');
  await page.goto('/lineage/kirana-mart');
  await press(page, /accept mission/i);

  await type(page, 'grant view definition to report_reader');
  await press(page, 'Lights out');

  // Blind round: no report is labelled.
  await expect(page.getByRole('button', { name: /, report/ })).toHaveCount(0);
  await press(page, 'Start round');
  await press(page, 'Pause');
  await press(page, 'Resume');
  await press(page, /run noesis-lineage scan/i).catch(async () => {
    await page.getByRole('dialog').waitFor(long);
    await press(page, /run noesis-lineage scan/i);
  });

  // Task: scan with the flags in another order, trace a table, read the result.
  await type(page, "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --database KiranaSales --server POS-DB01 --user report_reader -o lineage.json");
  await expect(page.getByRole('log')).toContainText('13 nodes, 14 edges');
  await type(page, 'uvx noesis-lineage impact dbo.Products');
  await expect(page.getByRole('log')).toContainText('[dbo].[products].CostPrice');
  await press(page, /Margin in dbo\.vw_ProductMargin/);
  await press(page, 'Contain the spill');

  // Spill with no shields is lost, then retried and won.
  await press(page, 'Start round');
  await page.getByRole('dialog').getByRole('button', { name: 'Retry the spill' }).click(long);
  for (const name of ['usp_BuildDailyRevenue', 'vw_ProductMargin']) {
    await page.getByRole('button', { name: new RegExp(name) }).click();
  }
  await press(page, 'Start round');
  await page.getByRole('dialog').getByRole('button', { name: /hunt the root cause/i }).click(long);

  await press(page, 'Start round');
  for (const name of ['rpt.DailyRevenue', 'rpt.usp_BuildDailyRevenue', 'dbo.Sales', 'etl.usp_LoadPosSales']) {
    // A real mouse click: locator.click() would wait for the pulsing node to stand still.
    const node = page.getByRole('button', { name: `Move to ${name}` });
    await node.scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {});
    const box = (await node.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  await press(page, "'VOID'");
  await expect(page.getByRole('status')).toContainText('voided bill');
  await press(page, "'UPI'");
  await page.getByRole('dialog').getByRole('button', { name: /mission debrief/i }).click(long);
  await expect(page.getByRole('link', { name: /next level · citycare/i })).toBeVisible();
});

test('Embed: ClinicFlow from briefing to debrief', async ({ page }) => {
  await installed(page, 'embed');
  await page.goto('/embed/clinicflow');
  await press(page, /accept mission/i);
  await type(page, 'clinic_id');
  await press(page, /Create a view that joins clinic_id/);
  await press(page, 'Go live');
  await press(page, /start wave 1/i);
  await page.getByRole('button', { name: /start wave 2/i }).waitFor(long);
  await expect(page.getByRole('heading', { name: /reached the wrong customer/ })).toBeVisible();

  const install = async (module: RegExp, slot: number) => {
    await press(page, module);
    await page.getByRole('button', { name: new RegExp(`(Empty slot|Slot) ${slot}`) }).press('Enter'); // by keyboard: the slot pulses and can sit under the header
  };
  await install(/^Tenant filter/, 1);
  await install(/^Signed token/, 2);
  await press(page, /start wave 2/i);
  await page.getByRole('button', { name: /start wave 3/i }).waitFor(long);
  await install(/^Allowed origins/, 3);
  await press(page, /start wave 3/i);
  await page.getByRole('dialog').getByRole('button', { name: /mission debrief/i }).click(long);
  await expect(page.getByRole('link', { name: /next level · schooldesk/i })).toBeVisible();
});
