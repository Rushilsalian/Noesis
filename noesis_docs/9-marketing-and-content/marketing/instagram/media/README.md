# Instagram media

Built from repo test data only (`tools/lineage-cli/tests/fixtures/expected/lineage.json`: AdventureWorks2022 sample + synthetic `legacy` schema).

Regenerate:

```bash
noesis-lineage render -i tools/lineage-cli/tests/fixtures/expected/lineage.json -o /tmp/demo-lineage.html
cd marketing/instagram/media
node tools/shoot-slides.js 2026-12-10-c1/slides.html 2026-12-10-c1
node tools/record-reel.js 2026-12-08-r1/timeline.js /tmp/demo-lineage.html /tmp/r1 && tools/encode-reel.sh /tmp/r1 2026-12-08-r1/r1.mp4
node tools/record-reel.js 2026-12-12-r2/timeline.js /tmp/demo-lineage.html /tmp/r2 && tools/encode-reel.sh /tmp/r2 2026-12-12-r2/r2.mp4
```
