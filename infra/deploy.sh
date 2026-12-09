#!/usr/bin/env bash
# Használat a szerveren: ./deploy.sh staging|prod <image-tag>
# Átállítja a környezet image-címkéjét, újraindítja az API-t, és ha 60 mp alatt nem lesz egészséges,
# visszaáll az előző címkére.
set -euo pipefail
cd "$(dirname "$0")"

env="$1" tag="$2"
case "$env" in
  staging) var=STAGING_TAG ;;
  prod) var=PROD_TAG ;;
  *) echo "Ismeretlen környezet: $env" >&2; exit 2 ;;
esac
service="api-$env"
previous=$(grep "^$var=" .env | cut -d= -f2)

set_tag() { sed -i "s/^$var=.*/$var=$1/" .env; }
start() { docker compose pull "$service" && docker compose up -d --wait --wait-timeout 60 "$service"; }

set_tag "$tag"
if start; then
  echo "$service: $tag fut."
else
  echo "$service: a(z) $tag nem lett egészséges, visszaállás: $previous" >&2
  set_tag "$previous"
  start
  exit 1
fi
