import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPORTED_DIR = ROOT / "osm-build" / "exported"
OUTPUT_DB = ROOT / "osm-build" / "manifests" / "offline-osm-context.db"

VILLAGE_PLACES = {"city", "town", "village"}
WATER_KINDS = {"drinking_water", "water_point", "water_well", "water_tap", "watering_place"}
HEALTH_KINDS = {"hospital", "clinic", "doctor", "doctors", "health_post", "centre", "primary"}


def extract_name(properties: dict, fallback_kind: str) -> str:
    raw = (properties.get("name") or "").strip()
    if raw:
      return raw
    return fallback_kind.replace("_", " ").title()


def iter_geojsonseq(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            yield json.loads(line)


def select_village(feature: dict):
    properties = feature.get("properties", {})
    geometry = feature.get("geometry", {})
    if geometry.get("type") != "Point":
        return None
    place = (properties.get("place") or "").strip()
    if place not in VILLAGE_PLACES:
        return None
    lon, lat = geometry["coordinates"]
    return (
        feature.get("id") or f"v-{properties.get('@id')}",
        extract_name(properties, place),
        place,
        lat,
        lon,
    )


def select_water(feature: dict):
    properties = feature.get("properties", {})
    geometry = feature.get("geometry", {})
    if geometry.get("type") != "Point":
        return None
    kind = (
        properties.get("amenity")
        or properties.get("man_made")
        or properties.get("water_point")
        or properties.get("drinking_water")
        or ""
    ).strip()
    if kind not in WATER_KINDS:
        return None
    lon, lat = geometry["coordinates"]
    return (
        feature.get("id") or f"w-{properties.get('@id')}",
        extract_name(properties, kind),
        kind,
        lat,
        lon,
    )


def select_health(feature: dict):
    properties = feature.get("properties", {})
    geometry = feature.get("geometry", {})
    if geometry.get("type") != "Point":
        return None
    kind = (properties.get("healthcare") or properties.get("amenity") or "").strip()
    if kind not in HEALTH_KINDS:
        return None
    lon, lat = geometry["coordinates"]
    return (
        feature.get("id") or f"h-{properties.get('@id')}",
        extract_name(properties, kind),
        kind,
        lat,
        lon,
    )


def create_schema(connection: sqlite3.Connection):
    connection.executescript(
        """
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = NORMAL;

        DROP TABLE IF EXISTS settlements;
        DROP TABLE IF EXISTS water_points;
        DROP TABLE IF EXISTS health_facilities;
        DROP TABLE IF EXISTS metadata;

        CREATE TABLE settlements (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          kind TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL
        );

        CREATE TABLE water_points (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          kind TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL
        );

        CREATE TABLE health_facilities (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          kind TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL
        );

        CREATE TABLE metadata (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX idx_settlements_lat_lon ON settlements(latitude, longitude);
        CREATE INDEX idx_water_points_lat_lon ON water_points(latitude, longitude);
        CREATE INDEX idx_health_facilities_lat_lon ON health_facilities(latitude, longitude);
        """
    )


def load_table(connection: sqlite3.Connection, source_path: Path, table_name: str, selector):
    inserted = 0
    batch = []
    for feature in iter_geojsonseq(source_path):
        row = selector(feature)
        if row is None:
            continue
        batch.append(row)
        if len(batch) >= 2000:
            connection.executemany(
                f"INSERT OR REPLACE INTO {table_name}(id, name, kind, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
                batch,
            )
            inserted += len(batch)
            batch = []
    if batch:
        connection.executemany(
            f"INSERT OR REPLACE INTO {table_name}(id, name, kind, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
            batch,
        )
        inserted += len(batch)
    return inserted


def main():
    OUTPUT_DB.parent.mkdir(parents=True, exist_ok=True)
    if OUTPUT_DB.exists():
        OUTPUT_DB.unlink()

    connection = sqlite3.connect(OUTPUT_DB)
    try:
        create_schema(connection)

        villages_count = load_table(connection, EXPORTED_DIR / "villages.geojsonseq", "settlements", select_village)
        water_count = load_table(connection, EXPORTED_DIR / "water.geojsonseq", "water_points", select_water)
        health_count = load_table(connection, EXPORTED_DIR / "health.geojsonseq", "health_facilities", select_health)

        metadata = [
            ("version", "1"),
            ("generated_from", str(EXPORTED_DIR)),
            ("settlements_count", str(villages_count)),
            ("water_points_count", str(water_count)),
            ("health_facilities_count", str(health_count)),
        ]
        connection.executemany("INSERT INTO metadata(key, value) VALUES(?, ?)", metadata)
        connection.commit()

        print(
            json.dumps(
                {
                    "output": str(OUTPUT_DB),
                    "settlements": villages_count,
                    "water_points": water_count,
                    "health_facilities": health_count,
                    "size_bytes": OUTPUT_DB.stat().st_size,
                },
                indent=2,
            )
        )
    finally:
        connection.close()


if __name__ == "__main__":
    main()
