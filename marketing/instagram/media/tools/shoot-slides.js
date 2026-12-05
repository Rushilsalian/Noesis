const path = require('node:path');
const { chromium } = require('playwright');

const [html, outDir] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(html));
  await page.evaluate(() => document.fonts.ready);
  const sections = await page.$$('section');
  for (let i = 0; i < sections.length; i++) {
    const file = path.join(outDir, `slide-${String(i + 1).padStart(2, '0')}.jpg`);
    await sections[i].screenshot({ path: file, type: 'jpeg', quality: 92 });
  }
  await browser.close();
  console.log(`wrote ${sections.length} slides to ${outDir}`);
})();
