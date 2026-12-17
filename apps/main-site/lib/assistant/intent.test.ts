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
  ])('%s', (q, install, product) => {
    expect(detectInstallIntent(q)).toEqual({ install, product });
  });
});
