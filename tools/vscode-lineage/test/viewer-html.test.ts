import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildViewerHtml, escapeJsonForScript, PLACEHOLDER } from '../src/viewer-html';

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; connect-src 'none'";
const page = (csp = CSP, placeholder = PLACEHOLDER): Buffer =>
  Buffer.from(`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}" /></head><body>${placeholder}</body></html>`);
const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

describe('buildViewerHtml', () => {
  it('embeds the graph and escapes script-breaking characters', () => {
    const bytes = page();
    const graph = JSON.stringify({ schemaVersion: 1, nodes: [{ name: '</script><script>alert(1)</script> & \u2028' }] });
    const result = buildViewerHtml(bytes, sha(bytes), graph);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = /<script id="noesis-lineage-data"[^>]*>([\s\S]*?)<\/script>/.exec(result.html)?.[1] ?? '';
    expect(result.html).toContain('data-er-diagram="off"');
    expect(data).not.toMatch(/[<>&\u2028]/);
    expect(JSON.parse(data).nodes[0].name).toContain('</script>');
    expect((result.html.match(/<script/g) ?? []).length).toBe(1);
  });

  it('refuses a viewer that does not match its checksum', () => {
    const result = buildViewerHtml(page(), 'a'.repeat(64), '{}');
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('checksum') });
  });

  it('refuses a viewer without a strict CSP', () => {
    for (const weak of ["default-src 'none'; script-src 'unsafe-inline'", "default-src *; connect-src *"]) {
      const bytes = page(weak);
      expect(buildViewerHtml(bytes, sha(bytes), '{}')).toMatchObject({ ok: false, error: expect.stringContaining('Content-Security-Policy') });
    }
  });

  it('refuses a viewer with no placeholder or invalid graph JSON', () => {
    const none = page(CSP, '');
    expect(buildViewerHtml(none, sha(none), '{}')).toMatchObject({ ok: false });
    const ok = page();
    expect(buildViewerHtml(ok, sha(ok), '{nope')).toMatchObject({ ok: false });
  });

  it('escapes like the CLI', () => {
    expect(escapeJsonForScript('<>&')).toBe('\\u003c\\u003e\\u0026');
  });

  it('accepts the real standalone viewer shipped with the CLI', () => {
    const dir = path.resolve(__dirname, '../../lineage-cli/src/noesis_lineage/viewer');
    const bytes = readFileSync(path.join(dir, 'viewer.html'));
    const expected = readFileSync(path.join(dir, 'viewer.sha256'), 'utf8');
    const result = buildViewerHtml(bytes, expected, '{"schemaVersion":1,"nodes":[],"edges":[]}');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.html).toContain("connect-src 'none'");
  });
});
