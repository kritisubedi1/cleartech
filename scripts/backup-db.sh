#!/bin/sh
# Backs up the ClearTech database to ./backups and keeps the newest 14.
# Run it by hand or once a day from cron (see docs/deployment.md).
#   ./scripts/backup-db.sh
set -eu
# cron has a very short PATH, so add the usual places docker lives on a Mac
PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
cd "$(dirname "$0")/.."

dir="${BACKUP_DIR:-backups}"
keep="${BACKUP_KEEP:-14}"
mkdir -p "$dir"
chmod 700 "$dir"

file="$dir/cleartech-$(date +%Y%m%d-%H%M%S).dump"
trap 'rm -f "$file.tmp"' EXIT
# pg_dump runs inside the db container, so nothing extra is needed on the laptop
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$file.tmp"
mv "$file.tmp" "$file"
chmod 600 "$file"
echo "$(date '+%Y-%m-%d %H:%M') backup saved: $file ($(du -h "$file" | cut -f1))"

# delete older backups, keep the newest $keep
ls -1t "$dir"/cleartech-*.dump | tail -n +"$((keep + 1))" | while read -r old; do
  rm -f "$old"
done
