"""Render the downloaded campus layers to an SVG.

The SVG's user units are the app's pixel coordinates (STUDY_SPOT.X / .Y):
origin at the top-left, x to the right, y down, 1 unit = FEET_PER_PX feet.

Usage: python3 -I scripts/render-campus-map.py <raw_dir> <out.svg> [--crop xmin,ymin,xmax,ymax] [--labels]
  (`bun run map:build` renders .campus-map/raw and copies the output into the app.)
  --crop is in the source CRS (EPSG:102697, US feet). Default: core campus.
Also writes <out>.buildings.json (building name, code, and centroid in map pixels) and
<out>.json (all layers as simplified flat rings, drawn by the app on a canvas).
"""
import argparse, html, json
from pathlib import Path

FEET_PER_PX = 2.0
# Core campus: Red/White Campus, Francis Quad, stadium, arena, hospital, Greek Town.
DEFAULT_CROP = (1687000, 1128000, 1694500, 1135000)

STYLE = """
  .bg{fill:#f4f3ee}
  .campus{fill:#ecebe3}
  .green{fill:#d7e8c6}
  .parking{fill:#dcdcd6;stroke:#c8c8c0;stroke-width:.5}
  .street{fill:#ffffff;stroke:#d0cfc8;stroke-width:.6}
  .walk{fill:#faf9f5}
  .walk-wall{fill:#cfcdc4}
  .nonmu{fill:#d9d6cf;stroke:#bcb8af;stroke-width:.5}
  .bldg{fill:#c9b79c;stroke:#8f7d62;stroke-width:.6}
  .bldg-greek{fill:#d6c7ae;stroke:#9c8a6e;stroke-width:.6}
  .label{font:600 7px system-ui,sans-serif;fill:#4a3f2e;text-anchor:middle;dominant-baseline:middle;
         paint-order:stroke;stroke:#f4f3ee;stroke-width:2px;stroke-linejoin:round;pointer-events:none}
"""


def load(raw, name):
    p = Path(raw) / f"{name}.json"
    return json.loads(p.read_text())["features"] if p.exists() else []


class Proj:
    def __init__(self, crop):
        self.xmin, self.ymin, self.xmax, self.ymax = crop
        self.w = round((self.xmax - self.xmin) / FEET_PER_PX)
        self.h = round((self.ymax - self.ymin) / FEET_PER_PX)

    def pt(self, x, y):
        return (x - self.xmin) / FEET_PER_PX, (self.ymax - y) / FEET_PER_PX

    def visible(self, rings):
        xs = [p[0] for r in rings for p in r]
        ys = [p[1] for r in rings for p in r]
        return xs and max(xs) >= self.xmin and min(xs) <= self.xmax and max(ys) >= self.ymin and min(ys) <= self.ymax

    def path(self, rings):
        parts = []
        for ring in rings:
            pts = [self.pt(x, y) for x, y, *_ in ring]
            parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z")
        return "".join(parts)


def ring_area_centroid(ring):
    a = cx = cy = 0.0
    for (x0, y0, *_), (x1, y1, *_) in zip(ring, ring[1:] + ring[:1]):
        c = x0 * y1 - x1 * y0
        a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    if abs(a) < 1e-9:
        return 0.0, ring[0][0], ring[0][1]
    return a / 2, cx / (3 * a), cy / (3 * a)


def centroid(rings):
    # Centroid of the largest ring: good enough for label placement.
    best = max((ring_area_centroid(r) for r in rings), key=lambda t: abs(t[0]))
    return best[1], best[2]


def title_case(s):
    small = {"of", "and", "the", "for", "at", "in"}
    words = s.strip().lower().split()
    out = " ".join(w if (i and w in small) else w[:1].upper() + w[1:] for i, w in enumerate(words))
    # A leading "MU" is the university ("MU Student Center"), unlike "Phi Mu".
    return "MU " + out[3:] if out.startswith("Mu ") else out


def simplify(pts, tol):
    """Douglas-Peucker on a closed ring of (x, y) points, in map units."""
    if len(pts) < 5:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (x0, y0), (x1, y1) = pts[i], pts[j]
        dx, dy = x1 - x0, y1 - y0
        norm = (dx * dx + dy * dy) ** 0.5
        best, idx = -1.0, -1
        for k in range(i + 1, j):
            px, py = pts[k][0] - x0, pts[k][1] - y0
            # Distance to the segment's line, or to the point when the ends meet (closed ring).
            d = abs(dy * px - dx * py) / norm if norm > 1e-9 else (px * px + py * py) ** 0.5
            if d > best:
                best, idx = d, k
        if best > tol:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


def write_geometry(a, P, buildings, tol=0.35):
    """Write <out>.json: the same layers as flat rings, for the app's canvas map.

    Rings are flat [x0, y0, x1, y1, ...] lists in map units (1 decimal), simplified
    within `tol` units. Buildings keep their name, code, centroid and bounding box.
    """
    def rings_of(f):
        rings = (f.get("geometry") or {}).get("rings")
        if not rings or not P.visible(rings):
            return None
        out = []
        for ring in rings:
            pts = simplify([P.pt(x, y) for x, y, *_ in ring], tol)
            if len(pts) >= 3:
                out.append([round(v, 1) for p in pts for v in p])
        return out or None

    def layer(feats, pick=lambda f: True):
        return [r for f in feats if pick(f) for r in [rings_of(f)] if r]

    soft = load(a.raw, "softscape")
    soft_type = lambda *types: (lambda f: f["attributes"].get("TYPE") in types)
    walks = load(a.raw, "walkways")
    layers = {
        "campus": layer(load(a.raw, "campus_boundary")),
        "grass": layer(soft, soft_type("GRASS", "AG FIELD", "PLANTER")),
        "trees": layer(soft, soft_type("FOREST")),
        "mulch": layer(soft, soft_type("MULCH")),
        "ground": layer(soft, soft_type("GRAVEL", "SAND", "DIRT")),
        "parking": layer(load(a.raw, "parking_lots")),
        "streets": layer(load(a.raw, "local_streets") + load(a.raw, "campus_streets")),
        "walks": layer(walks, lambda f: f["attributes"].get("TYPE") != "RETAINING WALL"),
        "walls": layer(walks, lambda f: f["attributes"].get("TYPE") == "RETAINING WALL"),
        "others": layer(load(a.raw, "non_mu_buildings")),
    }
    out_buildings = []
    for f in buildings:
        rings = rings_of(f)
        if not rings:
            continue
        at = f["attributes"]
        xs = [v for r in rings for v in r[0::2]]
        ys = [v for r in rings for v in r[1::2]]
        cx, cy = P.pt(*centroid(f["geometry"]["rings"]))
        out_buildings.append({
            "name": title_case(at["NAME"]) if at.get("NAME") else None,
            "type": at.get("TYPE"),
            "c": [round(cx), round(cy)],
            "b": [min(xs), min(ys), max(xs), max(ys)],
            "rings": rings,
        })
    data = {"width": P.w, "height": P.h, "layers": layers, "buildings": out_buildings}
    path = Path(a.out).with_suffix(".json")
    path.write_text(json.dumps(data, separators=(",", ":")))
    print(f"{path}: {path.stat().st_size / 1e6:.2f} MB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw"); ap.add_argument("out")
    ap.add_argument("--crop", default=",".join(map(str, DEFAULT_CROP)))
    ap.add_argument("--labels", action="store_true", help="draw building name labels")
    a = ap.parse_args()
    P = Proj(tuple(float(v) for v in a.crop.split(",")))

    def layer(gid, feats, cls, extra=None):
        out = [f'<g id="{gid}">']
        for f in feats:
            rings = (f.get("geometry") or {}).get("rings")
            if not rings or not P.visible(rings):
                continue
            c = cls(f) if callable(cls) else cls
            attrs, title = extra(f) if extra else ("", "")
            tail = f"><title>{title}</title></path>" if title else "/>"
            out.append(f'<path class="{c}" d="{P.path(rings)}"{attrs}{tail}')
        out.append("</g>")
        return "\n".join(out)

    walls = {"RETAINING WALL"}
    buildings = [f for f in load(a.raw, "buildings") if f["attributes"].get("TYPE") != "NON MU BUILDINGS"]

    def bldg_attrs(f):
        at = f["attributes"]
        name = title_case(at.get("NAME") or "")
        code = (at.get("BLDCODE") or "").strip()
        s = f' id="b{at["OBJECTID"]}"'
        if name: s += f' data-name="{html.escape(name)}"'
        if code: s += f' data-code="{html.escape(code)}"'
        return s, html.escape(name)

    body = [
        f'<rect class="bg" width="{P.w}" height="{P.h}"/>',
        layer("campus", load(a.raw, "campus_boundary"), "campus"),
        layer("green", load(a.raw, "softscape"), "green"),
        layer("parking", load(a.raw, "parking_lots"), "parking"),
        layer("streets", load(a.raw, "local_streets") + load(a.raw, "campus_streets"), "street"),
        layer("walkways", load(a.raw, "walkways"),
              lambda f: "walk-wall" if f["attributes"].get("TYPE") in walls else "walk"),
        layer("non-mu-buildings", load(a.raw, "non_mu_buildings"), "nonmu"),
        layer("buildings", buildings,
              lambda f: "bldg-greek" if f["attributes"].get("TYPE") == "MU GREEK" else "bldg", bldg_attrs),
    ]

    index = []
    for f in buildings:
        at, rings = f["attributes"], f["geometry"]["rings"]
        if not at.get("NAME") or not P.visible(rings):
            continue
        x, y = P.pt(*centroid(rings))
        if 0 <= x <= P.w and 0 <= y <= P.h:
            index.append({"id": f"b{at['OBJECTID']}", "name": title_case(at["NAME"]),
                          "code": (at.get("BLDCODE") or "").strip() or None,
                          "type": at.get("TYPE"), "x": round(x), "y": round(y)})
    index.sort(key=lambda b: b["name"])

    if a.labels:
        body.append('<g id="labels">')
        for b in index:
            if b["type"] == "MU BUILDINGS":
                body.append(f'<text class="label" x="{b["x"]}" y="{b["y"]}">{html.escape(b["name"])}</text>')
        body.append("</g>")

    write_geometry(a, P, buildings)

    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {P.w} {P.h}" width="{P.w}" height="{P.h}">\n'
           f'<!-- University of Missouri campus. Source: map.missouri.edu public ArcGIS services. '
           f'1 unit = {FEET_PER_PX:g} ft; crop (EPSG:102697) = {a.crop} -->\n'
           f"<style>{STYLE}</style>\n" + "\n".join(body) + "\n</svg>\n")
    Path(a.out).write_text(svg)
    Path(a.out).with_suffix(".buildings.json").write_text(json.dumps(index, indent=1))
    print(f"{a.out}: {P.w}x{P.h}px, {len(svg)/1e6:.2f} MB, {len(index)} named buildings")


if __name__ == "__main__":
    main()
