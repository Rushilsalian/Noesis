// Records a 1080x1920 reel by screenshotting tools/reel-frame.html while a timeline drives it.
// Usage: node record-reel.js <timeline.js> <viewer.html> <out-dir>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const [timelinePath, viewerPath, outDir] = process.argv.slice(2).map((p) => path.resolve(p));
const timeline = require(timelinePath);
const framesDir = path.join(outDir, 'frames');
fs.mkdirSync(framesDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, colorScheme: 'dark' });
  await page.goto('file://' + path.join(__dirname, 'reel-frame.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.$eval('#v', (f, src) => { f.src = src; }, 'file://' + viewerPath);
  await page.waitForTimeout(2500);
  const viewer = page.frames().find((f) => f.url().startsWith('file://' + viewerPath));
  await viewer.click('button[aria-label="Dark theme"]').catch(() => {});

  const frames = [];
  let recording = true;
  const t0 = Date.now();
  const capture = (async () => {
    while (recording) {
      const file = path.join(framesDir, `f${String(frames.length).padStart(5, '0')}.png`);
      await page.screenshot({ path: file });
      frames.push({ file, t: Date.now() - t0 });
    }
  })();

  const marks = [];
  for (const step of timeline.steps) {
    marks.push({ name: step.name, t: Date.now() - t0 });
    await step.run({ page, viewer, wait: (ms) => page.waitForTimeout(ms) });
  }
  recording = false;
  await capture;
  const end = Date.now() - t0;
  await browser.close();

  const lines = ['ffconcat version 1.0'];
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : end;
    lines.push(`file '${f.file}'`, `duration ${((next - f.t) / 1000).toFixed(3)}`);
  });
  lines.push(`file '${frames[frames.length - 1].file}'`);
  fs.writeFileSync(path.join(outDir, 'frames.ffconcat'), lines.join('\n'));
  fs.writeFileSync(path.join(outDir, 'marks.json'), JSON.stringify({ marks, end, frames: frames.length }, null, 2));
  console.log(`frames=${frames.length} duration=${(end / 1000).toFixed(1)}s fps≈${(frames.length / (end / 1000)).toFixed(1)}`);
})();
