const { type } = require('../tools/viewer-actions');

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'Two commands. One HTML file. <span class="acc">Wifi off.</span>');
          showCard(`<div class="big">2 commands<br>1 file<br><span class="acc">0 requests</span></div>`);
        });
        await wait(2800);
      },
    },
    {
      name: 'scan',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('1 · scan', 'Reads your SQL Server catalog, <span class="acc">read-only.</span> Writes lineage.json.');
          showCard(`
            <div class="lbl">scan</div>
            <div class="cmd"><span class="p">$</span> noesis-lineage scan \\
    --server myserver --database Sales \\
    --user report_reader -o lineage.json</div>`);
        });
        await wait(3600);
      },
    },
    {
      name: 'render',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('2 · render', 'Turns that into <span class="acc">one HTML file.</span>');
          showCard(`
            <div class="lbl">render</div>
            <div class="cmd"><span class="p">$</span> noesis-lineage render \\
    -i lineage.json -o lineage.html
<span class="o">Wrote lineage.html. Open it in a browser;
nothing is loaded from the network.</span></div>`);
        });
        await wait(3800);
      },
    },
    {
      name: 'offline',
      run: async ({ page, viewer, wait }) => {
        await page.context().setOffline(true);
        await page.evaluate(() => {
          showCard('');
          setText('Opened from disk', 'No server to host. <span class="acc">Nothing to install</span> for whoever opens it.');
        });
        await wait(600);
        await viewer.click('input[type=search]', { timeout: 3000 });
        await type(viewer, 'input[type=search]', 'nightly', 90);
        await wait(300);
        await viewer.press('input[type=search]', 'Enter');
        await wait(3000);
      },
    },
    {
      name: 'csp',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Why it can’t phone home', 'The page ships with a CSP that <span class="acc">blocks network requests.</span>');
          showCard(`
            <div class="lbl">lineage.html · Content-Security-Policy</div>
<pre class="src">default-src 'none';
script-src 'unsafe-inline';
style-src 'unsafe-inline';
img-src data: blob:;
worker-src blob:;
<span class="hl">connect-src 'none'</span></pre>`);
        });
        await wait(4400);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await page.evaluate(() => {
          setText('Noesis Lineage', 'Works with the wifi off. <span class="acc">Uploads nothing.</span>');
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
