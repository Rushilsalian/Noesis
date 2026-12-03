# MMR micro-market boundaries, version 1

39 micro-markets for the Mumbai Metropolitan Region (list approved 2026-12-03, see `PROPOSAL.md`).

- Files: `mmr-v1.geojson` (FeatureCollection of MultiPolygons, EPSG:4326, properties
  `{slug, name, district}`), `locality-aliases.csv` (`kind,district,taluka,name,slug`),
  `build-manifest.json` (input hashes, OSM way IDs, seed place IDs, sizes).
- Version: 1. Built: 2026-12-03 from Overpass data with base timestamps 2026-12-03T17:55Z to 18:13Z
  (listed per input in `build-manifest.json`).

## Licence and attribution
Contains data from OpenStreetMap, available under the Open Database Licence (ODbL) 1.0
(https://www.openstreetmap.org/copyright). **© OpenStreetMap contributors.**
`mmr-v1.geojson`, `locality-aliases.csv` and `build-manifest.json` are a Derived Database under
ODbL 1.0 (share-alike): anything you build from them must keep the OSM attribution and be offered
under the same licence. Rendered attribution (verbatim):
"© OpenStreetMap contributors (ODbL). Micro-market boundaries: Noesis, derived from OSM, ODbL."

No portal, broker or other proprietary micro-market definition, no satellite or Google imagery
was used. Micro-market names are plain place names.

## Method (OSM only)
1. Land = the side of `natural=coastline` ways (land on the left), inside the MMR window.
2. Cut the land at hard OSM linear features: `railway=rail` (excluding `service=*`),
   `highway=motorway|trunk`, named `highway=primary` roads (Ghodbunder, Palm Beach, LBS, Link Road,
   Eastern/Western Express, Sion-Panvel, ...), and named `waterway=river|canal`.
3. Subtract the airport (`aeroway=aerodrome`, Chhatrapati Shivaji) and the protected areas
   (`boundary=national_park|protected_area`: Sanjay Gandhi NP, Tungareshwar, Karnala). Eco-sensitive
   zones are not subtracted. Subtracted areas are gaps (projects there are `unmatched`).
4. Seeds: OSM `place=suburb|neighbourhood|quarter|village|hamlet|locality|town|city|island`
   nodes (or centres) whose names match a unit's place names (`build/units.py`; exact name beats
   word-prefix; a coarse circle per unit only disambiguates same-named places).
5. In each cut face, partition by nearest seed of the unit (Voronoi) using only the seeds inside
   the face; faces without a seed are shared by the nearest seeds. Each unit is clamped to
   `reach_m` around its own seeds; ULB units (Thane, Mira-Bhayander, Kalyan-Dombivli, Ulhasnagar,
   Ambernath, Kulgaon Badlapur, Bhiwandi, Vasai-Virar, Panvel, Navi Mumbai) are also clamped to the
   OSM ULB relation, the two Mumbai districts to their OSM district relations.
6. Priority for conflicts is structural: a partition cannot overlap (admin clamp > hard cut line >
   seed Voronoi). Gaps are allowed (SGNP, airport, creeks/mudflats, rural land beyond reach).
7. The coverage is simplified together (tolerance 2.5e-5 deg, shared borders stay shared) and
   snapped once to a 1e-5 degree grid (about 1 m) so borders stay identical (coordinates have at most
   5 decimals).

Known limits: OSM place coverage is uneven; where seeds are sparse the unit edge is the seed reach
rather than a real feature. Units 17, 36 and 39 are the largest (mudflat/rural land counts as land
in OSM). Boundaries are an analytical convenience for grouping registrations, not legal limits.

## Checks (build script, shapely)
39 features; every geometry valid, MultiPolygon, SRID 4326; pairwise intersection area 0.0 sq deg
(limit 1e-8); at most 475 points per feature (database limit 20 000). Size: 187,548 bytes raw,
49,113 bytes gzipped; the simplified display geometry the database derives is estimated at about
138 KB raw / 37 KB gzipped (budget 150 KB gz).

## Rebuild
Needs `uv` and Python 3.11+. Raw Overpass downloads go to `.cache/atlas/osm/` (git-ignored).
```
python data/atlas/micromarkets/build/fetch_osm.py          # polite: one query at a time, >= 30 s apart
uv run data/atlas/micromarkets/build/build_mmr.py          # writes the three files here
uv run --with matplotlib data/atlas/micromarkets/build/build_mmr.py --no-write --plot out.png
pnpm atlas:load-boundaries --dry-run                       # local validation only
```
Output depends on the Overpass snapshot; a rebuild on later data yields a new version (bump the
slug-stable version number, edit `build/units.py` for list changes). Loading: `pnpm atlas:load-boundaries`
(validates, runs `noesis_atlas_upsert_micromarkets` inside an `osm` run, loads aliases, reassigns projects).

## Aliases
`locality-aliases.csv` holds the unit place names plus every OSM place name inside each polygon
(1,183 rows). The same name in two micro-markets is ambiguous by design. Extend it from
`.cache/atlas/unmatched.csv` after the first MahaRERA backfill.
