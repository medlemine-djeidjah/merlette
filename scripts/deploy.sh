#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f docker-compose.yml -f docker-compose.https.yml)
command -v python3 >/dev/null
"${compose[@]}" config --quiet
"${compose[@]}" pull caddy
"${compose[@]}" up -d --build --wait --wait-timeout 240 --remove-orphans

site_address=$("${compose[@]}" exec -T caddy printenv SITE_ADDRESS | tr -d '\r')
# Check the certificate and proxy, not just container health. Never ignore TLS errors.
curl --fail --silent --show-error --retry 12 --retry-all-errors --retry-delay 5 \
  --connect-timeout 5 --max-time 10 "https://${site_address}/api/health"
curl --fail --silent --show-error --head "https://${site_address}/"

# Once per database. The script makes a private backup and inserts only demo records.
python3 scripts/seed_demo.py
"${compose[@]}" ps
