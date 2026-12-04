"""Extract MMR urban development, residential, commercial, construction and transit features from a Geofabrik .osm.pbf into NDJSON.

Usage: uv run --with osmium python apps/atlas/scripts/extract_osm_mmr.py <pbf_path> <out_ndjson_path>
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
import osmium

MIN_LAT, MAX_LAT = 18.80, 19.55
MIN_LON, MAX_LON = 72.72, 73.30

ALLOW_BUILDINGS = {"apartments", "residential", "construction", "commercial", "office", "retail"}
ALLOW_LANDUSE = {"construction", "residential", "commercial"}
ALLOW_TAGS = {
    "name",
    "name:en",
    "addr:housename",
    "building",
    "landuse",
    "construction",
    "railway",
    "station",
    "operator",
    "building:flats",
    "building:levels",
    "start_date",
    "addr:district",
    "addr:suburb",
    "addr:city",
    "addr:postcode",
}


def extract(pbf_path: Path, out_path: Path) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fp = (
        osmium.FileProcessor(str(pbf_path))
        .with_locations("flex_mem")
        .with_filter(osmium.filter.EmptyTagFilter().enable_for(osmium.osm.NODE | osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("building", "landuse", "railway", "station"))
    )
    written = 0
    with out_path.open("w", encoding="utf-8") as fh:
        for obj in fp:
            tags = obj.tags
            b = tags.get("building")
            lu = tags.get("landuse")
            rw = tags.get("railway")
            st = tags.get("station")
            if not (b in ALLOW_BUILDINGS or lu in ALLOW_LANDUSE or rw == "station" or st == "subway"):
                continue

            if obj.is_node():
                if not obj.location.valid():
                    continue
                lon, lat = obj.location.lon, obj.location.lat
                el_type = "node"
            elif obj.is_way():
                xs = [nd.lon for nd in obj.nodes if nd.location.valid()]
                ys = [nd.lat for nd in obj.nodes if nd.location.valid()]
                if not xs:
                    continue
                lon, lat = sum(xs) / len(xs), sum(ys) / len(ys)
                el_type = "way"
            else:
                continue

            if not (MIN_LAT <= lat <= MAX_LAT and MIN_LON <= lon <= MAX_LON):
                continue

            filtered_tags = {k: v for k, v in tags if k in ALLOW_TAGS}
            row = {
                "type": el_type,
                "id": obj.id,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "timestamp": obj.timestamp.strftime("%Y-%m-%dT%H:%M:%SZ") if obj.timestamp else None,
                "tags": filtered_tags,
            }
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
            written += 1
    return written


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: extract_osm_mmr.py <pbf_path> <out_ndjson_path>")
    pbf = Path(sys.argv[1])
    out = Path(sys.argv[2])
    count = extract(pbf, out)
    print(f"extracted: {count} MMR features -> {out}")


if __name__ == "__main__":
    main()

