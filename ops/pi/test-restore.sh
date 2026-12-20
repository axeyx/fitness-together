#!/bin/bash
# Mac only. Decrypt the initial empty production snapshot into an isolated, networkless database.
set -euo pipefail
umask 077
vault="$HOME/Library/Application Support/FitnessJournal/Recovery"
work=$(mktemp -d /tmp/move-restore.XXXXXXXX)
cleanup(){
  if [[ -n ${pid:-} ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT
openssl cms -decrypt -binary -inform DER -in "$vault/initial.cms" -inkey "$vault/key.pem" -recip "$vault/cert.pem" -out "$work/dump.gz"
gzip -t "$work/dump.gz"
mariadb-install-db --no-defaults --datadir="$work/data" --skip-test-db >"$work/setup.log"
mariadbd --no-defaults --datadir="$work/data" --skip-networking --socket="$work/db.sock" --pid-file="$work/db.pid" --log-error="$work/server.log" &
pid=$!
for i in {1..60}; do [[ -S "$work/db.sock" ]] && break; sleep 0.25; done
db=(mariadb --no-defaults --protocol=socket --socket="$work/db.sock" -N)
"${db[@]}" -e 'CREATE DATABASE restore_check CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
gzip -dc "$work/dump.gz" | "${db[@]}" restore_check
[[ $("${db[@]}" restore_check -e 'SELECT count(*) FROM migrations') == 13 ]]
for table in users activities personal_access_tokens content_reports; do
  [[ $("${db[@]}" restore_check -e "SELECT count(*) FROM $table") == 0 ]]
done
echo 'Initial snapshot restored in isolation. All migrations present, no users, activities, sessions or reports.'
