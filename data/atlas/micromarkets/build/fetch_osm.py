"""Fetch the OpenStreetMap extracts used to build mmr-v1.geojson (ODbL 1.0, (c) OpenStreetMap contributors).

Usage: python fetch_osm.py [cache_dir]      (default: <repo>/.cache/atlas/osm, git-ignored)

Politeness: one request at a time, >= 30 s between requests, exponential backoff on 429/502/504,
generic User-Agent, no personal data. Already-downloaded files are skipped. Standard library only.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ENDPOINT = "https://overpass-api.de/api/interpreter"
USER_AGENT = "NoesisAtlasBuild/0.1"  # generic; a UA containing a URL is rejected with 406
BBOX = "18.80,72.72,19.55,73.30"  # S,W,N,E: Mumbai Metropolitan Region incl. Uran and Virar
SPACING_S = 30

ULB_NAMES = (
    "Mumbai|Greater Mumbai|Thane|Kalyan|Dombivli|Kalyan-Dombivli|Ulhasnagar|Ambernath|Badlapur|Kulgaon|"
    "Bhiwandi|Mira|Bhayandar|Mira-Bhayandar|Navi Mumbai|Panvel|Vasai|Virar|Vasai-Virar|Uran"
)

QUERIES: dict[str, str] = {
    "places": f'nwr["place"~"^(suburb|neighbourhood|quarter|village|town|city|hamlet|locality|island)$"]["name"]({BBOX});out center tags;',
    "admin": f'rel["boundary"="administrative"]["admin_level"~"^(5|6|7|8)$"]["name"~"^({ULB_NAMES})"]({BBOX});out geom;',
    "rail": f'way["railway"="rail"][!"service"]({BBOX});out geom;',
    "roads": f'way["highway"~"^(motorway|trunk)$"]({BBOX});out geom;',
    "roads_named": f'way["highway"="primary"]["name"~"Ghodbunder|Palm Beach|Lal Bahadur|Link Road|Eastern Express|Western Express|Sion.Panvel|Mahim Causeway|Mulund.Goregaon"]({BBOX});out geom;',
    "water": f'way["waterway"~"^(river|canal)$"]["name"]({BBOX});out geom;',
    "coast": f'way["natural"="coastline"]({BBOX});out geom;',
    "exclusions": f'(nwr["boundary"~"^(national_park|protected_area)$"]["name"~"Sanjay Gandhi|Aarey|Tungareshwar|Karnala"]({BBOX});nwr["aeroway"="aerodrome"]["name"~"Chhatrapati Shivaji"]({BBOX}););out geom;',
}


def fetch(name: str, ql: str, dest: Path) -> None:
    body = urllib.parse.urlencode({"data": f"[out:json][timeout:120];{ql}"}).encode()
    delay = 60
    for attempt in range(1, 9):
        req = urllib.request.Request(ENDPOINT, data=body, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                raw = resp.read()
            doc = json.loads(raw)  # an HTML error page raises here
            if "elements" not in doc:
                raise ValueError("no elements")
            dest.write_bytes(raw)
            print(f"{name}: {len(doc['elements'])} elements, {len(raw)} bytes")
            return
        except (urllib.error.URLError, ValueError, TimeoutError) as exc:
            print(f"{name}: attempt {attempt} failed ({type(exc).__name__}); waiting {delay}s")
            time.sleep(delay)
            delay = min(delay * 2, 600)
    raise SystemExit(f"{name}: giving up")


def main() -> None:
    repo = Path(__file__).resolve().parents[4]
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else repo / ".cache" / "atlas" / "osm"
    cache.mkdir(parents=True, exist_ok=True)
    first = True
    for name, ql in QUERIES.items():
        dest = cache / f"{name}.json"
        if dest.exists():
            continue
        if not first:
            time.sleep(SPACING_S)
        first = False
        fetch(name, ql, dest)


if __name__ == "__main__":
    main()
