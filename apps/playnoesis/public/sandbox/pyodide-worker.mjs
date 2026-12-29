/**
 * Runs the published noesis-lineage CLI in the browser. A static file, because Pyodide needs a
 * module worker and the bundler starts its workers as classic scripts. Messages: see
 * lib/sandbox/pyodide-protocol.ts.
 *
 * The Python runtime comes from this site, its packages from the Pyodide CDN (hash-checked by the
 * lock file) and pinned wheels from PyPI. Files live in memory only.
 */
import { loadPyodide, version } from '/pyodide/pyodide.mjs';

const RUN = `
from noesis_lineage.cli import app
def play_run(args):
    try:
        app(args, prog_name="noesis-lineage")
    except SystemExit as exc:
        return exc.code if isinstance(exc.code, int) else (1 if exc.code else 0)
    return 0
play_run
`;

let python = null;
let run = null;
let lines = [];

async function load({ files, packages }) {
  self.postMessage({ type: 'progress', text: 'Starting Python…' });
  const py = await loadPyodide({
    indexURL: `${self.location.origin}/pyodide/`,
    packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
    env: { HOME: '/work', COLUMNS: '92', NO_COLOR: '1', TERM: 'dumb' },
    stdout: (line) => lines.push(line),
    stderr: (line) => lines.push(line),
  });
  self.postMessage({ type: 'progress', text: `Installing ${packages[0].replace('==', ' ')} from PyPI…` });
  await py.loadPackage('micropip', { messageCallback: () => {} });
  await py.pyimport('micropip').install(py.toPy(packages));
  self.postMessage({ type: 'progress', text: 'Opening the CLI…' });
  py.FS.mkdirTree('/work/kirana');
  for (const f of files) py.FS.writeFile(`/work/kirana/${f.name}`, f.text);
  py.runPython("import os; os.chdir('/work')");
  run = py.runPython(RUN);
  python = py;
  self.postMessage({ type: 'ready' });
}

function execute({ args }) {
  lines = [];
  const code = run(python.toPy(args));
  const path = '/work/lineage.html';
  const html = python.FS.analyzePath(path).exists ? python.FS.readFile(path, { encoding: 'utf8' }) : null;
  self.postMessage({ type: 'result', code, lines, html });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') await load(data);
    else execute(data);
  } catch (error) {
    self.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
};
