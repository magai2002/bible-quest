#!/usr/bin/env bash
# Download the public-domain source data into vendor/.
#  - World English Bible (Protestant edition, verse-per-line) from eBible.org
#  - Natural Earth GeoJSON (only needed to regenerate data/map.json)
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p vendor/web vendor/ne
if [ ! -f vendor/web/engwebp_vpl.txt ]; then
  curl -sSL -o vendor/engwebp_vpl.zip https://ebible.org/Scriptures/engwebp_vpl.zip
  unzip -o -q vendor/engwebp_vpl.zip engwebp_vpl.txt -d vendor/web
  rm vendor/engwebp_vpl.zip
fi
if [ "${1:-}" = "--map" ]; then
  B=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
  for f in ne_10m_land ne_10m_rivers_lake_centerlines ne_10m_lakes ne_50m_admin_0_countries; do
    [ -f vendor/ne/$f.geojson ] || curl -sSL -o vendor/ne/$f.geojson $B/$f.geojson
  done
fi
echo "sources ready"
