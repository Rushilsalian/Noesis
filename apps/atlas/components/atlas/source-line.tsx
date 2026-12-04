import type { ReactNode } from 'react';
import type { AtlasSourceMeta } from '@noesis/shared';
import { asOfText, attributionText, sourceText } from './format';
import { BOUNDARY_ATTRIBUTION } from './metrics';

/** Source, as-of and attribution. Rendered under every chart, KPI group, table and export button. */
export function SourceLine({ sources, boundaries = false }: { sources: readonly AtlasSourceMeta[]; boundaries?: boolean }): ReactNode {
  return (
    <p className="text-caption text-muted-foreground" data-testid="source-line">
      {sourceText(sources)}. As of {asOfText(sources)}.{' '}
      {attributionText(sources)}
      {boundaries ? ` ${BOUNDARY_ATTRIBUTION}.` : ''}
    </p>
  );
}
