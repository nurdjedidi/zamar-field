from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import shape


REPO_ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = REPO_ROOT / "admin-build" / "extracted"
OUTPUT_PATH = REPO_ROOT / "admin-build" / "manifests" / "admin-context-lite.json"


def iter_geojsonseq(path: Path):
    with path.open("r", encoding="utf-8") as source:
        for line in source:
            if line.strip():
                yield json.loads(line)


def compact_feature(feature: dict[str, object]) -> dict[str, object]:
    props = feature["properties"]
    geom = shape(feature["geometry"])
    centroid = geom.representative_point()
    minx, miny, maxx, maxy = geom.bounds
    return {
        "shapeId": props["shapeId"],
        "name": props["name"],
        "iso3": props["iso3"],
        "shapeType": props["shapeType"],
        "adminLevel": props["adminLevel"],
        "bbox": [round(minx, 6), round(miny, 6), round(maxx, 6), round(maxy, 6)],
        "center": [round(centroid.x, 6), round(centroid.y, 6)],
    }


def main() -> None:
    datasets = {}
    for layer_name in ("adm0", "adm1", "adm2"):
        source_path = SOURCE_DIR / f"{layer_name}.geojsonseq"
        features = [compact_feature(feature) for feature in iter_geojsonseq(source_path)]
        datasets[layer_name] = features
        print(f"{layer_name}: {len(features)} features")

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(
            {
                "version": 1,
                "generatedFrom": str(SOURCE_DIR),
                "layers": datasets,
            },
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    print(f"wrote {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
