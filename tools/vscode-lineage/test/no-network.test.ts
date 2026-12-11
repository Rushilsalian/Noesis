import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// CLAUDE.md rule 10 and spec section 9: the extension makes no network calls and has no telemetry.
const FORBIDDEN_MODULES = ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'dns', 'undici', 'node-fetch', 'axios', 'ws', 'got', 'applicationinsights', 'vscode-extension-telemetry', '@vscode/extension-telemetry'];
const FORBIDDEN_GLOBALS = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bEventSource\b/, /\bsendBeacon\b/, /\bopenExternal\b/, /\bfetchUrl\b/];

const srcDir = path.resolve(__dirname, '../src');
const sources = readdirSync(srcDir).filter((f) => f.endsWith('.ts'));
const importRe = /(?:from\s+|require\(\s*|import\(\s*)['"]([^'"]+)['"]/g;

describe('no network', () => {
  it.each(sources)('%s imports no network module and calls no network API', (file) => {
    const text = readFileSync(path.join(srcDir, file), 'utf8');
    for (const m of text.matchAll(importRe)) {
      const spec = (m[1] as string).replace(/^node:/, '');
      expect(FORBIDDEN_MODULES, `${file} imports ${spec}`).not.toContain(spec);
    }
    for (const re of FORBIDDEN_GLOBALS) expect(text, `${file} matches ${re}`).not.toMatch(re);
  });

  it('only extension.ts spawns a process, and only through execFile', () => {
    for (const file of sources) {
      const text = readFileSync(path.join(srcDir, file), 'utf8');
      const spawns = /child_process/.test(text);
      expect(spawns).toBe(file === 'extension.ts');
      expect(text).not.toMatch(/(?<![.\w])(?:exec|spawn|execSync|spawnSync)\s*\(/);
      expect(text).not.toMatch(/shell\s*:\s*true/);
    }
  });

  it('the production bundle requires only vscode, node:child_process and node:path/crypto', () => {
    const bundle = path.resolve(__dirname, '../dist/extension.js');
    if (!existsSync(bundle)) return;
    const text = readFileSync(bundle, 'utf8');
    const required = new Set([...text.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g)].map((m) => (m[1] as string).replace(/^node:/, '')));
    for (const mod of required) expect(['vscode', 'child_process', 'path', 'crypto']).toContain(mod);
  });

  it('declares no runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, '../package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg['dependencies']).toBeUndefined();
  });
});
