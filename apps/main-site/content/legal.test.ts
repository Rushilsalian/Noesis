import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { legalDocs, legalPlainText } from './legal';

describe('legal content', () => {
  it('gives every section a unique anchor within its document', () => {
    for (const doc of legalDocs) {
      const anchors = doc.sections.map((s) => s.anchor);
      expect(new Set(anchors).size).toBe(anchors.length);
    }
  });

  it('marks every placeholder section as not indexed', () => {
    for (const doc of legalDocs) {
      for (const s of doc.sections) {
        if (s.paragraphs.some((p) => /PLACEHOLDER/i.test(p))) expect(s.indexed).toBe(false);
      }
    }
  });

  it('strips inline markup for the index', () => {
    expect(legalPlainText("under [Google's privacy policy](https://policies.google.com/privacy). A `viewerHash` x")).toBe(
      "under Google's privacy policy. A viewerHash x",
    );
  });

  it('the committed assistant index holds the legal sections, no placeholder, and Atlas as Lab', () => {
    const index = JSON.parse(readFileSync(join(__dirname, '../public/assistant/index.json'), 'utf8')) as {
      chunks: { url: string; anchor: string | null; text: string; lab: boolean }[];
    };
    const legal = index.chunks.filter((c) => c.url.startsWith('/legal/'));
    const expected = legalDocs.flatMap((d) => d.sections.filter((s) => s.indexed !== false).map((s) => `${d.url}#${s.anchor}`));
    expect(new Set(legal.map((c) => `${c.url}#${c.anchor}`))).toEqual(new Set(expected));
    expect(legal.some((c) => /PLACEHOLDER|\]\(https|`/.test(c.text))).toBe(false);
    expect(legal.filter((c) => c.url === '/legal/atlas-data').every((c) => c.lab)).toBe(true);
    expect(legal.filter((c) => c.url !== '/legal/atlas-data').every((c) => !c.lab)).toBe(true);
  });
});
