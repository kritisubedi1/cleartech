#!/bin/sh
# Restores a backup made by backup-db.sh.
#   ./scripts/restore-db.sh --test backups/<file>.dump   restore into a throwaway copy and show row counts
#   ./scripts/restore-db.sh backups/<file>.dump          replace the real database (asks first)
set -eu
PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
cd "$(dirname "$0")/.."

mode=real
if [ "${1:-}" = "--test" ]; then
  mode=test
  shift
fi
file="${1:-}"
if [ ! -f "$file" ]; then
  echo "Usage: $0 [--test] backups/<file>.dump"
  exit 1
fi

counts="select (select count(*) from users) as users, (select count(*) from interview_sessions) as sessions, (select count(*) from answers) as answers, (select count(*) from transcripts) as transcripts, (select count(*) from human_grades) as human_grades"

if [ "$mode" = test ]; then
  db=cleartech_restore_test
  docker compose exec -T db sh -c "dropdb -U \"\$POSTGRES_USER\" --if-exists $db && createdb -U \"\$POSTGRES_USER\" $db"
  docker compose exec -T db sh -c "pg_restore -U \"\$POSTGRES_USER\" -d $db --no-owner" < "$file"
  echo "Restored copy:"
  docker compose exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d $db -c \"$counts\""
  echo "Live database:"
  docker compose exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -c \"$counts\""
  docker compose exec -T db sh -c "dropdb -U \"\$POSTGRES_USER\" $db"
  echo "Test restore worked. The copy has been removed; the live database was not touched."
  exit 0
fi

printf 'This replaces ALL data in the ClearTech database with %s.\nType "restore" to continue: ' "$file"
read -r answer
if [ "$answer" != "restore" ]; then
  echo "Cancelled."
  exit 1
fi
docker compose stop api
status=0
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < "$file" || status=$?
# start the API again even if pg_restore printed warnings
docker compose --profile full start api
if [ "$status" -ne 0 ]; then
  echo "pg_restore finished with warnings (exit $status). Read the messages above, then run: npm run smoke"
  exit "$status"
fi
echo "Restored. Check it with: npm run smoke"
