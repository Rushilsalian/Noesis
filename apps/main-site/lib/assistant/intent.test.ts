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
  ])('%s', (q, install, product) => {
    expect(detectInstallIntent(q)).toEqual({ install, product });
  });
});
