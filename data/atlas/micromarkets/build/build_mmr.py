# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1", "numpy"]
# ///
"""Build data/atlas/micromarkets/mmr-v1.geojson from OpenStreetMap extracts (ODbL 1.0).

Run:  uv run data/atlas/micromarkets/build/build_mmr.py [--cache .cache/atlas/osm] [--plot out.png]
Inputs: the JSON files written by fetch_osm.py (git-ignored, under .cache/atlas/osm).
Data: (c) OpenStreetMap contributors, ODbL 1.0. Output is a derived database under ODbL.

Method (PROPOSAL.md): land = side of natural=coastline; cut by railway=rail, motorway/trunk and
named primary roads, and named rivers/canals; subtract the airport and protected forest; inside each
cut face, partition by nearest OSM place seed (Voronoi) of the unit's named places; clamp each unit
to `reach_m` from its own seeds. Faces without a seed are shared by nearest seeds. Gaps are allowed.
Partition => no overlaps by construction. Output coordinates are snapped to a 1e-5 degree grid.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPoint, MultiPolygon, Point, Polygon, box, mapping, shape
from shapely.ops import polygonize, unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from units import UNITS, Unit  # noqa: E402

K = math.cos(math.radians(19.2))  # x scale so 1 unit is ~ equal in x and y
BBOX = (72.74, 18.82, 73.28, 19.52)  # lon0, lat0, lon1, lat1 processing window
GRID = 1e-5
MIN_PART_AREA = 4e-7  # sq deg (~0.5 ha); smaller islands/holes are dropped/filled
SIMPLIFY = 2.5e-5  # degrees (~2.8 m), applied to the shared coverage
KM_PER_DEG = 111.32


def sc(x: float, y: float) -> tuple[float, float]:
    return (x * K, y)


def scale_geom(g):
    return shapely.transform(g, lambda a: a * np.array([K, 1.0]))


def unscale_geom(g):
    return shapely.transform(g, lambda a: a / np.array([K, 1.0]))


def load(cache: Path, name: str) -> dict:
    return json.loads((cache / f"{name}.json").read_text(encoding="utf8"))


def way_line(el: dict) -> LineString | None:
    g = el.get("geometry")
    if not g or len(g) < 2:
        return None
    return LineString([sc(p["lon"], p["lat"]) for p in g])


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


def norm(s: str) -> str:
    return " ".join("".join(c.lower() if c.isalnum() else " " for c in s).split())


# --------------------------------------------------------------------------------------------
def build_land(coast_els: list[dict], window) -> tuple:
    ways = [(el["id"], way_line(el)) for el in coast_els]
    ways = [(i, l) for i, l in ways if l is not None]
    lines = [l for _, l in ways]
    noded = unary_union([window.exterior, *lines])
    faces = list(polygonize(noded))
    tree = STRtree(lines)
    land = []
    for f in faces:
        votes = []
        for ring in [f.exterior, *f.interiors]:
            cs = list(ring.coords)
            for a, b in zip(cs[:-1], cs[1:]):
                m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                idx = tree.nearest(m)
                line = lines[idx]
                if line.distance(m) > 1e-7:
                    continue
                d = line.project(m)
                eps = 1e-6
                p0 = line.interpolate(max(d - eps, 0))
                p1 = line.interpolate(min(d + eps, line.length))
                tx, ty = p1.x - p0.x, p1.y - p0.y
                n = math.hypot(tx, ty)
                if n == 0:
                    continue
                probe = Point(m.x - ty / n * 1e-6, m.y + tx / n * 1e-6)  # left normal
                length = math.hypot(b[0] - a[0], b[1] - a[1])
                votes.append((length, f.contains(probe)))
        if votes:
            votes.sort(reverse=True)
            if votes[0][1]:
                land.append(f)
    return unary_union(land).intersection(window), [i for i, _ in ways]


def lines_from(els: list[dict]) -> tuple[list[LineString], list[int]]:
    out, ids = [], []
    for el in els:
        l = way_line(el)
        if l is not None:
            out.append(l)
            ids.append(el["id"])
    return out, ids


def polys_from_relation_or_way(el: dict):
    """Polygon(s) for a relation (outer ways polygonised) or a closed way."""
    if el["type"] == "way":
        g = el.get("geometry")
        if g and len(g) >= 4 and g[0] == g[-1]:
            return Polygon([sc(p["lon"], p["lat"]) for p in g])
        return None
    segs = []
    for m in el.get("members", []):
        if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("geometry"):
            segs.append(LineString([sc(p["lon"], p["lat"]) for p in m["geometry"]]))
    if not segs:
        return None
    return unary_union(list(polygonize(unary_union(segs))))


# --------------------------------------------------------------------------------------------
def collect_seeds(places: dict, units: tuple[Unit, ...]):
    """Return list of (unit_index, osm_id, name, point(scaled)) with one owner per place."""
    by_name: dict[str, list[dict]] = defaultdict(list)
    for el in places["elements"]:
        tags = el.get("tags", {})
        c = el if el["type"] == "node" else el.get("center")
        if not c:
            continue
        rec = {"id": el["id"], "type": el["type"], "lat": c["lat"], "lon": c["lon"], "place": tags.get("place"), "name": tags.get("name", "")}
        for key in ("name", "name:en", "alt_name", "old_name"):
            for part in str(tags.get(key, "")).split(";"):
                if part.strip():
                    by_name[norm(part)].append(rec)
    chosen: dict[tuple[str, int], tuple[tuple[int, float], int, dict]] = {}
    all_recs = {(r["type"], r["id"]): r for rs in by_name.values() for r in rs}
    recs_names: dict[tuple[str, int], set[str]] = defaultdict(set)
    for nm, rs in by_name.items():
        for r in rs:
            recs_names[(r["type"], r["id"])].add(nm)
    for ui, u in enumerate(units):
        seeds_n = [norm(x) for x in u.seeds]
        for key, rec in all_recs.items():
            dkm = haversine_km(rec["lat"], rec["lon"], *u.centre)
            if dkm > u.radius_km:
                continue
            level = 0
            for nm in recs_names[key]:
                for sn in seeds_n:
                    if nm == sn:
                        level = max(level, 2)
                    elif nm.startswith(sn + " "):
                        level = max(level, 1)
            if level == 0:
                continue
            rank = (-level, dkm / u.radius_km)
            if key not in chosen or rank < chosen[key][0]:
                chosen[key] = (rank, ui, rec)
    return [(ui, rec["id"], rec["name"], Point(*sc(rec["lon"], rec["lat"]))) for _, ui, rec in chosen.values()]


def voronoi_cells(points: list[Point], region):
    """Yield (point_index, cell ∩ region)."""
    if len(points) == 1:
        yield 0, region
        return
    mp = MultiPoint(points)
    cells = shapely.voronoi_polygons(mp, extend_to=region.envelope.buffer(1.0))
    tree = STRtree(points)
    for cell in cells.geoms:
        piece = cell.intersection(region)
        if piece.is_empty:
            continue
        hit = tree.query(cell, predicate="contains")
        if len(hit) == 0:
            hit = [tree.nearest(cell.representative_point())]
        yield int(hit[0]), piece


def snap(g):
    """Round every vertex to the grid (deterministic, so shared borders stay identical)."""
    r = shapely.transform(g, lambda a: np.round(a / GRID) * GRID)
    return r if r.is_valid else shapely.make_valid(r)


def as_multi(g) -> MultiPolygon:
    polys = [p for p in shapely.get_parts(g) if isinstance(p, Polygon) and not p.is_empty]
    for p in shapely.get_parts(g):
        if not isinstance(p, (Polygon,)) and hasattr(p, "geoms"):
            polys += [q for q in shapely.get_parts(p) if isinstance(q, Polygon) and not q.is_empty]
    return MultiPolygon(polys)


def clean_parts(g, min_area_scaled: float):
    polys = [p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and not p.is_empty]
    if not polys:
        return None
    polys.sort(key=lambda p: -p.area)
    keep = [p for i, p in enumerate(polys) if i == 0 or p.area >= min_area_scaled]
    fixed = []
    for p in keep:
        holes = [h for h in p.interiors if Polygon(h).area >= min_area_scaled]
        fixed.append(Polygon(p.exterior, holes))
    return unary_union(fixed)


# Unit -> OSM admin relations (name, admin_level) that bound it (ULB / district); OSM only.
ULB = {
    "mira-bhayandar": [("Mira-Bhayander", "8")],
    "dombivli": [("Kalyan-Dombivli", "8")],
    "kalyan": [("Kalyan-Dombivli", "8")],
    "ulhasnagar-ambernath": [("Ulhasnagar", "8"), ("Ambernath", "8")],
    "badlapur": [("Kulgaon Badlapur", "8")],
    "bhiwandi": [("Bhiwandi - Nizampur", "8")],
    "vasai-naigaon": [("Vasai-Virar", "8")],
    "nalasopara-virar": [("Vasai-Virar", "8")],
    "panvel-kamothe-kalamboli": [("Panvel", "8")],
    "kharghar-taloja": [("Panvel", "8"), ("Navi Mumbai", "8")],
    "airoli-ghansoli-rabale": [("Navi Mumbai", "8")],
    "koparkhairane-turbhe": [("Navi Mumbai", "8")],
    "vashi-sanpada-juinagar": [("Navi Mumbai", "8")],
    "nerul-seawoods-belapur": [("Navi Mumbai", "8")],
    "thane-west-majiwada-naupada": [("Thane", "8")],
    "thane-ghodbunder-road": [("Thane", "8")],
    "thane-east-kopri-kalwa": [("Thane", "8")],
}
# Units confined to an OSM district polygon (the two Mumbai districts are separate admin_level 5 relations).
DISTRICT = {"Mumbai City": ("Mumbai City District", "5"), "Mumbai Suburban": ("Mumbai Suburban District", "5")}


def load_admin(cache: Path) -> dict[tuple[str, str], object]:
    out: dict[tuple[str, str], object] = {}
    for el in load(cache, "admin")["elements"]:
        t = el.get("tags", {})
        g = polys_from_relation_or_way(el)
        if g is not None and not g.is_empty:
            out[(t.get("name", ""), t.get("admin_level", ""))] = g
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    repo = Path(__file__).resolve().parents[4]
    ap.add_argument("--cache", type=Path, default=repo / ".cache" / "atlas" / "osm")
    ap.add_argument("--out", type=Path, default=repo / "data" / "atlas" / "micromarkets")
    ap.add_argument("--plot", type=Path)
    ap.add_argument("--no-write", action="store_true")
    ap.add_argument("--zoom", help="lon0,lat0,lon1,lat1 for the plot")
    args = ap.parse_args()
    cache: Path = args.cache

    window = box(BBOX[0] * K, BBOX[1], BBOX[2] * K, BBOX[3])
    places = load(cache, "places")
    coast = load(cache, "coast")
    land, coast_ids = build_land(coast["elements"], window)
    print("land area (sq deg-equiv):", round(land.area, 4))

    cut_ids: dict[str, list[int]] = {}
    cut_lines: list[LineString] = []
    for cls in ("rail", "roads", "roads_named", "water"):
        ls, ids = lines_from(load(cache, cls)["elements"])
        cut_lines += ls
        cut_ids[cls] = sorted(ids)
    excl_geoms = []
    for el in load(cache, "exclusions")["elements"]:
        if "ESZ" in el.get("tags", {}).get("name", ""):
            continue  # eco-sensitive zones are buffers around parks and contain housing
        g = polys_from_relation_or_way(el)
        if g is not None and not g.is_empty:
            excl_geoms.append(g)
    exclusion = unary_union(excl_geoms) if excl_geoms else Polygon()
    land_ex = land.difference(exclusion)

    cutnet = unary_union(cut_lines).intersection(land_ex.buffer(1e-9))
    faces = [f for f in polygonize(unary_union([land_ex.boundary, cutnet])) if f.area > 1e-10 and land_ex.contains(f.representative_point())]
    print("faces:", len(faces))

    admin = load_admin(cache)
    seeds = collect_seeds(places, UNITS)
    per_unit_seeds: dict[int, list] = defaultdict(list)
    for s in seeds:
        per_unit_seeds[s[0]].append(s)
    missing = [UNITS[i].slug for i in range(len(UNITS)) if i not in per_unit_seeds]
    if missing:
        raise SystemExit(f"no OSM place seeds found for: {missing}")
    all_pts = [s[3] for s in seeds]
    all_tree = STRtree(all_pts)
    face_tree = STRtree(faces)  # noqa: F841

    cells: dict[int, list] = defaultdict(list)
    for f in faces:
        inside = all_tree.query(f, predicate="contains")
        pool = [seeds[i] for i in inside] if len(inside) else seeds
        pts_seen: dict[tuple[float, float], int] = {}
        pts, owners = [], []
        for s in pool:
            key = (round(s[3].x, 9), round(s[3].y, 9))
            if key in pts_seen:
                continue
            pts_seen[key] = len(pts)
            pts.append(s[3])
            owners.append(s[0])
        region = f
        if len(inside) == 0:
            # no seed inside: only seeds within a few km are relevant
            near = all_tree.query(f.buffer(0.06))
            if len(near) == 0:
                continue
            pts, owners, seen = [], [], set()
            for i in near:
                s = seeds[i]
                key = (round(s[3].x, 9), round(s[3].y, 9))
                if key not in seen:
                    seen.add(key)
                    pts.append(s[3])
                    owners.append(s[0])
        for pi, piece in voronoi_cells(pts, region):
            cells[owners[pi]].append(piece)

    geoms: dict[int, object] = {}
    for ui, u in enumerate(UNITS):
        if ui not in cells:
            raise SystemExit(f"{u.slug}: no cells")
        reach = u.reach_m / (KM_PER_DEG * 1000)
        seed_pts = [s[3] for s in per_unit_seeds[ui]]
        extent = unary_union([p.buffer(reach) for p in seed_pts])
        if u.slug in ULB:
            # ULB units: the OSM ULB polygon is an upper bound; the seed reach keeps rural land out.
            bound = unary_union([admin[k] for k in ULB[u.slug] if k in admin])
            if bound.is_empty:
                raise SystemExit(f"{u.slug}: OSM admin relation {ULB[u.slug]} not found")
            extent = extent.intersection(bound.buffer(0.0005))
        if u.district in DISTRICT:
            extent = extent.intersection(admin[DISTRICT[u.district]])
        g = unary_union(cells[ui]).intersection(extent)
        g = clean_parts(g, MIN_PART_AREA * K)
        if g is None or g.is_empty:
            raise SystemExit(f"{u.slug}: empty after clamp")
        geoms[ui] = g

    # unscale, simplify as a coverage, snap to grid
    order = list(range(len(UNITS)))
    deg = [unscale_geom(geoms[i]) for i in order]
    deg = [as_multi(shapely.make_valid(g) if not g.is_valid else g) for g in deg]
    simp = list(shapely.coverage_simplify(np.array(deg, dtype=object), SIMPLIFY))
    # Snap the shared linework once (consistent noding), rebuild faces, give each face to the unit
    # that contained it before snapping. Keeps shared borders identical: no overlaps from rounding.
    simp = [as_multi(g) for g in simp]
    net = unary_union(shapely.set_precision(unary_union([g.boundary for g in simp]), GRID))
    stree = STRtree(simp)
    owned: dict[int, list] = defaultdict(list)
    for face in polygonize(net):
        p = face.representative_point()
        for j in stree.query(p, predicate="within"):
            owned[int(j)].append(face)
            break
    out_geoms = []
    for i in range(len(simp)):
        g = clean_parts(unary_union(owned[i]), MIN_PART_AREA) if owned[i] else None
        if g is None:
            raise SystemExit(f"{UNITS[i].slug}: empty after snapping")
        out_geoms.append(as_multi(g))

    # validation
    report = validate(out_geoms)
    print(json.dumps(report, indent=1))
    if report["invalid"] or report["max_overlap"] >= 1e-8:
        raise SystemExit("validation failed")

    feats = []
    for u, g in zip(UNITS, out_geoms):
        gj = mapping(shapely.orient_polygons(g, exterior_cw=False))
        gj["coordinates"] = round_coords(gj["coordinates"])
        feats.append({"type": "Feature", "properties": {"slug": u.slug, "name": u.name, "district": u.district}, "geometry": gj})
    fc = {"type": "FeatureCollection", "features": feats}
    raw = json.dumps(fc, separators=(",", ":"), ensure_ascii=False)

    # display size estimate (what the database stores: ST_SimplifyPreserveTopology 1e-4 ~ here as a coverage)
    disp = list(shapely.coverage_simplify(np.array(out_geoms, dtype=object), 1e-4))
    dfeats = []
    for u, g in zip(UNITS, disp):
        g = shapely.set_precision(g, GRID)
        gj = mapping(g)
        gj["coordinates"] = round_coords(gj["coordinates"])
        dfeats.append({"type": "Feature", "properties": {"slug": u.slug, "name": u.name, "district": u.district}, "geometry": gj})
    draw = json.dumps({"type": "FeatureCollection", "features": dfeats}, separators=(",", ":"))
    sizes = {
        "raw_bytes": len(raw.encode()),
        "raw_gzip_bytes": len(gzip.compress(raw.encode(), 9)),
        "display_est_bytes": len(draw.encode()),
        "display_est_gzip_bytes": len(gzip.compress(draw.encode(), 9)),
        "max_points_per_feature": int(max(shapely.get_num_coordinates(g) for g in out_geoms)),
    }
    print(json.dumps(sizes, indent=1))

    if not args.no_write:
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / "mmr-v1.geojson").write_text(raw + "\n", encoding="utf8")
        write_aliases(args.out / "locality-aliases.csv", places, out_geoms)
        manifest = {
            "version": 1,
            "overpass_base_timestamp": {n: load(cache, n).get("osm3s", {}).get("timestamp_osm_base") for n in ("places", "admin", "coast", "rail", "roads", "roads_named", "water", "exclusions")},
            "input_sha256": {n: hashlib.sha256((cache / f"{n}.json").read_bytes()).hexdigest() for n in ("places", "admin", "coast", "rail", "roads", "roads_named", "water", "exclusions")},
            "osm_way_ids": {"coastline": sorted(coast_ids), **cut_ids},
            "seed_place_ids": {UNITS[i].slug: sorted({s[1] for s in per_unit_seeds[i]}) for i in sorted(per_unit_seeds)},
            "sizes": sizes,
        }
        (args.out / "build-manifest.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf8")
        print("written", args.out)
    if args.plot:
        plot(args.plot, out_geoms, faces, cut_lines, seeds, land, args.zoom)


def round_coords(c):
    if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
        return [round(c[0], 6), round(c[1], 6)]
    return [round_coords(x) for x in c]


def validate(geoms) -> dict:
    invalid = [i for i, g in enumerate(geoms) if not g.is_valid or g.is_empty or not isinstance(g, MultiPolygon)]
    tree = STRtree(geoms)
    worst = 0.0
    for i, g in enumerate(geoms):
        for j in tree.query(g):
            if j <= i:
                continue
            worst = max(worst, g.intersection(geoms[j]).area)
    return {"count": len(geoms), "invalid": invalid, "max_overlap": worst, "total_area": float(sum(g.area for g in geoms))}


def write_aliases(path: Path, places: dict, geoms) -> None:
    rows: set[tuple[str, str, str, str, str]] = set()
    tree = STRtree(geoms)
    for u in UNITS:
        for n in u.seeds:
            rows.add(("locality", u.district, "", n, u.slug))
    for el in places["elements"]:
        name = el.get("tags", {}).get("name")
        place = el.get("tags", {}).get("place")
        c = el if el["type"] == "node" else el.get("center")
        if not name or not c:
            continue
        pt = Point(c["lon"], c["lat"])
        for j in tree.query(pt, predicate="within"):
            u = UNITS[int(j)]
            kind = "village" if place in ("village", "hamlet") else "locality"
            rows.add((kind, u.district, "", name.strip(), u.slug))
    with path.open("w", encoding="utf8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["kind", "district", "taluka", "name", "slug"])
        for r in sorted(rows, key=lambda r: (r[4], r[0], r[3].lower())):
            w.writerow(r)


def plot(path: Path, geoms, faces, cut_lines, seeds, land, zoom=None) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(16, 18), dpi=110)
    cm = plt.get_cmap("tab20")
    for i, g in enumerate(geoms):
        for p in g.geoms:
            x, y = p.exterior.xy
            ax.fill(x, y, color=cm(i % 20), alpha=0.65, lw=0.3, ec="k")
        c = g.representative_point()
        ax.text(c.x, c.y, str(i + 1), fontsize=8, ha="center")
    for s in seeds:
        ax.plot(s[3].x / K, s[3].y, ".", ms=2, color="k")
    for ln in cut_lines:
        x, y = ln.xy
        ax.plot([a / K for a in x], y, "-", color="k", lw=0.25, alpha=0.5)
    for s_ in seeds:
        ax.annotate(s_[2], (s_[3].x / K, s_[3].y), fontsize=5)
    ax.set_aspect(1 / K)
    if zoom:
        x0, y0, x1, y1 = map(float, zoom.split(","))
        ax.set_xlim(x0, x1)
        ax.set_ylim(y0, y1)
    fig.savefig(path)


if __name__ == "__main__":
    main()
