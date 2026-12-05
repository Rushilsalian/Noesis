const { type, domClick, scrollToText, selectHops } = require('../tools/viewer-actions');

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => setText('Nobody documented this proc', 'What does <span class="acc">usp_RptCustRev_v2_FINAL</span> read?'));
        await wait(700);
        await viewer.click('input[type=search]', { timeout: 3000 });
        await type(viewer, 'input[type=search]', 'RptCust', 90);
        await wait(600);
      },
    },
    {
      name: 'open',
      run: async ({ page, viewer, wait }) => {
        await viewer.press('input[type=search]', 'Enter');
        await page.evaluate(() => setText('So I didn’t open it', 'I scanned the catalog instead. <span class="acc">Read-only.</span>'));
        await wait(2400);
      },
    },
    {
      name: 'graph',
      run: async ({ page, viewer, wait }) => {
        await selectHops(viewer, '1');
        await domClick(viewer, 'button', 'Focus on this object');
        await wait(300);
        await domClick(viewer, 'button[aria-label="Close details"]', null);
        await wait(300);
        await domClick(viewer, 'button[aria-label="Fit View"]', null);
        await wait(300);
        await page.mouse.move(900, 1100);
        for (let i = 0; i < 5; i++) {
          await page.mouse.wheel(0, -60);
          await wait(120);
        }
        await page.evaluate(() => setText('Reads (5)', 'Person, Product, Customer, and both <span class="acc">sales order</span> tables.'));
        await wait(900);
        await page.mouse.move(450, 1430);
        await page.mouse.down();
        await page.mouse.move(900, 1430, { steps: 40 });
        await page.mouse.up();
        await wait(1500);
      },
    },
    {
      name: 'rules',
      run: async ({ page, viewer, wait }) => {
        await viewer.fill('input[type=search]', 'RptCust', { timeout: 3000 });
        await wait(200);
        await viewer.press('input[type=search]', 'Enter');
        await page.evaluate(() => setText('Rules, pulled from the T-SQL', '4 joins · 3 filters · 2 GROUP BYs. <span class="acc">HAVING over 5,000.</span>'));
        await wait(600);
        await scrollToText(viewer, 'Reads (');
        await wait(1400);
        await scrollToText(viewer, 'Rules (');
        await wait(3400);
      },
    },
    {
      name: 'commands',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Two commands', 'scan writes a JSON file. render writes <span class="acc">one HTML file</span> that opens offline.');
          showCard(`
            <div class="lbl">1 · scan (read-only)</div>
            <div class="cmd"><span class="p">$</span> noesis-lineage scan \\
    --server myserver --database Sales \\
    --user report_reader -o lineage.json</div>
            <div class="lbl">2 · render</div>
            <div class="cmd"><span class="p">$</span> noesis-lineage render \\
    -i lineage.json -o lineage.html
<span class="o">Wrote lineage.html. Open it in a browser;
nothing is loaded from the network.</span></div>`);
        });
        await wait(5200);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'Open source. <span class="acc">Uploads nothing.</span>');
          showCard(`
            <div class="big">Want the repo?</div>
            <div class="sub">Comment <span class="kw">LINEAGE</span> and I’ll DM it to you.</div>
            <div class="sub" style="font-size:32px;color:#8B95A5">SQL Server · Apache-2.0 · runs on your machine</div>`);
        });
        await wait(3800);
      },
    },
  ],
};
