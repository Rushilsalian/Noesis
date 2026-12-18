import { describe, expect, it } from 'vitest';
import { detectInstallIntent } from './intent';

describe('detectInstallIntent', () => {
  it.each([
    ['how do I install Lineage', true, 'lineage'],
    ['pip install fails with python 3.10', true, null],
    ['uvx not found', true, 'lineage'],
    ['ODBC driver missing for SQL Server', true, 'lineage'],
    ['set up GitQL', true, 'gitql'],
    ['npm install for dashboards', true, 'embed'],
    ['token mint returns 401 in embed', true, 'embed'],
    ['install gitql and lineage', true, null],
    ['what does Lineage cost', false, null],
    ['does Embed support tenants', false, null],
    ['How do I get Lineage running on Windows?', true, 'lineage'],
    ['getting started with GitQL', true, 'gitql'],
    ['embed token expired', true, 'embed'],
    ['python error when scanning with lineage', true, 'lineage'],
    ['How does the token keep tenants apart in Embed?', false, null],
    ['Does Lineage need Python?', false, null],
    ['Which driver does Lineage use for PostgreSQL?', false, null],
    // Held-out QA false positives: avoiding an install, or asking about licences.
    ['can I explore the schema in a browser without installing anything', false, null],
    ['no install needed for the viewer?', false, null],
    ['is the dashboard component package on npm free software', false, null],
    ['what licence is the pip package under', false, null],
    ['how do I install the open-source Lineage CLI', true, 'lineage'],
    ['npm install noesis-embed', true, 'embed'],
    // P2.1: install intent needs a Noesis product or tool, and "do I have to install ..." is a requirements question.
    ['how do I set up Docker on Ubuntu', false, null],
    ['how do I install Node.js', false, null],
    ['how do I set up a Postgres replica', false, null],
    ['how do I set up React Router', false, null],
    ['setting up SQL Server on my laptop', false, null],
    ['page not found when I open the docs', false, null],
    ['do I have to install anything to use Lineage', false, null],
    ['do I need to install Python for Lineage', false, null],
    ['is installation required for Embed', false, null],
    ['does GitQL require an install on every machine', false, null],
    ['I get a python error in my own script', false, null],
    ['how do I install Lineage on a Mac', true, 'lineage'],
    ['install the Embed SDK with pnpm', true, 'embed'],
    ['how do I get started with GitQL', true, 'gitql'],
    ['pnpm add for the dashboard sdk', false, null],
    ['npm install react dashboards', true, 'embed'],
    ['uvx noesis-lineage fails with exit code 2', true, 'lineage'],
  ])('%s', (q, install, product) => {
    expect(detectInstallIntent(q)).toEqual({ install, product });
  });
});
