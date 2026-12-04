-- Phase 4 (Noesis Atlas): record the four data sources and their licence terms.
-- Binding user decision 2026-12-03 (task 4.1), docs/specs/atlas.md section 2.
-- Rule 9: Atlas ingests no source without its licence/terms recorded here and permitting the use.
-- Rejected sources (RESIDEX, listing portals, broker reports, third-party mirrors) are deliberately absent.

insert into public.noesis_atlas_sources
  (slug, name, url, licence, terms_url, attribution, refresh_cadence, status, approved_on, approval_note, notes)
values
  (
    'maharera',
    'MahaRERA registered projects',
    'https://maharera.maharashtra.gov.in',
    'Copyright policy (https://maharera.maharashtra.gov.in/copyright-policy): free reproduction in any format without specific permission if reproduced accurately, not derogatory or misleading, source prominently acknowledged. Silent on automated access and commercial use.',
    'https://maharera.maharashtra.gov.in/copyright-policy',
    'Source: MahaRERA (maharera.maharashtra.gov.in). Counts and micro-market assignment derived by Noesis.',
    'daily',
    'approved',
    date '2026-12-03',
    'User decision 2026-12-03 (task 4.1)',
    'Use: projects and derived monthly counts. Daily increment (cron), local backfill.'
  ),
  (
    'osm',
    'OpenStreetMap contributors (boundaries and basemap)',
    'https://www.openstreetmap.org',
    'ODbL 1.0; attribution "© OpenStreetMap contributors"; the derived boundary set is share-alike.',
    'https://www.openstreetmap.org/copyright',
    '© OpenStreetMap contributors (ODbL). Micro-market boundaries: Noesis, derived from OSM, ODbL.',
    'manual',
    'approved',
    date '2026-12-03',
    'User decision 2026-12-03 (task 4.1)',
    'Use: reference for hand-curated micro-market boundaries; basemap via OpenFreeMap (no key). Basemap attribution: OpenFreeMap © OpenMapTiles Data from OpenStreetMap. Manual, versioned refresh.'
  ),
  (
    'rbi_hpi',
    'RBI House Price Index (Mumbai)',
    'https://www.rbi.org.in',
    'RBI disclaimer (https://www.rbi.org.in/Scripts/Disclaimer.aspx): reproduce accurately and without modification, acknowledge RBI. DBIE download terms unverified, so manually curated CSV only.',
    'https://www.rbi.org.in/Scripts/Disclaimer.aspx',
    'Source: Reserve Bank of India, House Price Index (Mumbai). Reproduced without modification.',
    'quarterly',
    'approved',
    date '2026-12-03',
    'User decision 2026-12-03 (task 4.1)',
    'Use: city-level context line only (quarterly, city level). Manual CSV, quarterly.'
  ),
  (
    'igr_mh',
    'IGR Maharashtra (blocked)',
    'https://igrmaharashtra.gov.in',
    'UNVERIFIED: no ingestion',
    null,
    'IGR Maharashtra: blocked, no data used.',
    'none',
    'blocked',
    null,
    'Blocked 2026-12-03 (task 4.1): terms unverified (site fails TLS; State Data Policy 2024 not found). Never Index II.',
    'No ingestion this phase.'
  )
on conflict (slug) do update set
  name            = excluded.name,
  url             = excluded.url,
  licence         = excluded.licence,
  terms_url       = excluded.terms_url,
  attribution     = excluded.attribution,
  refresh_cadence = excluded.refresh_cadence,
  status          = excluded.status,
  approved_on     = excluded.approved_on,
  approval_note   = excluded.approval_note,
  notes           = excluded.notes;
