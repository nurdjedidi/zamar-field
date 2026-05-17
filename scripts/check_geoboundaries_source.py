from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path


def main() -> None:
    path = Path("world_geoboundaries.geojson")
    counts = Counter()
    dz_counts = Counter()
    africa_counts = defaultdict(Counter)

    with path.open("r", encoding="utf-8") as source:
        for line in source:
            if '"shapeGroup"' not in line or '"shapeType"' not in line:
                continue
            try:
                obj = json.loads(line.rstrip(",\n"))
            except Exception:
                continue
            props = obj.get("properties", {})
            iso3 = props.get("shapeGroup")
            shape_type = props.get("shapeType")
            if not iso3 or not shape_type:
                continue
            counts[shape_type] += 1
            if iso3 == "DZA":
                dz_counts[shape_type] += 1
            africa_counts[iso3][shape_type] += 1

    print("global shapeType counts", dict(counts))
    print("DZA counts", dict(dz_counts))
    print("LBY counts", dict(africa_counts.get("LBY", {})))
    print("countries with ADM0", sum(1 for _, c in africa_counts.items() if c.get("ADM0")))
    print("countries with ADM1", sum(1 for _, c in africa_counts.items() if c.get("ADM1")))
    print("countries with ADM2", sum(1 for _, c in africa_counts.items() if c.get("ADM2")))


if __name__ == "__main__":
    main()
