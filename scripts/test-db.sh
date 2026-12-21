#!/usr/bin/env bash
# Always create an isolated local cluster. Never accept an external database URL.
set -eu
export PATH="$(pg_config --bindir):$PATH"
dir=$(mktemp -d /tmp/lumend.XXXXXXXX)
trap 'pg_ctl -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
unset PGHOSTADDR PGPORT PGSERVICE PGOPTIONS PGPASSWORD
export PGHOST="$dir" PGUSER=postgres PGDATABASE=postgres
initdb -D "$dir/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
pg_ctl -D "$dir/db" -l "$dir/log" -o "-k $dir -c listen_addresses=''" -w start >/dev/null
psql -X -v ON_ERROR_STOP=1 -f apps/worker/sql/001_index.sql >/dev/null
export LUMEND_TEST_SOCKET=$dir
"$@"
