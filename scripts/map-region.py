#!/usr/bin/env python3
"""Fetch the boundary of the home district (Kreis Wesel) from the BKG VG250 web feature service and write it,
simplified, to src/components/map/region-wesel.json (user decision 2026-11-28: official boundaries from BKG VG250,
licence dl-de/by-2-0, credit "© GeoBasis-DE / BKG" on the map).

    python3 scripts/map-region.py            # rewrite the JSON file
    python3 scripts/map-region.py --check    # only report point counts

Standard library only. The simplification (Douglas-Peucker, ~20 m) keeps the outline exact at district zoom and the
file small enough to ship with the map bundle.
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

WFS = "https://sgx.geodatenzentrum.de/wfs_vg250"
ARS = "05170"  # official regional key of Kreis Wesel
TOLERANCE = 0.0002  # degrees, about 14-22 m
OUT = Path(__file__).resolve().parent.parent / "src/components/map/region-wesel.json"


def fetch() -> dict:
    query = urllib.parse.urlencode({
        "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature", "TYPENAMES": "vg250:vg250_krs",
        "SRSNAME": "EPSG:4326", "OUTPUTFORMAT": "application/json",
        "FILTER": f'<Filter xmlns="http://www.opengis.net/fes/2.0"><PropertyIsEqualTo><ValueReference>ars</ValueReference><Literal>{ARS}</Literal></PropertyIsEqualTo></Filter>',
    })
    with urllib.request.urlopen(f"{WFS}?{query}", timeout=90) as response:
        data = json.load(response)
    # gf 4 = land area including water bodies (the outline people know)
    features = [f for f in data["features"] if f["properties"].get("gf") == 4] or data["features"]
    if len(features) != 1:
        raise SystemExit(f"expected one district with ARS {ARS}, got {len(features)}")
    return features[0]


def simplify(points: list, tolerance: float) -> list:
    """Douglas-Peucker on a closed ring (first point == last point stays)."""
    def distance(p, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        if dx == dy == 0:
            return ((p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2) ** 0.5
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        return ((p[0] - a[0] - t * dx) ** 2 + (p[1] - a[1] - t * dy) ** 2) ** 0.5

    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        best, index = 0.0, -1
        for i in range(start + 1, end):
            d = distance(points[i], points[start], points[end])
            if d > best:
                best, index = d, i
        if index >= 0 and best > tolerance:
            keep[index] = True
            stack += [(start, index), (index, end)]
    return [p for p, k in zip(points, keep) if k]


def main() -> None:
    feature = fetch()
    geometry = feature["geometry"]
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    rings = [[[round(x, 5), round(y, 5)] for x, y in simplify(polygon[0], TOLERANCE)] for polygon in polygons]
    print(f"{feature['properties']['bez']} {feature['properties']['gen']}: {sum(len(p[0]) for p in polygons)} → {sum(len(r) for r in rings)} points")
    if "--check" in sys.argv:
        return
    year = feature["properties"].get("beginn", "")[:4]
    OUT.write_text(json.dumps({
        "name": f"{feature['properties']['bez']} {feature['properties']['gen']}",
        "ars": ARS,
        "source": f"© GeoBasis-DE / BKG ({year}), VG250, dl-de/by-2-0 – simplified by scripts/map-region.py",
        "rings": rings,
    }, separators=(",", ":")) + "\n")
    print(f"written: {OUT}")


if __name__ == "__main__":
    main()
