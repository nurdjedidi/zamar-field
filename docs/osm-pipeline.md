# OSM Extraction Pipeline

This pipeline builds a field-operations tileset from a large `.osm.pbf` file without touching the app yet.

It extracts four thematic layers:

- `routes`
- `villages`
- `water`
- `health`

Then it produces:

1. a filtered `.osm.pbf`
2. a streamed `GeoJSONSeq` export
3. one `GeoJSONSeq` file per layer
4. one `MBTiles` archive via Tippecanoe
5. one final `PMTiles` archive via `pmtiles convert`

## Why There Is an MBTiles Step

Tippecanoe builds `MBTiles`, not `PMTiles`.
So the full chain is:

`OSM PBF -> filtered OSM PBF -> GeoJSONSeq layers -> MBTiles -> PMTiles`

That conversion step is the main missing piece people often forget when they say "generate PMTiles with Docker".

## Folder Layout

The script writes everything under `osm-build/` by default:

- `osm-build/filtered/`
- `osm-build/exported/`
- `osm-build/tiles/`
- `osm-build/manifests/`

## Layer Filters

Each thematic filter lives in `scripts/osm_filters/` so we can widen or tighten the extraction without rewriting the Python pipeline.

## Usage

Preview the commands only:

```powershell
python scripts/osm_pipeline.py build --dry-run
```

Run the full pipeline on the default Africa extract:

```powershell
python scripts/osm_pipeline.py build --input .\africa-260514.osm.pbf --dataset-name africa-ops
```

Run only one stage:

```powershell
python scripts/osm_pipeline.py filter --input .\africa-260514.osm.pbf --dataset-name africa-ops
python scripts/osm_pipeline.py export --dataset-name africa-ops
python scripts/osm_pipeline.py tile --dataset-name africa-ops
```

Tile only a subset of layers:

```powershell
python scripts/osm_pipeline.py tile --dataset-name africa-ops --layers villages,water,health
```

This is the fastest way to get a first operational PMTiles without waiting for routes.

Overwrite existing outputs:

```powershell
python scripts/osm_pipeline.py build --dataset-name africa-ops --force
```

## Docker Images Used

- Osmium: `iboates/osmium:latest`
- Tippecanoe: `morlov/tippecanoe:latest`
- PMTiles CLI: `protomaps/go-pmtiles:latest`

You can override each image via CLI flags if you want to pin or swap them later.

## First-Pass Scope

This first version is intentionally operational rather than exhaustive:

- roads are limited to logistical `highway=*` line features
- villages are place features
- water is limited to access points and related infrastructure tags
- health is limited to common health facility tags

## Likely Next Additions

Useful additions you may want after this first pass:

- admin boundaries for district or commune context
- schools and markets
- search index export for offline lookup
- per-country or per-province clipping
- a generalized low-zoom layer for continent-scale rendering
