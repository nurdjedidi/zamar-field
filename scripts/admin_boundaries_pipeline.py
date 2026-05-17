from __future__ import annotations

import argparse
import json
import shlex
import subprocess
import sys
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from pathlib import PurePosixPath

import orjson

try:
    import pyogrio
except ImportError:  # pragma: no cover - optional runtime dependency
    pyogrio = None


REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUT_FILE = REPO_ROOT / "world_geoboundaries.geojson"
DEFAULT_BOUNDARIES_DIR = REPO_ROOT / "boundaries"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "admin-build"

DEFAULT_TIPPECANOE_IMAGE = "morlov/tippecanoe:latest"
DEFAULT_PMTILES_IMAGE = "protomaps/go-pmtiles:latest"

AFRICA_ISO3 = {
    "AGO",
    "BDI",
    "BEN",
    "BFA",
    "BWA",
    "CAF",
    "CIV",
    "CMR",
    "COD",
    "COG",
    "COM",
    "CPV",
    "DJI",
    "DZA",
    "EGY",
    "ERI",
    "ESH",
    "ETH",
    "GAB",
    "GHA",
    "GIN",
    "GMB",
    "GNB",
    "GNQ",
    "KEN",
    "LBR",
    "LBY",
    "LSO",
    "MAR",
    "MDG",
    "MLI",
    "MOZ",
    "MRT",
    "MUS",
    "MWI",
    "NAM",
    "NER",
    "NGA",
    "RWA",
    "SDN",
    "SEN",
    "SLE",
    "SOM",
    "SSD",
    "STP",
    "SWZ",
    "SYC",
    "TCD",
    "TGO",
    "TUN",
    "TZA",
    "UGA",
    "ZAF",
    "ZMB",
    "ZWE",
}

ADMIN_LEVELS = ("ADM0", "ADM1", "ADM2")


@dataclass(frozen=True)
class TileLayerProfile:
    minzoom: int
    maxzoom: int
    tippecanoe_args: tuple[str, ...]
    keep_properties: tuple[str, ...]


TILE_PROFILES: dict[str, TileLayerProfile] = {
    "adm0": TileLayerProfile(
        minzoom=0,
        maxzoom=5,
        tippecanoe_args=(
            "--coalesce-densest-as-needed",
            "--drop-densest-as-needed",
            "--simplify-only-low-zooms",
            "--simplification=6",
        ),
        keep_properties=("iso3", "name", "shapeId", "shapeType", "adminLevel"),
    ),
    "adm1": TileLayerProfile(
        minzoom=1,
        maxzoom=8,
        tippecanoe_args=(
            "--coalesce-densest-as-needed",
            "--drop-densest-as-needed",
            "--simplify-only-low-zooms",
            "--simplification=5",
        ),
        keep_properties=("iso3", "name", "shapeId", "shapeType", "adminLevel"),
    ),
    "adm2": TileLayerProfile(
        minzoom=4,
        maxzoom=10,
        tippecanoe_args=(
            "--coalesce-densest-as-needed",
            "--drop-densest-as-needed",
            "--simplify-only-low-zooms",
            "--simplification=4",
        ),
        keep_properties=("iso3", "name", "shapeId", "shapeType", "adminLevel"),
    ),
}


def log(message: str) -> None:
    timestamp = datetime.now().strftime("%H:%M:%S")
    print(f"[admin-pipeline {timestamp}] {message}", flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Extract Africa-only ADM0/ADM1/ADM2 boundaries from world_geoboundaries.geojson, "
            "then build a dedicated PMTiles archive."
        )
    )
    parser.add_argument(
        "command",
        nargs="?",
        default="build",
        choices=("build", "extract", "tile"),
        help="Pipeline stage to run. Default: build",
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_INPUT_FILE,
        help=f"Path to the world geoBoundaries GeoJSON file. Default: {DEFAULT_INPUT_FILE.name}",
    )
    parser.add_argument(
        "--boundaries-dir",
        type=Path,
        default=DEFAULT_BOUNDARIES_DIR,
        help=f"Directory containing geoBoundariesCGAZ_ADM0/1/2.geojson files. Default: {DEFAULT_BOUNDARIES_DIR.name}",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Directory for intermediate and final outputs. Default: {DEFAULT_OUTPUT_DIR.name}",
    )
    parser.add_argument(
        "--dataset-name",
        default="africa-admin",
        help="Base name for Africa admin outputs.",
    )
    parser.add_argument(
        "--docker-tippecanoe-image",
        default=DEFAULT_TIPPECANOE_IMAGE,
        help=f"Docker image used for tippecanoe. Default: {DEFAULT_TIPPECANOE_IMAGE}",
    )
    parser.add_argument(
        "--docker-pmtiles-image",
        default=DEFAULT_PMTILES_IMAGE,
        help=f"Docker image used for PMTiles conversion. Default: {DEFAULT_PMTILES_IMAGE}",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing outputs.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable more frequent progress logs where supported.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print commands without executing them.",
    )
    return parser.parse_args()


def ensure_file(path: Path, label: str) -> None:
    if not path.exists():
        raise FileNotFoundError(f"{label} not found: {path}")


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def is_nonempty_file(path: Path) -> bool:
    return path.exists() and path.stat().st_size > 0


def command_to_string(args: list[str]) -> str:
    return " ".join(shlex.quote(part) for part in args)


def format_bytes(size: int) -> str:
    units = ("B", "KB", "MB", "GB", "TB")
    value = float(size)
    unit = units[0]
    for unit in units:
        if value < 1024 or unit == units[-1]:
            break
        value /= 1024
    if unit == "B":
        return f"{int(value)} {unit}"
    return f"{value:.1f} {unit}"


def monitor_output_file(path: Path, label: str, stop_event: threading.Event, interval_seconds: int = 15) -> None:
    previous_size = -1
    while not stop_event.wait(interval_seconds):
        if path.exists():
            size = path.stat().st_size
            if size != previous_size:
                log(f"{label}: {format_bytes(size)} written to {path.name}")
                previous_size = size
        else:
            log(f"{label}: waiting for {path.name}")


def run_command(
    args: list[str],
    *,
    dry_run: bool = False,
    progress_file: Path | None = None,
    progress_label: str | None = None,
) -> None:
    log(command_to_string(args))
    if dry_run:
        return

    stop_event = threading.Event()
    monitor_thread: threading.Thread | None = None
    if progress_file is not None:
        monitor_thread = threading.Thread(
            target=monitor_output_file,
            args=(progress_file, progress_label or "Progress", stop_event),
            daemon=True,
        )
        monitor_thread.start()

    try:
        completed = subprocess.run(args, check=False)
    finally:
        stop_event.set()
        if monitor_thread is not None:
            monitor_thread.join(timeout=1)

    if progress_file is not None and progress_file.exists():
        log(f"{progress_label or 'Output'} complete: {format_bytes(progress_file.stat().st_size)}")

    if completed.returncode != 0:
        raise RuntimeError(f"Command failed with exit code {completed.returncode}: {command_to_string(args)}")


def relative_mount_path(path: Path, root: Path) -> str:
    return str(path.resolve().relative_to(root.resolve())).replace("\\", "/")


def workspace_path(path: Path, root: Path) -> str:
    return str(PurePosixPath("/workspace") / relative_mount_path(path, root))


def docker_base_args(root: Path) -> list[str]:
    return [
        "docker",
        "run",
        "--rm",
        "-v",
        f"{root.resolve()}:/workspace",
        "-w",
        "/workspace",
    ]


def docker_args_with_entrypoint(root: Path, entrypoint: str) -> list[str]:
    return docker_base_args(root) + ["--entrypoint", entrypoint]


def prepare_paths(output_dir: Path, dataset_name: str) -> dict[str, Path]:
    extracted_dir = output_dir / "extracted"
    tiles_dir = output_dir / "tiles"
    manifests_dir = output_dir / "manifests"

    for path in (output_dir, extracted_dir, tiles_dir, manifests_dir):
        ensure_dir(path)

    return {
        "all_features": extracted_dir / f"{dataset_name}.geojsonseq",
        "adm0": extracted_dir / "adm0.geojsonseq",
        "adm1": extracted_dir / "adm1.geojsonseq",
        "adm2": extracted_dir / "adm2.geojsonseq",
        "lookup": manifests_dir / f"{dataset_name}.lookup.json",
        "mbtiles": tiles_dir / f"{dataset_name}.mbtiles",
        "pmtiles": tiles_dir / f"{dataset_name}.pmtiles",
        "tiles_dir": tiles_dir,
        "manifest": manifests_dir / f"{dataset_name}.manifest.json",
    }


def split_boundaries_inputs(boundaries_dir: Path) -> dict[str, Path]:
    return {
        "ADM0": boundaries_dir / "geoBoundariesCGAZ_ADM0.geojson",
        "ADM1": boundaries_dir / "geoBoundariesCGAZ_ADM1.geojson",
        "ADM2": boundaries_dir / "geoBoundariesCGAZ_ADM2.geojson",
    }


def feature_level(shape_type: str) -> int:
    upper = shape_type.upper()
    for candidate in ADMIN_LEVELS:
        if upper == candidate:
            return int(candidate[-1])
    digits = "".join(character for character in upper if character.isdigit())
    if digits:
        return int(digits[-1])
    raise ValueError(f"Unsupported shapeType value: {shape_type!r}")


def load_lookup(path: Path) -> dict[str, object] | None:
    if not is_nonempty_file(path):
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def normalize_feature(feature: dict[str, object], *, forced_shape_type: str | None = None) -> dict[str, object]:
    properties = feature.get("properties") or {}
    if not isinstance(properties, dict):
        properties = {}

    shape_type = forced_shape_type or str(properties.get("shapeType", "")).upper()
    normalized_properties = {
        "shapeId": str(properties.get("shapeID", "")),
        "name": str(properties.get("shapeName", "")),
        "iso3": str(properties.get("shapeGroup", "")).upper(),
        "shapeType": shape_type,
        "adminLevel": feature_level(shape_type),
    }
    return {
        "type": "Feature",
        "properties": normalized_properties,
        "geometry": feature.get("geometry"),
    }


def africa_where_clause() -> str:
    iso3_values = ",".join(f"'{iso3}'" for iso3 in sorted(AFRICA_ISO3))
    levels = ",".join(f"'{level}'" for level in ADMIN_LEVELS)
    return f"shapeGroup IN ({iso3_values}) AND shapeType IN ({levels})"


def write_geojsonseq_line(path: Path, payload: bytes) -> None:
    with path.open("ab") as sink:
        sink.write(payload)
        sink.write(b"\n")


def build_extract_stage_with_pyogrio(
    *,
    input_file: Path,
    paths: dict[str, Path],
) -> dict[str, object]:
    if pyogrio is None:
        raise RuntimeError("pyogrio is not available")

    log("Using pyogrio/GDAL for Africa admin extraction")
    start = time.time()
    log("Reading source admin features from file with pyogrio")
    gdf = pyogrio.read_dataframe(input_file)
    elapsed = time.time() - start
    log(f"Source read complete: {len(gdf):,} features loaded in {elapsed:.1f}s")

    gdf = gdf[
        gdf["shapeGroup"].isin(AFRICA_ISO3)
        & gdf["shapeType"].isin(ADMIN_LEVELS)
    ].copy()
    log(f"Africa filter complete: {len(gdf):,} features retained after in-memory filtering")

    all_path = paths["all_features"]
    adm_paths = {
        "ADM0": paths["adm0"],
        "ADM1": paths["adm1"],
        "ADM2": paths["adm2"],
    }

    counters = {"adm0": 0, "adm1": 0, "adm2": 0}
    per_country: dict[str, dict[str, int]] = {}

    all_sink = all_path.open("ab")
    sinks = {
        "ADM0": adm_paths["ADM0"].open("ab"),
        "ADM1": adm_paths["ADM1"].open("ab"),
        "ADM2": adm_paths["ADM2"].open("ab"),
    }
    try:
        for index, feature in enumerate(gdf.iterfeatures(), start=1):
            normalized = normalize_feature(feature)
            shape_type = str(normalized["properties"]["shapeType"]).upper()
            layer_name = shape_type.lower()
            iso3 = str(normalized["properties"]["iso3"]).upper()
            payload = orjson.dumps(normalized)

            all_sink.write(payload)
            all_sink.write(b"\n")
            sinks[shape_type].write(payload)
            sinks[shape_type].write(b"\n")

            counters[layer_name] += 1
            country_counts = per_country.setdefault(iso3, {"adm0": 0, "adm1": 0, "adm2": 0})
            country_counts[layer_name] += 1

            if index % 500 == 0:
                all_sink.flush()
                sinks[shape_type].flush()
                size = all_path.stat().st_size if all_path.exists() else 0
                log(
                    "Africa admin extract: "
                    f"written {index:,}/{len(gdf):,} features, output {format_bytes(size)}"
                )
    finally:
        all_sink.flush()
        all_sink.close()
        for sink in sinks.values():
            sink.flush()
            sink.close()

    lookup = {
        "continent": "Africa",
        "country_count": len(per_country),
        "countries": [
            {
                "iso3": iso3,
                "adm0Count": counts["adm0"],
                "adm1Count": counts["adm1"],
                "adm2Count": counts["adm2"],
            }
            for iso3, counts in sorted(per_country.items())
        ],
        "layer_counts": counters,
        "source_features_scanned": len(gdf),
        "matched_features": len(gdf),
    }
    paths["lookup"].write_text(json.dumps(lookup, indent=2), encoding="utf-8")
    log(f"Africa admin extract complete: {len(gdf):,} features kept across {len(per_country)} countries")
    return lookup


def build_extract_stage_from_split_files(
    *,
    boundaries_dir: Path,
    paths: dict[str, Path],
) -> dict[str, object]:
    if pyogrio is None:
        raise RuntimeError("pyogrio is not available")

    source_files = split_boundaries_inputs(boundaries_dir)
    for level, source_file in source_files.items():
        ensure_file(source_file, f"{level} source file")

    log("Using split geoBoundaries ADM0/ADM1/ADM2 source files")

    all_path = paths["all_features"]
    sinks = {
        "all": all_path.open("ab"),
        "ADM0": paths["adm0"].open("ab"),
        "ADM1": paths["adm1"].open("ab"),
        "ADM2": paths["adm2"].open("ab"),
    }
    counters = {"adm0": 0, "adm1": 0, "adm2": 0}
    per_country: dict[str, dict[str, int]] = {}
    matched = 0

    try:
        for level in ADMIN_LEVELS:
            source_file = source_files[level]
            start = time.time()
            log(f"Reading {source_file.name}")
            gdf = pyogrio.read_dataframe(source_file)
            elapsed = time.time() - start
            log(f"{level} source read complete: {len(gdf):,} features loaded in {elapsed:.1f}s")

            gdf = gdf[
                gdf["shapeGroup"].isin(AFRICA_ISO3)
                & (gdf["shapeType"].astype(str).str.upper() == level)
            ].copy()
            log(f"{level} Africa filter complete: {len(gdf):,} features retained")

            for index, feature in enumerate(gdf.iterfeatures(), start=1):
                normalized = normalize_feature(feature, forced_shape_type=level)
                shape_type = str(normalized["properties"]["shapeType"]).upper()
                layer_name = shape_type.lower()
                iso3 = str(normalized["properties"]["iso3"]).upper()
                payload = orjson.dumps(normalized)

                sinks["all"].write(payload)
                sinks["all"].write(b"\n")
                sinks[shape_type].write(payload)
                sinks[shape_type].write(b"\n")

                counters[layer_name] += 1
                matched += 1
                country_counts = per_country.setdefault(iso3, {"adm0": 0, "adm1": 0, "adm2": 0})
                country_counts[layer_name] += 1

                if index % 250 == 0:
                    sinks["all"].flush()
                    sinks[shape_type].flush()
                    size = all_path.stat().st_size if all_path.exists() else 0
                    log(
                        f"{level} extract: written {index:,}/{len(gdf):,} features, output {format_bytes(size)}"
                    )
    finally:
        for sink in sinks.values():
            sink.flush()
            sink.close()

    lookup = {
        "continent": "Africa",
        "country_count": len(per_country),
        "countries": [
            {
                "iso3": iso3,
                "adm0Count": counts["adm0"],
                "adm1Count": counts["adm1"],
                "adm2Count": counts["adm2"],
            }
            for iso3, counts in sorted(per_country.items())
        ],
        "layer_counts": counters,
        "source_features_scanned": matched,
        "matched_features": matched,
    }
    paths["lookup"].write_text(json.dumps(lookup, indent=2), encoding="utf-8")
    log(f"Africa admin extract complete: {matched:,} features kept across {len(per_country)} countries")
    return lookup


def iter_feature_objects(path: Path) -> tuple[dict[str, object], ...]:
    decoder = json.JSONDecoder()
    buffer = ""
    in_features = False
    collecting = False
    start_idx = 0
    depth = 0
    in_string = False
    escape = False

    with path.open("r", encoding="utf-8") as source:
        while True:
            chunk = source.read(1024 * 1024)
            if chunk:
                buffer += chunk
            elif not buffer:
                break

            if not in_features:
                features_idx = buffer.find('"features"')
                if features_idx == -1:
                    if not chunk:
                        raise RuntimeError("Could not locate features array in geoBoundaries file.")
                    buffer = buffer[-64:]
                    continue
                bracket_idx = buffer.find("[", features_idx)
                if bracket_idx == -1:
                    if not chunk:
                        raise RuntimeError("Could not locate opening '[' for features array.")
                    buffer = buffer[features_idx:]
                    continue
                buffer = buffer[bracket_idx + 1 :]
                in_features = True

            idx = 0
            while idx < len(buffer):
                char = buffer[idx]
                if not collecting:
                    if char in " \r\n\t,":
                        idx += 1
                        continue
                    if char == "]":
                        return
                    if char != "{":
                        idx += 1
                        continue
                    collecting = True
                    start_idx = idx
                    depth = 1
                    in_string = False
                    escape = False
                    idx += 1
                    continue

                if in_string:
                    if escape:
                        escape = False
                    elif char == "\\":
                        escape = True
                    elif char == '"':
                        in_string = False
                else:
                    if char == '"':
                        in_string = True
                    elif char == "{":
                        depth += 1
                    elif char == "}":
                        depth -= 1
                        if depth == 0:
                            object_text = buffer[start_idx : idx + 1]
                            yield decoder.decode(object_text)
                            buffer = buffer[idx + 1 :]
                            idx = 0
                            collecting = False
                            start_idx = 0
                            continue
                idx += 1

            if collecting:
                buffer = buffer[start_idx:]
                start_idx = 0
            else:
                buffer = ""

            if not chunk:
                break

    if collecting:
        raise RuntimeError("Reached end of file while parsing a geoBoundaries feature.")


def build_extract_stage(
    *,
    input_file: Path,
    boundaries_dir: Path,
    paths: dict[str, Path],
    force: bool,
    dry_run: bool,
) -> dict[str, object] | None:
    outputs = (paths["all_features"], paths["adm0"], paths["adm1"], paths["adm2"], paths["lookup"])
    if all(is_nonempty_file(path) for path in outputs) and not force:
        log(f"Africa admin extracts already exist, skipping: {paths['all_features']}")
        return load_lookup(paths["lookup"])

    if dry_run:
        source_files = split_boundaries_inputs(boundaries_dir)
        if all(path.exists() for path in source_files.values()):
            log(
                "Would extract Africa-only ADM0/ADM1/ADM2 features from split geoBoundaries files "
                f"in {boundaries_dir}."
            )
        else:
            log(f"Would stream-filter {input_file.name} into Africa-only ADM0/ADM1/ADM2 extracts.")
        return {
            "layer_counts": {"adm0": 0, "adm1": 0, "adm2": 0},
            "country_count": 0,
            "source_features_scanned": 0,
        }

    for path in (paths["all_features"], paths["adm0"], paths["adm1"], paths["adm2"]):
        path.write_text("", encoding="utf-8")

    source_files = split_boundaries_inputs(boundaries_dir)
    if all(path.exists() for path in source_files.values()):
        return build_extract_stage_from_split_files(
            boundaries_dir=boundaries_dir,
            paths=paths,
        )

    if pyogrio is not None:
        try:
            return build_extract_stage_with_pyogrio(
                input_file=input_file,
                paths=paths,
            )
        except Exception as exc:  # noqa: BLE001
            log(f"pyogrio extraction failed, falling back to manual parser: {exc}")

    counters = {"adm0": 0, "adm1": 0, "adm2": 0}
    per_country: dict[str, dict[str, int]] = {}
    scanned = 0
    matched = 0
    last_log_at = datetime.now().timestamp()

    writers = {
        "all": paths["all_features"].open("a", encoding="utf-8", newline="\n"),
        "adm0": paths["adm0"].open("a", encoding="utf-8", newline="\n"),
        "adm1": paths["adm1"].open("a", encoding="utf-8", newline="\n"),
        "adm2": paths["adm2"].open("a", encoding="utf-8", newline="\n"),
    }
    try:
        for feature in iter_feature_objects(input_file):
            scanned += 1
            properties = feature.get("properties") or {}
            if not isinstance(properties, dict):
                now = datetime.now().timestamp()
                if now - last_log_at >= 15:
                    for writer in writers.values():
                        writer.flush()
                    size = paths["all_features"].stat().st_size if paths["all_features"].exists() else 0
                    log(
                        "Africa admin extract: "
                        f"scanned {scanned:,} features, kept {matched:,}, output {format_bytes(size)}"
                    )
                    last_log_at = now
                continue

            iso3 = str(properties.get("shapeGroup", "")).upper()
            shape_type = str(properties.get("shapeType", "")).upper()
            if iso3 not in AFRICA_ISO3 or shape_type not in ADMIN_LEVELS:
                continue

            normalized = normalize_feature(feature)
            layer_name = shape_type.lower()
            payload = json.dumps(normalized, ensure_ascii=False, separators=(",", ":"))
            writers["all"].write(payload)
            writers["all"].write("\n")
            writers[layer_name].write(payload)
            writers[layer_name].write("\n")

            counters[layer_name] += 1
            matched += 1
            country_counts = per_country.setdefault(iso3, {"adm0": 0, "adm1": 0, "adm2": 0})
            country_counts[layer_name] += 1

            now = datetime.now().timestamp()
            if now - last_log_at >= 15:
                for writer in writers.values():
                    writer.flush()
                size = paths["all_features"].stat().st_size if paths["all_features"].exists() else 0
                log(
                    "Africa admin extract: "
                    f"scanned {scanned:,} features, kept {matched:,}, output {format_bytes(size)}"
                )
                last_log_at = now

        for writer in writers.values():
            writer.flush()
    finally:
        for writer in writers.values():
            writer.close()

    lookup = {
        "continent": "Africa",
        "country_count": len(per_country),
        "countries": [
            {
                "iso3": iso3,
                "adm0Count": counts["adm0"],
                "adm1Count": counts["adm1"],
                "adm2Count": counts["adm2"],
            }
            for iso3, counts in sorted(per_country.items())
        ],
        "layer_counts": counters,
        "source_features_scanned": scanned,
        "matched_features": matched,
    }
    paths["lookup"].write_text(json.dumps(lookup, indent=2), encoding="utf-8")
    log(f"Africa admin extract complete: {matched:,} features kept across {len(per_country)} countries")
    return lookup


def iter_existing_layer_files(paths: dict[str, Path]) -> list[tuple[str, Path]]:
    ordered = [("adm0", paths["adm0"]), ("adm1", paths["adm1"]), ("adm2", paths["adm2"])]
    return [(layer_name, path) for layer_name, path in ordered if path.exists() and path.stat().st_size > 0]


def build_tile_stage(
    *,
    repo_root: Path,
    paths: dict[str, Path],
    dataset_name: str,
    tippecanoe_image: str,
    pmtiles_image: str,
    force: bool,
    verbose: bool,
    dry_run: bool,
) -> None:
    layer_files = iter_existing_layer_files(paths)
    if dry_run and not layer_files:
        layer_files = [("adm0", paths["adm0"]), ("adm1", paths["adm1"]), ("adm2", paths["adm2"])]
    if not layer_files:
        raise RuntimeError("No Africa admin extracts found. Run the extract stage first.")

    partial_mbtiles: list[Path] = []
    for layer_name, layer_file in layer_files:
        layer_profile = TILE_PROFILES[layer_name]
        partial_output = paths["tiles_dir"] / f"{dataset_name}.{layer_name}.mbtiles"
        partial_mbtiles.append(partial_output)

        if is_nonempty_file(partial_output) and not force:
            log(f"Layer MBTiles already exists, skipping: {partial_output}")
            continue

        command = docker_args_with_entrypoint(repo_root, "tippecanoe") + [
            tippecanoe_image,
            "-o",
            workspace_path(partial_output, repo_root),
            "-f",
            "-Z",
            str(layer_profile.minzoom),
            "-z",
            str(layer_profile.maxzoom),
            "--read-parallel",
            "--layer",
            layer_name,
            "--name",
            f"{dataset_name}-{layer_name}",
        ]
        command.extend(layer_profile.tippecanoe_args)
        if verbose:
            command.append("--progress-interval=5")
        for property_name in layer_profile.keep_properties:
            command.extend(["-y", property_name])
        command.append(workspace_path(layer_file, repo_root))

        run_command(
            command,
            dry_run=dry_run,
            progress_file=partial_output,
            progress_label=f"MBTiles build ({layer_name})",
        )
        if not dry_run and not is_nonempty_file(partial_output):
            raise RuntimeError(f"Tippecanoe finished without creating layer MBTiles: {partial_output}")

    if not is_nonempty_file(paths["mbtiles"]) or force:
        merge_command = docker_args_with_entrypoint(repo_root, "tile-join") + [
            tippecanoe_image,
            "-f",
            "-o",
            workspace_path(paths["mbtiles"], repo_root),
        ]
        for partial_output in partial_mbtiles:
            merge_command.append(workspace_path(partial_output, repo_root))
        run_command(
            merge_command,
            dry_run=dry_run,
            progress_file=paths["mbtiles"],
            progress_label="MBTiles merge",
        )
        if not dry_run and not is_nonempty_file(paths["mbtiles"]):
            raise RuntimeError(f"Tile merge finished without creating MBTiles: {paths['mbtiles']}")
    else:
        log(f"MBTiles already exists, skipping: {paths['mbtiles']}")

    if is_nonempty_file(paths["pmtiles"]) and not force:
        log(f"PMTiles already exists, skipping: {paths['pmtiles']}")
        return

    if not dry_run and not is_nonempty_file(paths["mbtiles"]):
        raise RuntimeError(f"Cannot convert to PMTiles because MBTiles is missing: {paths['mbtiles']}")

    run_command(
        docker_base_args(repo_root)
        + [
            pmtiles_image,
            "convert",
            workspace_path(paths["mbtiles"], repo_root),
            workspace_path(paths["pmtiles"], repo_root),
        ],
        dry_run=dry_run,
        progress_file=paths["pmtiles"],
        progress_label="PMTiles conversion",
    )


def write_manifest(
    *,
    manifest_path: Path,
    args: argparse.Namespace,
    paths: dict[str, Path],
    lookup: dict[str, object] | None,
) -> None:
    manifest = {
        "dataset_name": args.dataset_name,
        "created_at": datetime.now(UTC).isoformat(),
        "source_file": str(args.input.resolve()),
        "command": args.command,
        "continent": "Africa",
        "admin_levels": list(ADMIN_LEVELS),
        "docker_images": {
            "tippecanoe": args.docker_tippecanoe_image,
            "pmtiles": args.docker_pmtiles_image,
        },
        "outputs": {key: str(path.resolve()) for key, path in paths.items()},
        "layers": [
            {
                "name": layer_name,
                "feature_count": None if lookup is None else (lookup.get("layer_counts") or {}).get(layer_name, 0),
                "tile_profile": {
                    "minzoom": TILE_PROFILES[layer_name].minzoom,
                    "maxzoom": TILE_PROFILES[layer_name].maxzoom,
                },
            }
            for layer_name in ("adm0", "adm1", "adm2")
        ],
        "notes": [
            "This pipeline keeps only Africa ISO3 groups and ADM0/ADM1/ADM2 boundaries.",
            "The admin tileset is intended as a lightweight context layer separate from the operational OSM PMTiles archive.",
        ],
    }
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def main() -> int:
    args = parse_args()
    input_file = args.input.resolve()
    boundaries_dir = args.boundaries_dir.resolve()
    output_dir = args.output_dir.resolve()

    split_inputs = split_boundaries_inputs(boundaries_dir)
    if not all(path.exists() for path in split_inputs.values()):
        ensure_file(input_file, "Input geoBoundaries file")
    paths = prepare_paths(output_dir, args.dataset_name)

    lookup: dict[str, object] | None = None
    try:
        if args.command in {"build", "extract"}:
            log("Starting Africa admin extraction")
            lookup = build_extract_stage(
                input_file=input_file,
                boundaries_dir=boundaries_dir,
                paths=paths,
                force=args.force,
                dry_run=args.dry_run,
            )
            if lookup is not None:
                log(f"Layer counts after extract: {json.dumps(lookup.get('layer_counts', {}))}")

        if args.command in {"build", "tile"}:
            if lookup is None:
                lookup = load_lookup(paths["lookup"])
            log("Starting Africa admin tile generation")
            build_tile_stage(
                repo_root=REPO_ROOT,
                paths=paths,
                dataset_name=args.dataset_name,
                tippecanoe_image=args.docker_tippecanoe_image,
                pmtiles_image=args.docker_pmtiles_image,
                force=args.force,
                verbose=args.verbose,
                dry_run=args.dry_run,
            )

        write_manifest(
            manifest_path=paths["manifest"],
            args=args,
            paths=paths,
            lookup=lookup,
        )
        log(f"Manifest written to {paths['manifest']}")
        return 0
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
