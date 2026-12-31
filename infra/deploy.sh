#!/usr/bin/env bash
# Használat a szerveren: ./deploy.sh staging|prod <image-tag>
# Átállítja a környezet image-címkéjét, újraindítja az API-t, és ha az image nem tölthető le, vagy az API
# 60 mp alatt nem lesz egészséges, visszaáll az előző címkére.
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
# A GHCR a friss image egyes részeit néha csak a feltöltés után egy perccel adja ki („not found”).
pull() {
  for wait in 10 20 40 80; do
    docker compose pull "$service" && return
    echo "$service: image not available yet, next try in ${wait}s" >&2
    sleep "$wait"
  done
  docker compose pull "$service"
}
start() {
  # ha a Docker Hub épp nem elérhető, a kiadás a meglévő image-ekkel is kimegy
  docker compose pull "${base[@]}" || echo "${base[*]}: images not refreshed" >&2
  docker compose up -d --wait --wait-timeout 60 "${base[@]}" "$service"
}

# A Caddy csak induláskor olvassa a Caddyfile-t. A lenyomata a konténer címkéje (compose.yml), így az
# éles deploy pontosan akkor cseréli a konténert, ha a fájl változott. Hibás fájllal el sem kezdi.
CADDYFILE_HASH=$(sha256sum Caddyfile | cut -c1-16)
export CADDYFILE_HASH
if [[ $env == prod ]]; then
  docker compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile < /dev/null
fi

set_tag "$tag"
if pull && start; then
  echo "$service: running $tag"
  # minden main push egy új image; a futókat nem törli, a régebbi címkék a GHCR-ről visszatölthetők
  docker image prune --all --force --filter until=72h || true
else
  echo "$service: $tag did not start, rolling back to $previous" >&2
  set_tag "$previous"
  # letöltés nélkül: az előző image a gépen van, a visszaállás nem múlhat a GHCR-en
  start
  exit 1
fi
