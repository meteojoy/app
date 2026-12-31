#!/usr/bin/env bash
# Használat a szerveren: ./deploy.sh staging|prod <image-tag>
# Átállítja a környezet image-címkéjét, újraindítja az API-t, és ha 60 mp alatt nem lesz egészséges,
# visszaáll az előző címkére.
# Közben a Postgres és a Caddy javítókiadásait is behozza (a főverziót a compose.yml rögzíti): előbb a
# staging adatbázisa kapja meg, a közös Caddy és az éles adatbázis csak az éles deploynál.
set -euo pipefail
cd "$(dirname "$0")"

env="$1" tag="$2"
case "$env" in
  staging) var=STAGING_TAG base=(db-staging) ;;
  prod) var=PROD_TAG base=(db-prod caddy) ;;
  *) echo "Unknown environment: $env" >&2; exit 2 ;;
esac
service="api-$env"
previous=$(grep "^$var=" .env | cut -d= -f2)

set_tag() { sed -i "s/^$var=.*/$var=$1/" .env; }
start() {
  docker compose pull "$service" || return
  # ha a Docker Hub épp nem elérhető, a kiadás a meglévő image-ekkel is kimegy
  docker compose pull "${base[@]}" || echo "${base[*]}: images not refreshed" >&2
  docker compose up -d --wait --wait-timeout 60 "${base[@]}" "$service"
}

set_tag "$tag"
if start; then
  echo "$service: running $tag"
  # minden main push egy új image; a futókat nem törli, a régebbi címkék a GHCR-ről visszatölthetők
  docker image prune --all --force --filter until=72h || true
else
  echo "$service: $tag did not become healthy, rolling back to $previous" >&2
  set_tag "$previous"
  start
  exit 1
fi
