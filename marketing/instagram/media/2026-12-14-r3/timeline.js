const { type, domClick, selectHops } = require('../tools/viewer-actions');

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => setText('It runs every night', '<span class="acc">sp_x_nightly_batch.</span> What does it actually change?'));
        await wait(700);
        await viewer.click('input[type=search]', { timeout: 3000 });
        await type(viewer, 'input[type=search]', 'nightly', 90);
        await wait(700);
      },
    },
    {
      name: 'open',
      run: async ({ page, viewer, wait }) => {
        await viewer.press('input[type=search]', 'Enter');
        await page.evaluate(() => setText('I didn’t open it', 'I asked the map for <span class="acc">everything downstream.</span>'));
        await wait(1800);
        await selectHops(viewer, 'down');
        await selectHops(viewer, '3');
        await wait(300);
        await domClick(viewer, 'button', 'Focus on this object');
        await wait(300);
        await domClick(viewer, 'button[aria-label="Close details"]', null);
        await wait(300);
        await domClick(viewer, 'button[aria-label="Fit View"]', null);
        await wait(1400);
      },
    },
    {
      name: 'calls',
      run: async ({ page, wait }) => {
        await page.evaluate(() => setText('The call chain', 'It calls <span class="acc">4 procs</span> directly. Follow the calls and it’s <span class="acc">8.</span>'));
        await page.mouse.move(330, 1170);
        for (let i = 0; i < 8; i++) {
          await page.mouse.wheel(0, -60);
          await wait(110);
        }
        await wait(2600);
      },
    },
    {
      name: 'writes',
      run: async ({ page, wait }) => {
        await page.evaluate(() => setText('What moves', 'Those 8 write to <span class="acc">6 tables.</span>'));
        await wait(500);
        await page.mouse.move(900, 1250);
        await page.mouse.down();
        await page.mouse.move(250, 1250, { steps: 50 });
        await page.mouse.up();
        await wait(1600);
      },
    },
    {
      name: 'tables',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('The blast radius', 'Of one job, <span class="acc">before anyone touches it.</span>');
          showCard(`
            <div class="lbl">sp_x_nightly_batch writes, via 8 procs</div>
            <div class="cmd">dbo.ErrorLog            <span class="o">error log</span>
legacy.stg_ord_x        <span class="o">staging</span>
legacy.tbl_prod_snap    <span class="o">snapshot</span>
legacy.tbl_cust_agg     <span class="o">aggregate</span>
legacy.tbl_audit_log    <span class="o">audit log</span>
legacy.tmp_ord_dump     <span class="o">created at run time</span></div>`);
        });
        await wait(5000);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'Read-only. <span class="acc">Nothing executes.</span>');
          showCard(`
            <div class="big">Want the repo?</div>
            <div class="sub">Comment <span class="kw">LINEAGE</span> and I’ll DM it to you.</div>
            <div class="sub" style="font-size:32px;color:#8B95A5">SQL Server · Apache-2.0 · runs on your machine</div>`);
        });
        await wait(4000);
      },
    },
  ],
};
