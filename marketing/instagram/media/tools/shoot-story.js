const { chromium } = require('playwright');
const path = require('path');
const [html, outDir, namesCsv, h, transparent] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: +h } });
  await p.goto('file://' + path.resolve(html));
  await p.evaluate(() => document.fonts.ready);
  const secs = await p.$$('section');
  const names = namesCsv.split(',');
  for (let i = 0; i < secs.length; i++) {
    const f = path.join(outDir, names[i] + (transparent ? '.png' : '.jpg'));
    await secs[i].screenshot(transparent ? { path: f, omitBackground: true } : { path: f, type: 'jpeg', quality: 92 });
  }
  await b.close();
})();
