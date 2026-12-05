const { type, domClick, scrollToText } = require('../tools/viewer-actions');

const openObject = async (viewer, wait, query) => {
  await domClick(viewer, 'button[aria-label="Close details"]', null);
  await viewer.fill('input[type=search]', '', { timeout: 3000 });
  await viewer.click('input[type=search]', { timeout: 3000 });
  await type(viewer, 'input[type=search]', query, 70);
  await wait(300);
  await viewer.press('input[type=search]', 'Enter');
  await wait(400);
  await scrollToText(viewer, 'Parse status');
};

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, wait }) => {
        await page.evaluate(() => setText('Fair question', 'Does it handle dynamic SQL? <span class="acc">Partly.</span> Here’s where it stops.'));
        await wait(2600);
      },
    },
    {
      name: 'literal',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Where it works', 'SQL in a <span class="acc">string literal</span> gets parsed like any other code.');
          showCard(`
            <div class="lbl">parsed</div>
            <div class="cmd">EXEC (N'SELECT … FROM Sales.Customer');</div>
            <div class="cmd">EXEC sp_executesql N'SELECT …';</div>`);
        });
        await wait(3400);
      },
    },
    {
      name: 'runtime',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Where it can’t', 'Built at run time? <span class="acc">Nobody</span> can know the tables from the text.');
          showCard(`
            <div class="lbl">legacy.usp_dyn_rpt_by_tbl</div>
<pre class="src">SET @sql = N'SELECT TOP (' + CAST(@TopN AS nvarchar(10))
         + N') * FROM Sales.' + QUOTENAME(@TblNm);
<span class="hl">EXEC (@sql);</span></pre>`);
        });
        await wait(3600);
      },
    },
    {
      name: 'partial',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => {
          showCard('');
          setText('So it says so', 'Marked <span class="acc">partial</span>: dynamic_sql, line 21. The static parts stay on the map.');
        });
        await openObject(viewer, wait, 'usp_dyn_rpt');
        await wait(3800);
      },
    },
    {
      name: 'encrypted',
      run: async ({ page, viewer, wait }) => {
        await page.evaluate(() => setText('WITH ENCRYPTION', 'Can’t be read at all. Marked <span class="acc">failed</span>, edges from sys.sql_expression_dependencies.'));
        await openObject(viewer, wait, 'usp_enc');
        await wait(4000);
      },
    },
    {
      name: 'summary',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('My test schema', '23 objects, written to be <span class="acc">ugly on purpose</span>.');
          showCard(`
            <div class="lbl">legacy schema · parse status</div>
            <div class="big">20 ok<br><span class="acc">2 partial</span><br>1 failed</div>`);
        });
        await wait(3400);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'I’d rather show you the gap than a clean map that’s <span class="acc">hiding one</span>.');
          showCard(`
            <div class="big">Want the repo?</div>
            <div class="sub">Comment <span class="kw">LINEAGE</span> and I’ll DM it to you.</div>
            <div class="sub" style="font-size:32px;color:#8B95A5">SQL Server · Apache-2.0 · runs on your machine</div>`);
        });
        await wait(4200);
      },
    },
  ],
};
