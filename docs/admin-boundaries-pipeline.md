# Africa Admin Boundaries Pipeline

This pipeline prepares a dedicated Africa-only admin boundaries tileset from `world_geoboundaries.geojson`.

It keeps only:

- `ADM0`
- `ADM1`
- `ADM2`

And only for African ISO3 groups.

## Why A Separate Tileset

The admin layer serves a different job than the operational OSM layer:

- OSM PMTiles = routes, villages, water, health
- Admin PMTiles = country, province, district context

Keeping them separate makes it easier to:

- load boundaries very lightly
- keep the admin layer mostly transparent by default
- attach field records to `country / ADM1 / ADM2`
- prepare later region-based offline packs

## Outputs

The script writes everything under `admin-build/` by default:

- `admin-build/extracted/africa-admin.geojsonseq`
- `admin-build/extracted/adm0.geojsonseq`
- `admin-build/extracted/adm1.geojsonseq`
- `admin-build/extracted/adm2.geojsonseq`
- `admin-build/tiles/africa-admin.mbtiles`
- `admin-build/tiles/africa-admin.pmtiles`
- `admin-build/manifests/africa-admin.lookup.json`
- `admin-build/manifests/africa-admin.manifest.json`

## Usage

Preview only:

```powershell
python scripts/admin_boundaries_pipeline.py build --dry-run
```

Run the full Africa admin pipeline:

```powershell
python scripts/admin_boundaries_pipeline.py build --dataset-name africa-admin
```

Run extraction only:

```powershell
python scripts/admin_boundaries_pipeline.py extract --dataset-name africa-admin
```

Run tile generation only:

```powershell
python scripts/admin_boundaries_pipeline.py tile --dataset-name africa-admin
```

Overwrite existing outputs:

```powershell
python scripts/admin_boundaries_pipeline.py build --dataset-name africa-admin --force
```

## Layer Strategy

- `adm0`: broad country context, low zooms
- `adm1`: regional context, medium zooms
- `adm2`: district/commune context, higher zooms

The script rewrites properties into a leaner schema:

- `shapeId`
- `name`
- `iso3`
- `shapeType`
- `adminLevel`

## Intended App Usage Later

- mostly transparent admin polygons
- subtle outlines by zoom level
- highlight on selection
- reverse attach of collected records to country / region / district
- future “download by admin area” workflow
