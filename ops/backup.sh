#!/usr/bin/env bash
# Run off-host with libpq configuration for the session pooler. No secrets in arguments.
set -euo pipefail
umask 077
: "${PGHOST:?Set PGHOST}" "${PGDATABASE:?Set PGDATABASE}" "${PGUSER:?Set PGUSER}"
case "$PGHOST" in
  /tmp/lumend.*) test "$PGHOST" = "${LUMEND_TEST_SOCKET:-}" ;;
  *) test "${PGSSLMODE:-}" = verify-full || { echo 'Use verified TLS' >&2; exit 1; } ;;
esac
dest=${1:?Specify a new backup directory}
mkdir -m 700 "$dest"
pg_dump -Fc --schema=lumend --file="$dest/partial.dump"
pg_restore --list "$dest/partial.dump" >/dev/null
mv "$dest/partial.dump" "$dest/lumend.dump"
