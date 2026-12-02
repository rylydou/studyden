"""Download Mizzou campus map layers (public ArcGIS REST service) as Esri JSON.

Source app: https://map.missouri.edu/arcgis/apps/instant/sidebar/index.html?appid=92c9e7d5b70e43fb807feea86815f294
Coordinates stay in the service's native CRS, EPSG:102697 (NAD83 State Plane
Missouri Central, US feet), which is already flat, so it maps straight to SVG.

Usage: python3 -I scripts/download-campus-map.py <out_dir>   (`bun run map:download` uses .campus-map/raw)
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

BASE = "https://muop-mapapp.umad.umsystem.edu:6443/arcgis/rest/services"
LAYERS = {
    "campus_boundary": ("MU_Base_new/MapServer/66", "NAME"),
    "local_streets": ("MU_Base_new/MapServer/59", "*"),
    "campus_streets": ("MU_Base_new/MapServer/60", "*"),
    "parking_lots": ("MU_Base_new/MapServer/61", "NAME,CODE"),
    "walkways": ("MU_Base_new/MapServer/62", "TYPE"),
    "non_mu_buildings": ("MU_Base_new/MapServer/63", "NAME,TYPE"),
    "softscape": ("LSBase_new/MapServer/51", "*"),
    "buildings": ("PUB_SEARCH/FeatureServer/73", "OBJECTID,NAME,NAME_2,BLDCODE,TYPE,STATUS,CAMPUS_ID,ADDRESS,FLOORS"),
}
# Skipped: Main Columbia Roads (64) and Athletic Fields (56) return no geometry.
# Envelope of the "Main Campus" polygon (layer 66), native CRS.
ENVELOPE = {"xmin": 1679382.6, "ymin": 1125049.6, "xmax": 1694771.9, "ymax": 1135007.8,
            "spatialReference": {"wkid": 102697}}

def get(path, **params):
    params["f"] = "json"
    url = f"{BASE}/{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "campus-map-export/1.0"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.load(r)
            if "error" in data:
                raise RuntimeError(data["error"])
            return data
        except Exception as e:
            if attempt == 3:
                raise
            print("  retry:", e)
            time.sleep(2)

def main(out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    spatial = dict(geometry=json.dumps(ENVELOPE), geometryType="esriGeometryEnvelope",
                   spatialRel="esriSpatialRelIntersects", inSR=102697)
    for name, (path, fields) in LAYERS.items():
        ids = get(f"{path}/query", where="1=1", returnIdsOnly="true", **spatial).get("objectIds") or []
        ids.sort()
        features, meta = [], None
        for i in range(0, len(ids), 500):
            chunk = get(f"{path}/query", objectIds=",".join(map(str, ids[i:i+500])), outFields=fields,
                        returnGeometry="true", outSR=102697, maxAllowableOffset=0.5)
            meta = meta or {k: chunk.get(k) for k in ("geometryType", "spatialReference")}
            features += chunk.get("features", [])
        (out / f"{name}.json").write_text(json.dumps({**(meta or {}), "source": f"{BASE}/{path}", "features": features}))
        print(f"{name}: {len(features)} features")

if __name__ == "__main__":
    main(sys.argv[1])
