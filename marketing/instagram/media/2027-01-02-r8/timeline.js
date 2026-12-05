const card = (page, kicker, line, html) => page.evaluate(([k, l, h]) => { setText(k, l); showCard(h); }, [kicker, line, html]);

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, wait }) => {
        await card(page, 'Noesis Lineage', 'Your laptop. <span class="acc">Your file.</span>', `
          <div class="big">What leaves<br>your machine?</div>
          <div class="sub">Only what you choose to send.</div>`);
        await wait(2800);
      },
    },
    {
      name: 'offline',
      run: async ({ page, wait }) => {
        await card(page, 'scan and render', 'Never touch the network. <span class="acc">One connection:</span> your SQL Server.', `
          <div class="lbl">scan</div>
          <div class="cmd">opens one connection, via the ODBC driver,
to the SQL Server you point it at</div>
          <div class="lbl">render</div>
          <div class="cmd">writes an HTML file whose CSP
forbids every network request</div>`);
        await wait(4200);
      },
    },
    {
      name: 'share',
      run: async ({ page, wait }) => {
        await card(page, 'share', 'The only command that uploads. <span class="acc">Only when you run it.</span>', `
          <div class="lbl">what share prints first</div>
          <div class="cmd"><span class="o">About to upload (includes procedure logic
and filter rules):</span>
  to:         …
  title:      …
  visibility: private
  objects:    …
  size:       … bytes</div>`);
        await wait(4400);
      },
    },
    {
      name: 'ask',
      run: async ({ page, wait }) => {
        await card(page, 'Then it asks', 'The default answer is <span class="acc">no.</span>', `
          <div class="cmd">Upload this file? [y/N]</div>
          <div class="lbl">in a script, without --yes</div>
          <div class="cmd"><span class="o">Refusing to upload without confirmation.
Pass --yes.</span></div>`);
        await wait(4200);
      },
    },
    {
      name: 'none',
      run: async ({ page, wait }) => {
        await card(page, 'And otherwise', '<span class="acc">Nothing</span> phones home.', `
          <div class="big">No telemetry.<br>No update checks.</div>`);
        await wait(2800);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await card(page, 'Noesis Lineage', 'Your file stays yours <span class="acc">until you decide.</span>', `
          <div class="big">Want the repo?</div>
          <div class="sub">Comment <span class="kw">LINEAGE</span> and I’ll DM it to you.</div>
          <div class="sub" style="font-size:32px;color:#8B95A5">SQL Server · Apache-2.0 · runs on your machine</div>`);
        await wait(4000);
      },
    },
  ],
};
