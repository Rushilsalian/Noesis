const card = (page, kicker, line, html) => page.evaluate(([k, l, h]) => { setText(k, l); showCard(h); }, [kicker, line, html]);

module.exports = {
  steps: [
    {
      name: 'hook',
      run: async ({ page, wait }) => {
        await card(page, 'DBAs, read this', 'Stop handing out <span class="acc">sa</span> so a tool can draw your schema.', `
          <div class="lbl">what the tool asked for</div>
          <div class="big" style="text-decoration:line-through;color:#8B95A5">sysadmin</div>`);
        await wait(3000);
      },
    },
    {
      name: 'grant',
      run: async ({ page, wait }) => {
        await card(page, 'What it needs', 'Reading procs takes <span class="acc">one grant.</span>', `
          <div class="lbl">the grant</div>
          <div class="cmd">GRANT VIEW DEFINITION
TO [lineage_reader];</div>
          <div class="sub">Covers <span class="kw">sys.sql_modules</span>. That’s it.</div>`);
        await wait(3600);
      },
    },
    {
      name: 'readonly',
      run: async ({ page, wait }) => {
        await card(page, 'What it runs', 'SELECTs on catalog views. <span class="acc">Never a write.</span>', `
          <div class="lbl">connection</div>
          <div class="cmd">ApplicationIntent=ReadOnly</div>
          <div class="lbl">noesis-lineage scan --help</div>
          <div class="cmd"><span class="o">Scan a SQL Server database (read-only)
and write lineage.json.</span></div>`);
        await wait(4200);
      },
    },
    {
      name: 'rowcounts',
      run: async ({ page, wait }) => {
        await card(page, 'Row counts?', 'Optional. <span class="acc">No flag, no grant.</span>', `
          <div class="lbl">only with</div>
          <div class="cmd"><span class="p">$</span> noesis-lineage scan … --row-counts</div>
          <div class="sub">reads <span class="kw">sys.dm_db_partition_stats</span><br>needs VIEW DATABASE STATE</div>`);
        await wait(4200);
      },
    },
    {
      name: 'ask',
      run: async ({ page, wait }) => {
        await card(page, 'Rule of thumb', 'If a tool wants more for a diagram, <span class="acc">ask it why.</span>', `
          <div class="big">sa → <span class="acc">VIEW DEFINITION</span></div>
          <div class="sub">db_datareader not required</div>`);
        await wait(3400);
      },
    },
    {
      name: 'end',
      run: async ({ page, wait }) => {
        await card(page, 'Noesis Lineage', 'One grant. <span class="acc">Read-only.</span>', `
          <div class="big">Want the repo?</div>
          <div class="sub">Comment <span class="kw">LINEAGE</span> and I’ll DM it to you.</div>
          <div class="sub" style="font-size:32px;color:#8B95A5">SQL Server · Apache-2.0 · runs on your machine</div>`);
        await wait(4000);
      },
    },
  ],
};
