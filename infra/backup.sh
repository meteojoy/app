#!/usr/bin/env bash
# Napi mentés az éles adatbázisról az R2-be; a szerveren a meteojoy-backup.timer futtatja, kézzel:
# ./backup.sh. A helykereső táblái (place*) csak a szerkezetükkel kerülnek bele, mert a helylista
# bármikor újra importálható. A 30 napnál régebbi mentéseket a bucket lifecycle-szabálya törli.
#
# Visszaállítás (utána helylista-import):
#   docker compose exec -T db-prod pg_restore -U meteojoy -d meteojoy --clean --if-exists < FILE
set -euo pipefail
cd "$(dirname "$0")"
umask 077

# a .env Compose-formátumú, ezért nem futtatható shellként (pl. MAIL_FROM=Név <cím>)
value() { sed -n "s/^$1=//p" .env; }
url=$(value BACKUP_URL) key=$(value BACKUP_ACCESS_KEY_ID) secret=$(value BACKUP_SECRET_ACCESS_KEY)
if [[ -z "$url" || -z "$key" || -z "$secret" ]]; then
  echo "Backup is not configured: set BACKUP_URL, BACKUP_ACCESS_KEY_ID and BACKUP_SECRET_ACCESS_KEY in .env" >&2
  exit 1
fi

dump=$(mktemp)
trap 'rm -f "$dump"' EXIT
docker compose exec -T db-prod pg_dump -U meteojoy -Fc --exclude-table-data='place*' meteojoy > "$dump"
# csak olvasható és a felhasználókat is tartalmazó mentés megy fel
docker compose exec -T db-prod pg_restore --list < "$dump" | grep -c 'TABLE DATA public user ' > /dev/null

name="prod/$(date -u +%Y-%m-%dT%H%M%SZ).dump"
# a kulcs a szabványos bemeneten megy, hogy a folyamatlistában ne látszódjon
curl --config - --fail --silent --show-error --retry 3 --max-time 600 \
  --aws-sigv4 'aws:amz:auto:s3' --header "x-amz-content-sha256: $(sha256sum < "$dump" | cut -d' ' -f1)" \
  --upload-file "$dump" "${url%/}/$name" <<< "user = \"$key:$secret\""
echo "Uploaded $name ($(stat -c %s "$dump") bytes)"

# healthchecks.io: ha a napi jelzés elmarad, e-mailt küld
ping=$(value BACKUP_PING_URL)
if [[ -n "$ping" ]]; then
  curl --fail --silent --show-error --retry 3 --max-time 30 --output /dev/null "$ping"
fi
