import { expect, test, type Page } from '@playwright/test';

const press = (page: Page, name: RegExp | string) => page.getByRole('button', { name }).click();
const long = { timeout: 120_000 };

test('Lineage: Kirana Mart from briefing to debrief', async ({ page }) => {
  await page.goto('/lineage/kirana-mart');
  await press(page, /accept mission/i);

  // Blind round: no report is labelled.
  await expect(page.getByRole('button', { name: /, report/ })).toHaveCount(0);
  await press(page, 'Pause');
  await press(page, 'Resume');
  await press(page, /run noesis-lineage scan/i).catch(async () => {
    await page.getByRole('dialog').waitFor(long);
    await press(page, /run noesis-lineage scan/i);
  });

  // Spill with no shields is lost, then retried and won.
  await page.getByRole('dialog').getByRole('button', { name: 'Retry the spill' }).click(long);
  for (const name of ['usp_BuildDailyRevenue', 'vw_ProductMargin']) {
    await page.getByRole('button', { name: new RegExp(name) }).click();
  }
  await page.getByRole('dialog').getByRole('button', { name: /hunt the root cause/i }).click(long);

  for (const name of ['rpt.DailyRevenue', 'rpt.usp_BuildDailyRevenue', 'dbo.Sales', 'etl.usp_LoadPosSales']) {
    await press(page, `Move to ${name}`);
  }
  await press(page, "'VOID'");
  await expect(page.getByRole('status')).toContainText('voided bill');
  await press(page, "'UPI'");
  await page.getByRole('dialog').getByRole('button', { name: /mission debrief/i }).click(long);
  await expect(page.getByRole('link', { name: /next level · citycare/i })).toBeVisible();
});

test('Embed: ClinicFlow from briefing to debrief', async ({ page }) => {
  await page.goto('/embed/clinicflow');
  await press(page, /accept mission/i);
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
