from __future__ import annotations

import argparse
import json
import shlex
import subprocess
import sys
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from pathlib import PurePosixPath
from typing import Iterable


REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT_DIR = REPO_ROOT / "osm-build"
DEFAULT_INPUT_FILE = REPO_ROOT / "africa-260514.osm.pbf"
FILTERS_DIR = Path(__file__).resolve().parent / "osm_filters"

DEFAULT_OSMIUM_IMAGE = "iboates/osmium:latest"
DEFAULT_TIPPECANOE_IMAGE = "morlov/tippecanoe:latest"
DEFAULT_PMTILES_IMAGE = "protomaps/go-pmtiles:latest"

VILLAGE_PLACE_VALUES = {
    "city",
    "town",
    "village",
    "hamlet",
    "suburb",
    "neighbourhood",
    "quarter",
    "isolated_dwelling",
}
WATER_AMENITY_VALUES = {"drinking_water", "watering_place"}
WATER_MAN_MADE_VALUES = {"water_well", "water_tap", "water_tower", "storage_tank"}
WATER_NATURAL_VALUES = {"spring"}
WATER_WATERWAY_VALUES = {"water_point"}
HEALTH_AMENITY_VALUES = {"hospital", "clinic", "doctors", "pharmacy", "dentist"}
ROAD_HIGHWAY_VALUES = {
    "motorway",
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "unclassified",
    "residential",
    "service",
    "living_street",
    "road",
    "track",
    "path",
    "footway",
    "bridleway",
    "cycleway",
}


@dataclass(frozen=True)
class LayerDefinition:
    name: str
    filter_file: Path
    description: str


@dataclass(frozen=True)
class TileLayerProfile:
    minzoom: int
    maxzoom: int
    tippecanoe_args: tuple[str, ...] = ()
    keep_properties: tuple[str, ...] = ()


LAYERS = (
    LayerDefinition("routes", FILTERS_DIR / "routes.txt", "Roads, tracks and access paths"),
    LayerDefinition("villages", FILTERS_DIR / "villages.txt", "Villages and settlements"),
    LayerDefinition("water", FILTERS_DIR / "water.txt", "Water access points"),
    LayerDefinition("health", FILTERS_DIR / "health.txt", "Health facilities"),
)
LAYER_NAMES = tuple(layer.name for layer in LAYERS)

FAST_ROAD_HIGHWAY_VALUES = {
    "motorway",
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "unclassified",
    "track",
}

TILE_PROFILES: dict[str, dict[str, TileLayerProfile]] = {
    "default": {
        "routes": TileLayerProfile(
            minzoom=0,
            maxzoom=14,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--extend-zooms-if-still-dropping",
            ),
            keep_properties=("highway", "name", "ref", "surface"),
        ),
        "villages": TileLayerProfile(
            minzoom=0,
            maxzoom=14,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--extend-zooms-if-still-dropping",
            ),
            keep_properties=("place", "name", "population"),
        ),
        "water": TileLayerProfile(
            minzoom=0,
            maxzoom=14,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--extend-zooms-if-still-dropping",
            ),
            keep_properties=("amenity", "man_made", "natural", "waterway", "name"),
        ),
        "health": TileLayerProfile(
            minzoom=0,
            maxzoom=14,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--extend-zooms-if-still-dropping",
            ),
            keep_properties=("amenity", "healthcare", "health_facility:type", "name"),
        ),
    },
    "fast-operational": {
        "routes": TileLayerProfile(
            minzoom=0,
            maxzoom=11,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--coalesce-densest-as-needed",
                "--simplify-only-low-zooms",
                "--simplification=4",
            ),
            keep_properties=("highway", "name", "ref", "surface"),
        ),
        "villages": TileLayerProfile(
            minzoom=3,
            maxzoom=12,
            tippecanoe_args=(
                "--drop-densest-as-needed",
                "--cluster-densest-as-needed",
            ),
            keep_properties=("place", "name", "population"),
        ),
        "water": TileLayerProfile(
            minzoom=6,
            maxzoom=12,
            tippecanoe_args=("--drop-densest-as-needed",),
            keep_properties=("amenity", "man_made", "natural", "waterway", "name"),
        ),
        "health": TileLayerProfile(
            minzoom=6,
            maxzoom=12,
            tippecanoe_args=("--drop-densest-as-needed",),
            keep_properties=("amenity", "healthcare", "health_facility:type", "name"),
        ),
    },
}


def log(message: str) -> None:
    timestamp = datetime.now().strftime("%H:%M:%S")
    print(f"[osm-pipeline {timestamp}] {message}", flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Extract operational OSM layers from a .osm.pbf, split them into layer-specific "
            "GeoJSONSeq files, tile them with Tippecanoe, then convert MBTiles to PMTiles."
        )
    )
    parser.add_argument(
        "command",
        nargs="?",
        default="build",
        choices=("build", "filter", "export", "tile"),
        help="Pipeline stage to run. Default: build",
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_INPUT_FILE,
        help=f"Path to the source .osm.pbf file. Default: {DEFAULT_INPUT_FILE.name}",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Directory for all intermediate and final outputs. Default: {DEFAULT_OUTPUT_DIR.name}",
    )
    parser.add_argument(
        "--dataset-name",
        default="africa-operational",
        help="Base name for filtered and tiled outputs.",
    )
    parser.add_argument(
        "--docker-osmium-image",
        default=DEFAULT_OSMIUM_IMAGE,
        help=f"Docker image used for osmium commands. Default: {DEFAULT_OSMIUM_IMAGE}",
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
        "--tippecanoe-maximum-zoom",
        type=int,
        default=14,
        help="Maximum zoom passed to Tippecanoe.",
    )
    parser.add_argument(
        "--tippecanoe-minimum-zoom",
        type=int,
        default=0,
        help="Minimum zoom passed to Tippecanoe.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing outputs.",
    )
    parser.add_argument(
        "--tile-profile",
        choices=tuple(TILE_PROFILES.keys()),
        default="default",
        help="Tile generation profile. Use fast-operational to reduce processing time on large extracts.",
    )
    parser.add_argument(
        "--layers",
        default="routes,villages,water,health",
        help="Comma-separated layer list to tile. Example: villages,water,health",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Pass verbose flags to Dockerized tools when supported.",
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


def parse_selected_layers(raw_value: str) -> tuple[str, ...]:
    selected = []
    seen: set[str] = set()
    for part in raw_value.split(","):
        layer_name = part.strip().lower()
        if not layer_name:
            continue
        if layer_name not in LAYER_NAMES:
            raise ValueError(
                f"Unknown layer '{layer_name}'. Valid layers: {', '.join(LAYER_NAMES)}"
            )
        if layer_name in seen:
            continue
        selected.append(layer_name)
        seen.add(layer_name)
    if not selected:
        raise ValueError("At least one layer must be selected for tiling.")
    return tuple(selected)


def is_nonempty_file(path: Path) -> bool:
    return path.exists() and path.stat().st_size > 0


def sqlite_journal_path(path: Path) -> Path:
    return path.with_name(f"{path.name}-journal")


def has_stale_sqlite_journal(path: Path) -> bool:
    return sqlite_journal_path(path).exists()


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


def read_filter_lines(path: Path) -> list[str]:
    ensure_file(path, "Filter file")
    lines = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        lines.append(stripped)
    return lines


def collect_combined_filters() -> list[str]:
    combined: list[str] = []
    for layer in LAYERS:
        combined.extend(read_filter_lines(layer.filter_file))
    return combined


def prepare_paths(output_dir: Path, dataset_name: str) -> dict[str, Path]:
    filtered_dir = output_dir / "filtered"
    exported_dir = output_dir / "exported"
    tiles_dir = output_dir / "tiles"
    manifests_dir = output_dir / "manifests"

    for path in (output_dir, filtered_dir, exported_dir, tiles_dir, manifests_dir):
        ensure_dir(path)

    return {
        "filtered_pbf": filtered_dir / f"{dataset_name}.osm.pbf",
        "all_features": exported_dir / f"{dataset_name}.geojsonseq",
        "roads": exported_dir / "routes.geojsonseq",
        "roads_fast": exported_dir / "routes.fast.geojsonseq",
        "villages": exported_dir / "villages.geojsonseq",
        "water": exported_dir / "water.geojsonseq",
        "health": exported_dir / "health.geojsonseq",
        "tiles_dir": tiles_dir,
        "mbtiles": tiles_dir / f"{dataset_name}.mbtiles",
        "pmtiles": tiles_dir / f"{dataset_name}.pmtiles",
        "manifest": manifests_dir / f"{dataset_name}.manifest.json",
    }


def should_keep_fast_route(feature: dict[str, object]) -> bool:
    properties = feature.get("properties") or {}
    if not isinstance(properties, dict):
        return False
    highway = normalize_value(properties.get("highway"))
    return highway in FAST_ROAD_HIGHWAY_VALUES


def prepare_fast_operational_inputs(paths: dict[str, Path], force: bool) -> dict[str, Path]:
    source = paths["roads"]
    target = paths["roads_fast"]
    if not is_nonempty_file(source):
      raise RuntimeError(f"Routes source file is missing: {source}")
    if is_nonempty_file(target) and not force:
        log(f"Fast routes file already exists, reusing: {target}")
        return {
            "routes": target,
            "villages": paths["villages"],
            "water": paths["water"],
            "health": paths["health"],
        }

    log("Preparing fast-operational routes subset")
    kept = 0
    scanned = 0
    last_log = time.monotonic()
    with source.open("r", encoding="utf-8") as src, target.open("w", encoding="utf-8", newline="\n") as dst:
        for raw_line in src:
            line = raw_line.strip()
            if not line:
                continue
            scanned += 1
            feature = json.loads(line)
            if not should_keep_fast_route(feature):
                now = time.monotonic()
                if now - last_log >= 15:
                    log(
                        "Fast routes prep: "
                        f"scanned {scanned:,} features, kept {kept:,}, output {format_bytes(target.stat().st_size if target.exists() else 0)}"
                    )
                    last_log = now
                continue
            dst.write(json.dumps(feature, ensure_ascii=False, separators=(",", ":")))
            dst.write("\n")
            kept += 1
            now = time.monotonic()
            if now - last_log >= 15:
                log(
                    "Fast routes prep: "
                    f"scanned {scanned:,} features, kept {kept:,}, output {format_bytes(target.stat().st_size if target.exists() else 0)}"
                )
                last_log = now
    log(f"Fast-operational routes kept: {kept}")
    return {
        "routes": target,
        "villages": paths["villages"],
        "water": paths["water"],
        "health": paths["health"],
    }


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


def run_docker_shell_command(
    *,
    repo_root: Path,
    image: str,
    script: str,
    dry_run: bool = False,
    progress_file: Path | None = None,
    progress_label: str | None = None,
) -> None:
    command = docker_args_with_entrypoint(repo_root, "/bin/sh") + [
        image,
        "-lc",
        script,
    ]
    run_command(
        command,
        dry_run=dry_run,
        progress_file=progress_file,
        progress_label=progress_label,
    )


def run_docker_binary_to_file(
    *,
    repo_root: Path,
    image: str,
    script: str,
    output_file: Path,
    dry_run: bool = False,
    progress_label: str | None = None,
) -> None:
    command = docker_args_with_entrypoint(repo_root, "/bin/sh") + [
        image,
        "-lc",
        script,
    ]
    log(f"{command_to_string(command)} > {output_file}")
    if dry_run:
        return

    if output_file.exists():
        output_file.unlink()

    stop_event = threading.Event()
    monitor_thread = threading.Thread(
        target=monitor_output_file,
        args=(output_file, progress_label or "Progress", stop_event),
        daemon=True,
    )
    monitor_thread.start()

    try:
        with output_file.open("wb") as destination:
            completed = subprocess.run(command, check=False, stdout=destination)
    finally:
        stop_event.set()
        monitor_thread.join(timeout=1)

    if output_file.exists():
        log(f"{progress_label or 'Output'} complete: {format_bytes(output_file.stat().st_size)}")

    if completed.returncode != 0:
        raise RuntimeError(f"Command failed with exit code {completed.returncode}: {command_to_string(command)}")


def run_pmtiles_convert_via_container_copy(
    *,
    repo_root: Path,
    image: str,
    input_file: Path,
    output_file: Path,
    dry_run: bool = False,
) -> None:
    container_name = f"pmtiles-convert-{uuid.uuid4().hex[:8]}"
    temp_pmtiles = "/tmp/output.pmtiles"
    create_command = [
        "docker",
        "create",
        "--name",
        container_name,
        "-v",
        f"{repo_root.resolve()}:/workspace",
        "-w",
        "/workspace",
        image,
        "convert",
        "--no-deduplication",
        "--tmpdir",
        "/tmp",
        workspace_path(input_file, repo_root),
        temp_pmtiles,
    ]
    start_command = ["docker", "start", "-a", container_name]
    copy_command = ["docker", "cp", f"{container_name}:{temp_pmtiles}", str(output_file)]
    remove_command = ["docker", "rm", "-f", container_name]

    run_command(create_command, dry_run=dry_run)
    try:
        run_command(start_command, dry_run=dry_run)
        if output_file.exists() and not dry_run:
            output_file.unlink()
        run_command(
            copy_command,
            dry_run=dry_run,
            progress_file=output_file,
            progress_label="PMTiles conversion",
        )
    finally:
        try:
            run_command(remove_command, dry_run=dry_run)
        except Exception:  # noqa: BLE001
            pass


def build_filter_stage(
    *,
    input_file: Path,
    output_file: Path,
    output_dir: Path,
    repo_root: Path,
    osmium_image: str,
    force: bool,
    dry_run: bool,
) -> None:
    if is_nonempty_file(output_file) and not force:
        log(f"Filtered file already exists, skipping: {output_file}")
        return

    expressions_file = output_dir / "combined-filters.txt"
    ensure_dir(expressions_file.parent)
    expressions_file.write_text("\n".join(collect_combined_filters()) + "\n", encoding="utf-8")

    docker_args = docker_base_args(repo_root)
    command = docker_args + [
        osmium_image,
        "tags-filter",
        workspace_path(input_file, repo_root),
        f"--expressions={workspace_path(expressions_file, repo_root)}",
        "-o",
        workspace_path(output_file, repo_root),
    ]
    if force:
        command.append("-O")
    run_command(
        command,
        dry_run=dry_run,
        progress_file=output_file,
        progress_label="Filtered OSM",
    )


def build_export_stage(
    *,
    filtered_file: Path,
    all_features_file: Path,
    output_paths: dict[str, Path],
    repo_root: Path,
    osmium_image: str,
    force: bool,
    dry_run: bool,
) -> dict[str, int]:
    if is_nonempty_file(all_features_file) and not force:
        log(f"Exported GeoJSONSeq already exists, reusing: {all_features_file}")
    else:
        docker_args = docker_base_args(repo_root)
        command = docker_args + [
            osmium_image,
            "export",
            workspace_path(filtered_file, repo_root),
            "-f",
            "geojsonseq",
            "-x",
            "print_record_separator=false",
            "--attributes=id,type",
            "--add-unique-id",
            "type_id",
            "-o",
            workspace_path(all_features_file, repo_root),
        ]
        if force:
            command.append("-O")
        run_command(
            command,
            dry_run=dry_run,
            progress_file=all_features_file,
            progress_label="GeoJSONSeq export",
        )

    if dry_run:
        return {layer.name: 0 for layer in LAYERS}

    return split_geojsonseq(all_features_file, output_paths)


def normalize_value(value: object) -> str:
    if value is None:
        return ""
    return str(value).strip()


def classify_feature(feature: dict[str, object]) -> set[str]:
    geometry = feature.get("geometry") or {}
    geometry_type = geometry.get("type") if isinstance(geometry, dict) else None
    properties = feature.get("properties") or {}
    if not isinstance(properties, dict):
        return set()

    highway = normalize_value(properties.get("highway"))
    place = normalize_value(properties.get("place"))
    amenity = normalize_value(properties.get("amenity"))
    man_made = normalize_value(properties.get("man_made"))
    natural = normalize_value(properties.get("natural"))
    waterway = normalize_value(properties.get("waterway"))
    healthcare = normalize_value(properties.get("healthcare"))
    health_facility_type = normalize_value(properties.get("health_facility:type"))

    matches: set[str] = set()

    if geometry_type in {"LineString", "MultiLineString"} and highway in ROAD_HIGHWAY_VALUES:
        matches.add("routes")
    if place in VILLAGE_PLACE_VALUES:
        matches.add("villages")
    if (
        amenity in WATER_AMENITY_VALUES
        or man_made in WATER_MAN_MADE_VALUES
        or natural in WATER_NATURAL_VALUES
        or waterway in WATER_WATERWAY_VALUES
    ):
        matches.add("water")
    if amenity in HEALTH_AMENITY_VALUES or healthcare or health_facility_type:
        matches.add("health")

    return matches


def split_geojsonseq(all_features_file: Path, output_paths: dict[str, Path]) -> dict[str, int]:
    layer_outputs = {
        "routes": output_paths["roads"],
        "villages": output_paths["villages"],
        "water": output_paths["water"],
        "health": output_paths["health"],
    }
    counters = {name: 0 for name in layer_outputs}

    for output_file in layer_outputs.values():
        output_file.write_text("", encoding="utf-8")

    writers = {name: output_file.open("a", encoding="utf-8", newline="\n") for name, output_file in layer_outputs.items()}
    try:
        with all_features_file.open("r", encoding="utf-8") as source:
            for raw_line in source:
                line = raw_line.strip()
                if not line:
                    continue
                feature = json.loads(line)
                matched_layers = classify_feature(feature)
                if not matched_layers:
                    continue

                payload = json.dumps(feature, ensure_ascii=False, separators=(",", ":"))
                for layer_name in matched_layers:
                    writers[layer_name].write(payload)
                    writers[layer_name].write("\n")
                    counters[layer_name] += 1
    finally:
        for writer in writers.values():
            writer.close()

    return counters


def iter_existing_layer_files(layer_paths: dict[str, Path]) -> Iterable[tuple[str, Path]]:
    ordered = ("routes", "villages", "water", "health")
    for layer_name in ordered:
        path = layer_paths.get(layer_name)
        if path is None:
            continue
        if path.exists() and path.stat().st_size > 0:
            yield layer_name, path


def filter_layer_paths(layer_paths: dict[str, Path], selected_layers: tuple[str, ...]) -> dict[str, Path]:
    return {layer_name: layer_paths[layer_name] for layer_name in selected_layers}


def build_tile_stage(
    *,
    repo_root: Path,
    paths: dict[str, Path],
    dataset_name: str,
    tippecanoe_image: str,
    pmtiles_image: str,
    minimum_zoom: int,
    maximum_zoom: int,
    tile_profile_name: str,
    selected_layers: tuple[str, ...],
    force: bool,
    verbose: bool,
    dry_run: bool,
) -> None:
    profile = TILE_PROFILES[tile_profile_name]
    base_layer_paths = {
        "routes": paths["roads_fast"] if tile_profile_name == "fast-operational" else paths["roads"],
        "villages": paths["villages"],
        "water": paths["water"],
        "health": paths["health"],
    }
    if (
        tile_profile_name == "fast-operational"
        and not dry_run
        and "routes" in selected_layers
    ):
        prepared_paths = prepare_fast_operational_inputs(paths, force)
        active_layer_paths = {
            "routes": prepared_paths["routes"],
            "villages": paths["villages"],
            "water": paths["water"],
            "health": paths["health"],
        }
    else:
        active_layer_paths = base_layer_paths

    active_layer_paths = filter_layer_paths(active_layer_paths, selected_layers)
    layer_files = list(iter_existing_layer_files(active_layer_paths))
    if dry_run and not layer_files:
        layer_files = [(layer_name, active_layer_paths[layer_name]) for layer_name in selected_layers]
    if not layer_files:
        raise RuntimeError("No layer GeoJSONSeq files found. Run the export stage first.")

    partial_mbtiles = []
    for layer_name, layer_file in layer_files:
        layer_profile = profile[layer_name]
        partial_output = paths["tiles_dir"] / f"{dataset_name}.{tile_profile_name}.{layer_name}.mbtiles"
        partial_mbtiles.append(partial_output)
        if has_stale_sqlite_journal(partial_output):
            journal_path = sqlite_journal_path(partial_output)
            log(f"Detected stale SQLite journal, rebuilding layer: {journal_path}")
            if partial_output.exists():
                partial_output.unlink()
            journal_path.unlink()
        elif is_nonempty_file(partial_output) and not force:
            log(f"Layer MBTiles already exists, skipping: {partial_output}")
            continue

        docker_args = docker_args_with_entrypoint(repo_root, "tippecanoe")
        temp_partial = f"/tmp/{dataset_name}.{tile_profile_name}.{layer_name}.mbtiles"
        tippecanoe_args = [
            "-o",
            shlex.quote(temp_partial),
            "-f",
            "-Z",
            str(max(minimum_zoom, layer_profile.minzoom)),
            "-z",
            str(min(maximum_zoom, layer_profile.maxzoom)),
            "--read-parallel",
            "--layer",
            shlex.quote(layer_name),
            "--name",
            shlex.quote(f"{dataset_name}-{layer_name}"),
        ]
        tippecanoe_args.extend(layer_profile.tippecanoe_args)
        if verbose:
            tippecanoe_args.append("--progress-interval=5")
        for property_name in layer_profile.keep_properties:
            tippecanoe_args.extend(["-y", shlex.quote(property_name)])
        tippecanoe_args.append(shlex.quote(workspace_path(layer_file, repo_root)))
        layer_script = (
            f"rm -f {shlex.quote(temp_partial)} "
            f"&& tippecanoe {' '.join(tippecanoe_args)} "
            f"&& rm -f {shlex.quote(workspace_path(partial_output, repo_root))} "
            f"&& cp {shlex.quote(temp_partial)} {shlex.quote(workspace_path(partial_output, repo_root))}"
        )
        run_docker_shell_command(
            repo_root=repo_root,
            image=tippecanoe_image,
            script=layer_script,
            dry_run=dry_run,
            progress_file=partial_output,
            progress_label=f"MBTiles build ({layer_name})",
        )
        if not dry_run and not is_nonempty_file(partial_output):
            raise RuntimeError(f"Tippecanoe finished without creating layer MBTiles: {partial_output}")

    if not is_nonempty_file(paths["mbtiles"]) or force:
        temp_mbtiles = f"/tmp/{dataset_name}.merged.mbtiles"
        quoted_inputs = " ".join(shlex.quote(workspace_path(partial_output, repo_root)) for partial_output in partial_mbtiles)
        merge_script = (
            f"rm -f {shlex.quote(temp_mbtiles)} "
            f"&& tile-join -f -o {shlex.quote(temp_mbtiles)} {quoted_inputs} "
            f"&& cat {shlex.quote(temp_mbtiles)}"
        )
        run_docker_binary_to_file(
            repo_root=repo_root,
            image=tippecanoe_image,
            script=merge_script,
            output_file=paths["mbtiles"],
            dry_run=dry_run,
            progress_label="MBTiles merge",
        )
        if not dry_run and not is_nonempty_file(paths["mbtiles"]):
            raise RuntimeError(f"Tile merge finished without creating MBTiles: {paths['mbtiles']}")
    else:
        log(f"MBTiles already exists, skipping: {paths['mbtiles']}")

    if is_nonempty_file(paths["pmtiles"]) and not force:
        log(f"PMTiles already exists, skipping: {paths['pmtiles']}")
        return

    quoted_inputs = " ".join(shlex.quote(workspace_path(partial_output, repo_root)) for partial_output in partial_mbtiles)
    temp_pmtiles = f"/tmp/{dataset_name}.pmtiles"
    pmtiles_merge_script = (
        f"rm -f {shlex.quote(temp_pmtiles)} "
        f"&& tile-join -f -o {shlex.quote(temp_pmtiles)} {quoted_inputs} "
        f"&& cat {shlex.quote(temp_pmtiles)}"
    )
    run_docker_binary_to_file(
        repo_root=repo_root,
        image=tippecanoe_image,
        script=pmtiles_merge_script,
        output_file=paths["pmtiles"],
        dry_run=dry_run,
        progress_label="PMTiles merge",
    )


def write_manifest(
    *,
    manifest_path: Path,
    args: argparse.Namespace,
    paths: dict[str, Path],
    layer_counts: dict[str, int] | None,
) -> None:
    manifest = {
        "dataset_name": args.dataset_name,
        "created_at": datetime.now(UTC).isoformat(),
        "source_file": str(args.input.resolve()),
        "command": args.command,
        "docker_images": {
            "osmium": args.docker_osmium_image,
            "tippecanoe": args.docker_tippecanoe_image,
            "pmtiles": args.docker_pmtiles_image,
        },
        "outputs": {key: str(path.resolve()) for key, path in paths.items()},
        "tile_profile": args.tile_profile,
        "selected_layers": list(parse_selected_layers(args.layers)),
        "layers": [
            {
                "name": layer.name,
                "description": layer.description,
                "filter_file": str(layer.filter_file.resolve()),
                "feature_count": None if layer_counts is None else layer_counts.get(layer.name, 0),
            }
            for layer in LAYERS
        ],
        "notes": [
            "Tippecanoe produces MBTiles first; PMTiles is generated in a second conversion step.",
            "Layer matching is intentionally conservative for the first pass and can be widened by editing scripts/osm_filters/*.txt.",
        ],
    }
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def main() -> int:
    args = parse_args()
    repo_root = REPO_ROOT
    input_file = args.input.resolve()
    output_dir = args.output_dir.resolve()
    selected_layers = parse_selected_layers(args.layers)

    ensure_file(input_file, "Input OSM file")
    paths = prepare_paths(output_dir, args.dataset_name)

    layer_counts: dict[str, int] | None = None

    try:
        if args.command in {"build", "filter"}:
            log("Starting OSM tag filtering")
            build_filter_stage(
                input_file=input_file,
                output_file=paths["filtered_pbf"],
                output_dir=output_dir,
                repo_root=repo_root,
                osmium_image=args.docker_osmium_image,
                force=args.force,
                dry_run=args.dry_run,
            )

        if args.command in {"build", "export"}:
            if args.command == "export":
                ensure_file(paths["filtered_pbf"], "Filtered OSM file")
            log("Starting GeoJSONSeq export")
            layer_counts = build_export_stage(
                filtered_file=paths["filtered_pbf"],
                all_features_file=paths["all_features"],
                output_paths=paths,
                repo_root=repo_root,
                osmium_image=args.docker_osmium_image,
                force=args.force,
                dry_run=args.dry_run,
            )
            if layer_counts is not None:
                log(f"Layer counts after split: {json.dumps(layer_counts)}")

        if args.command in {"build", "tile"}:
            if args.command == "tile" and layer_counts is None:
                layer_counts = {
                    layer_name: 0
                    for layer_name, _ in iter_existing_layer_files(
                        filter_layer_paths(
                            {
                            "routes": paths["roads"],
                            "villages": paths["villages"],
                            "water": paths["water"],
                            "health": paths["health"],
                            },
                            selected_layers,
                        )
                    )
                }
            log("Starting tile generation")
            build_tile_stage(
                repo_root=repo_root,
                paths=paths,
                dataset_name=args.dataset_name,
                tippecanoe_image=args.docker_tippecanoe_image,
                pmtiles_image=args.docker_pmtiles_image,
                minimum_zoom=args.tippecanoe_minimum_zoom,
                maximum_zoom=args.tippecanoe_maximum_zoom,
                tile_profile_name=args.tile_profile,
                selected_layers=selected_layers,
                force=args.force,
                verbose=args.verbose,
                dry_run=args.dry_run,
            )

        write_manifest(
            manifest_path=paths["manifest"],
            args=args,
            paths=paths,
            layer_counts=layer_counts,
        )
        log(f"Manifest written to {paths['manifest']}")
        return 0
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
