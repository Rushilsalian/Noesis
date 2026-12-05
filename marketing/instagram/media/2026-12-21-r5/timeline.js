const { type, domClick, scrollToText, selectHops } = require('../tools/viewer-actions');

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => setText('Legacy SQL Server', 'Is your stored procedure the <span class="acc">only documentation?</span>'));
        await wait(700);
        await viewer.click('input[type=search]', { timeout: 3000 });
        await type(viewer, 'input[type=search]', 'comm_calc', 90);
        await wait(600);
      },
    },
    {
      name: 'open',
      run: async ({ page, viewer, wait }) => {
        await viewer.press('input[type=search]', 'Enter');
        await page.evaluate(() => setText('usp_sp_comm_calc', 'It calculates sales commission. So <span class="acc">who actually gets paid?</span>'));
        await wait(2800);
      },
    },
    {
      name: 'where',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => setText('Rule 1, in a WHERE', 'Current employees only, and only <span class="acc">with a sales quota.</span>'));
        await scrollToText(viewer, 'Rules (');
        await wait(3600);
      },
    },
    {
      name: 'having',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Rule 2, in a HAVING', 'And only past <span class="acc">250,000 in sales.</span>');
          showCard(`
            <div class="lbl">filter · from usp_sp_comm_calc</div>
            <pre class="src">GROUP BY sp.BusinessEntityID, p.LastName,
         st.Name, sp.CommissionPct
<span class="hl">HAVING  SUM(o.SubTotal) > 250000;</span></pre>`);
        });
        await wait(3800);
      },
    },
    {
      name: 'graph',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => {
          showCard('');
          setText('To get there', 'It reads <span class="acc">4 tables</span> and calls <span class="acc">2 functions.</span>');
        });
        await selectHops(viewer, '1');
        await domClick(viewer, 'button', 'Focus on this object');
        await wait(300);
        await domClick(viewer, 'button[aria-label="Close details"]', null);
        await wait(300);
        await domClick(viewer, 'button[aria-label="Fit View"]', null);
        await wait(500);
        await page.mouse.move(250, 1170);
        for (let i = 0; i < 7; i++) {
          await page.mouse.wheel(0, -60);
          await wait(110);
        }
        await wait(1200);
        await page.mouse.move(950, 1250);
        await page.mouse.down();
        await page.mouse.move(150, 1250, { steps: 70 });
        await page.mouse.up();
        await wait(1200);
      },
    },
    {
      name: 'point',
      run: async ({ page, wait }) => {
        await page.evaluate(() => setText('I didn’t read the proc', 'The scan <span class="acc">pulled the rules out.</span> Read-only.'));
        await wait(2600);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'For when there <span class="acc">aren’t any docs.</span>');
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
