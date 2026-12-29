// Runs the published noesis-lineage CLI on the sample SQL and stores its output, so the simulated
// terminal shows real wording and real lineage. Needs uv. Usage: node scripts/capture-cli.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI_VERSION = '0.4.0'; // keep equal to CLI_VERSION in lib/sandbox/cli-version.ts
const root = fileURLToPath(new URL('..', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'playnoesis-cli-'));

function run(args) {
  const r = spawnSync('uvx', ['--quiet', `noesis-lineage@${CLI_VERSION}`, ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
  if (r.status !== 0) throw new Error(`${args.join(' ')} failed: ${r.error ?? r.stderr}`);
  return `${r.stdout}${r.stderr}`.trimEnd().split(/\r?\n/);
}

const SETS = [
  { slug: 'kirana-mart', dir: 'public/sandbox/kirana', impact: ['dbo.Products'] },
  { slug: 'citycare-billing', dir: 'lib/sandbox/sql/citycare', impact: ['dbo.Bills'] },
  { slug: 'finledger-core', dir: 'lib/sandbox/sql/finledger', impact: ['rpt.vw_BranchBalances', '--direction', 'up'] },
];

const out = { cliVersion: CLI_VERSION, sets: {} };
try {
  for (const s of SETS) {
    const file = `${s.slug}.json`;
    const scanFiles = run(['scan-files', join(root, s.dir), '-o', file]);
    const graph = JSON.parse(readFileSync(join(work, file), 'utf8'));
    out.sets[s.slug] = {
      scanFiles: scanFiles.map((l) => l.replace(file, 'lineage.json')),
      impact: run(['impact', ...s.impact, '-i', file]),
      nodes: graph.nodes.map((n) => n.id),
      edges: graph.edges.map((e) => [e.kind, e.from, e.to]),
    };
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
writeFileSync(join(root, 'lib/sandbox/captured.json'), `${JSON.stringify(out, null, 2)}\n`);
