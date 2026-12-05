const { type, domClick, scrollToText } = require('../tools/viewer-actions');

const openObject = async (viewer, wait, query) => {
  await domClick(viewer, 'button[aria-label="Close details"]', null);
  await viewer.fill('input[type=search]', '', { timeout: 3000 });
  await viewer.click('input[type=search]', { timeout: 3000 });
  await type(viewer, 'input[type=search]', query, 60);
  await wait(250);
  await viewer.press('input[type=search]', 'Enter');
  await wait(350);
  await scrollToText(viewer, 'Parse status');
};

const beat = (kicker, line) => ({ page }) => page.evaluate(([k, l]) => setText(k, l), [kicker, line]);

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Parser test', 'I wrote 23 SQL Server objects <span class="acc">to break my own parser.</span>');
          showCard(`<div class="big">23 objects<br><span class="acc">written to be ugly</span></div>`);
        });
        await wait(3000);
      },
    },
    {
      name: 'cursor',
      run: async (ctx) => {
        await ctx.page.evaluate(() => showCard(''));
        await beat('A cursor', 'usp_cur_emp_vac: cursor over Employee. <span class="acc">ok.</span>')(ctx);
        await openObject(ctx.viewer, ctx.wait, 'cur_emp');
        await ctx.wait(2300);
      },
    },
    {
      name: 'merge',
      run: async (ctx) => {
        await beat('Two MERGEs', 'usp_mrg_multi: two UPDATE SET clauses. <span class="acc">ok.</span>')(ctx);
        await openObject(ctx.viewer, ctx.wait, 'mrg_multi');
        await ctx.wait(2300);
      },
    },
    {
      name: 'apply',
      run: async (ctx) => {
        await beat('CROSS APPLY', 'usp_sp_comm_calc: into an inline function. <span class="acc">ok.</span>')(ctx);
        await openObject(ctx.viewer, ctx.wait, 'comm_calc');
        await ctx.wait(2300);
      },
    },
    {
      name: 'list',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('And the rest', '<span class="acc">20 of 23</span> parsed clean.');
          showCard(`
            <div class="lbl">also in the test schema</div>
            <div class="cmd">CTEs · UPDATE … FROM JOIN
SELECT INTO · table variable
UNION ALL across schemas
nested EXEC · linked server</div>`);
        });
        await wait(3800);
      },
    },
    {
      name: 'misses',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('The other 3', 'Flagged, <span class="acc">not hidden.</span>');
          showCard(`
            <div class="lbl">legacy schema · parse status</div>
            <div class="big">20 ok<br><span class="acc">2 partial</span> <span style="font-size:40px;color:#8B95A5">runtime dynamic SQL</span><br>1 failed <span style="font-size:40px;color:#8B95A5">WITH ENCRYPTION</span></div>`);
        });
        await wait(4000);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'The test I run <span class="acc">before I trust it.</span>');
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
