#!/usr/bin/env python3
"""Generate data/map.json: a compact, pre-projected SVG map of the Bible lands.

Source: Natural Earth (public domain) 10m land, lakes and rivers, 50m countries.
Run scripts/fetch_sources.sh first to download the raw GeoJSON into vendor/ne/.

Projection: simple equirectangular with a cos(lat0) x-scale, which is accurate
enough at this regional scale. The same parameters are written into map.json
and used by the game code to project place lat/lon.
"""
import json, math, os, sys
from shapely.geometry import shape, box, mapping, Polygon, MultiPolygon, LineString, MultiLineString
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NE = os.path.join(ROOT, "vendor", "ne")

LON_MIN, LON_MAX = 9.0, 51.0
LAT_MIN, LAT_MAX = 23.5, 43.5
LAT0 = 33.5
K = 100.0  # svg units per degree of latitude
COS = math.cos(math.radians(LAT0))
W = round((LON_MAX - LON_MIN) * COS * K)
H = round((LAT_MAX - LAT_MIN) * K)

BBOX = box(LON_MIN - 0.5, LAT_MIN - 0.5, LON_MAX + 0.5, LAT_MAX + 0.5)

# Modern reservoirs and canals are left out: this is an ancient map.
KEEP_LAKES = {"Sea of Galilee", "Dead Sea", "Lake Van", "Lake Urmia", "Lake Tuz",
              "Beyşehir", "Eğirdir", "Lake Hammar", "Great Bitter Lake"}
KEEP_RIVERS = {"Nile", "Damietta Branch", "Rosetta Branch", "Euphrates", "Al Furat", "Firat",
               "Tigris", "Dicle", "Jordan", "Tevere", "Karkheh", "Shatt al Arab", "Murat",
               "Kiz?lirmak", "Byk Menderes", "Haliacmon", "Strymnas", "Evros", "Ceyhan", "Sakarya"}


def proj(lon, lat):
    return ((lon - LON_MIN) * COS * K, (LAT_MAX - lat) * K)


def project_geom(g):
    from shapely.ops import transform
    return transform(lambda x, y, z=None: proj(x, y), g)


def ring_to_d(coords, closed=True):
    pts = [(round(x), round(y)) for x, y in coords]
    # drop consecutive duplicates
    out = []
    for p in pts:
        if not out or out[-1] != p:
            out.append(p)
    if closed and len(out) > 1 and out[0] == out[-1]:
        out.pop()
    if len(out) < (3 if closed else 2):
        return ""
    d = ["M%d %d" % out[0]]
    px, py = out[0]
    rel = []
    for x, y in out[1:]:
        rel.append("%d %d" % (x - px, y - py))
        px, py = x, y
    d.append("l" + " ".join(rel))
    if closed:
        d.append("z")
    return "".join(d)


def polys_to_d(g, min_area):
    parts = []
    geoms = g.geoms if hasattr(g, "geoms") else [g]
    for p in geoms:
        if not isinstance(p, Polygon) or p.area < min_area:
            continue
        parts.append(ring_to_d(p.exterior.coords))
        for hole in p.interiors:
            if Polygon(hole).area >= min_area:
                parts.append(ring_to_d(hole.coords))
    return "".join(x for x in parts if x)


def lines_to_d(g):
    parts = []
    geoms = g.geoms if hasattr(g, "geoms") else [g]
    for l in geoms:
        if isinstance(l, LineString):
            parts.append(ring_to_d(l.coords, closed=False))
    return "".join(x for x in parts if x)


def load(name):
    with open(os.path.join(NE, name + ".geojson"), encoding="utf-8") as f:
        return json.load(f)["features"]


def main():
    tol = 1.2  # simplification tolerance in svg units (~1.3 km)
    land = unary_union([shape(f["geometry"]).intersection(BBOX) for f in load("ne_10m_land")
                        if shape(f["geometry"]).intersects(BBOX)])
    land = project_geom(land).simplify(tol, preserve_topology=True)
    land_d = polys_to_d(land, min_area=6)

    lakes = []
    for f in load("ne_10m_lakes"):
        if f["properties"].get("name") in KEEP_LAKES:
            g = shape(f["geometry"])
            if g.intersects(BBOX):
                lakes.append(g.intersection(BBOX))
    lakes = project_geom(unary_union(lakes)).simplify(0.5, preserve_topology=True)
    lakes_d = polys_to_d(lakes, min_area=1)

    rivers = []
    for f in load("ne_10m_rivers_lake_centerlines"):
        if f["properties"].get("name") in KEEP_RIVERS:
            g = shape(f["geometry"])
            if g.intersects(BBOX):
                rivers.append(g.intersection(BBOX))
    rivers = project_geom(unary_union(rivers)).simplify(tol, preserve_topology=False)
    rivers_d = lines_to_d(rivers)

    borders = []
    for f in load("ne_50m_admin_0_countries"):
        g = shape(f["geometry"])
        if g.intersects(BBOX):
            borders.append(g.boundary.intersection(BBOX))
    # modern borders: keep only the parts that run over land
    b = unary_union(borders)
    land_ll = unary_union([shape(f["geometry"]) for f in load("ne_10m_land")
                           if shape(f["geometry"]).intersects(BBOX)]).buffer(-0.03)
    b = b.intersection(land_ll)
    borders_d = lines_to_d(project_geom(b).simplify(2.0, preserve_topology=False))

    out = {
        "source": "Natural Earth 1:10m land, lakes, rivers; 1:50m countries (public domain)",
        "proj": {"lonMin": LON_MIN, "latMax": LAT_MAX, "k": K, "cos": COS, "w": W, "h": H},
        "land": land_d, "lakes": lakes_d, "rivers": rivers_d, "borders": borders_d,
    }
    path = os.path.join(ROOT, "data", "map.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print("wrote", path, os.path.getsize(path), "bytes",
          {k: len(v) for k, v in out.items() if isinstance(v, str)})


if __name__ == "__main__":
    main()
