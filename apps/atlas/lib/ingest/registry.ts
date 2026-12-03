import type { SourceSlug } from './types';

/**
 * Ingestion modules. Only these three exist. There is no `igr_mh` module and none may be added
 * without a reviewed licence migration (CLAUDE.md rule 9, docs/specs/atlas.md §2 and §4).
 */
export type ModuleName = 'maharera' | 'rbi_hpi' | 'osm_boundaries';

export interface ModuleDescriptor {
  readonly module: ModuleName;
  /** `noesis_atlas_sources.slug` the module ingests under. */
  readonly sourceSlug: SourceSlug;
  readonly kind: 'fetched' | 'curated_file';
  readonly description: string;
}

export const registry: Readonly<Record<ModuleName, ModuleDescriptor>> = {
  maharera: {
    module: 'maharera',
    sourceSlug: 'maharera',
    kind: 'fetched',
    description: 'MahaRERA registered projects (fetcher disabled until access is confirmed)',
  },
  rbi_hpi: {
    module: 'rbi_hpi',
    sourceSlug: 'rbi_hpi',
    kind: 'curated_file',
    description: 'RBI House Price Index, Mumbai (manually curated CSV)',
  },
  osm_boundaries: {
    module: 'osm_boundaries',
    sourceSlug: 'osm',
    kind: 'curated_file',
    description: 'Micro-market boundaries derived from OpenStreetMap (ODbL)',
  },
};

const SLUGS: ReadonlySet<string> = new Set(Object.values(registry).map((d) => d.sourceSlug));

export function isKnownSourceSlug(slug: string): slug is SourceSlug {
  return SLUGS.has(slug);
}

export function isModuleName(name: string): name is ModuleName {
  return Object.prototype.hasOwnProperty.call(registry, name);
}
