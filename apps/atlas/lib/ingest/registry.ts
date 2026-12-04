import type { SourceSlug } from './types';

/**
 * Ingestion modules. Only open-source and open-government modules exist (`osm`, `data_gov_in`,
 * `rbi_hpi`). Retired/blocked sources (`maharera`, `igr_mh`) have no module and cannot be added
 * without a reviewed licence migration (CLAUDE.md rule 9, docs/specs/atlas.md §2 and §4).
 */
export type ModuleName = 'osm_features' | 'osm_boundaries' | 'data_gov_in' | 'rbi_hpi';

export interface ModuleDescriptor {
  readonly module: ModuleName;
  /** `noesis_atlas_sources.slug` the module ingests under. */
  readonly sourceSlug: SourceSlug;
  readonly kind: 'fetched' | 'curated_file';
  readonly description: string;
}

export const registry: Readonly<Record<ModuleName, ModuleDescriptor>> = {
  osm_features: {
    module: 'osm_features',
    sourceSlug: 'osm',
    kind: 'fetched',
    description: 'OpenStreetMap MMR urban development, construction, and transit features (ODbL 1.0)',
  },
  osm_boundaries: {
    module: 'osm_boundaries',
    sourceSlug: 'osm',
    kind: 'curated_file',
    description: 'Micro-market boundaries derived from OpenStreetMap (ODbL 1.0)',
  },
  data_gov_in: {
    module: 'data_gov_in',
    sourceSlug: 'data_gov_in',
    kind: 'fetched',
    description: 'Open Government Data Platform India (data.gov.in) Housing Price Index (GODL)',
  },
  rbi_hpi: {
    module: 'rbi_hpi',
    sourceSlug: 'rbi_hpi',
    kind: 'curated_file',
    description: 'RBI House Price Index, Mumbai (manually curated CSV)',
  },
};

const SLUGS: ReadonlySet<string> = new Set(Object.values(registry).map((d) => d.sourceSlug));

export function isKnownSourceSlug(slug: string): slug is SourceSlug {
  return SLUGS.has(slug);
}

export function isModuleName(name: string): name is ModuleName {
  return Object.prototype.hasOwnProperty.call(registry, name);
}
