#!/usr/bin/env bash
# Az éles adatbázis visszaállítása egy mentésből (backup.sh), a szerveren: ./restore.sh FILE
# A lépések és a mentés letöltése: docs/runbooks/visszaallitas.md
#
# A mostani adatbázis nem vész el: átnevezve megmarad, és ha a visszaállítás hibázik, az lép vissza.
# Üres adatbázisba tölt, ezért a mentés lehet a futó API sémájánál régebbi: az API induláskor migrál.
set -euo pipefail
dump=$(realpath "$1")
cd "$(dirname "$0")"

db() { docker compose exec -T db-prod "$@"; }
sql() { db psql -U meteojoy -d postgres -v ON_ERROR_STOP=1 -qc "$1" < /dev/null; }

# előbb a fájl: rossz mentésnél az éleshez hozzá sem nyúl
db pg_restore --list < "$dump" | grep -c 'TABLE DATA public user ' > /dev/null

old="meteojoy_before_$(date -u +%Y%m%d%H%M%S)"
renamed=
# bármelyik lépés akad el, a régi adatbázis lép vissza, és az API nem marad leállítva
undo() {
  echo "Restore failed, going back to the previous database" >&2
  if [[ -n "$renamed" ]]; then
    sql "DROP DATABASE IF EXISTS meteojoy"
    sql "ALTER DATABASE $old RENAME TO meteojoy"
  fi
  docker compose up -d --wait --wait-timeout 60 api-prod
}
trap undo EXIT

docker compose stop api-prod
# egy nyitva felejtett psql vagy a futó napi mentés mellett az átnevezés nem menne
sql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'meteojoy'" > /dev/null
sql "ALTER DATABASE meteojoy RENAME TO $old"
renamed=1
sql "CREATE DATABASE meteojoy"
db pg_restore -U meteojoy -d meteojoy --single-transaction --exit-on-error < "$dump"
trap - EXIT
docker compose up -d --wait --wait-timeout 60 api-prod
echo "Restored. The previous database is kept as $old; now import the place list."
