#!/bin/sh
# Runs the mysql client inside the `db` container as the app user.
#   ./db/mysql.sh study_spots                  interactive shell
#   ./db/mysql.sh < db/schema.sql              run a file
cd "$(dirname "$0")/.." || exit 1
[ -t 0 ] && tty="" || tty="-T"
exec docker compose exec $tty db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -u "$MYSQL_USER" "$@"' mysql "$@"
