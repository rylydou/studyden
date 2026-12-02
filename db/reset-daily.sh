#!/bin/sh
# Reloads db/schema.sql and db/seed.sql every day at RESET_AT (campus time), like `bun run db:reset`.
# The public deploy runs this as the `reset` service in compose.yaml.
while :; do
	now=$(date +%s)
	next=$(date -d "today $RESET_AT" +%s)
	[ "$next" -gt "$now" ] || next=$(date -d "tomorrow $RESET_AT" +%s)
	echo "Next reset: $(date -d "@$next")"
	sleep $((next - now))
	if cat /db/schema.sql /db/seed.sql | MYSQL_PWD="$MYSQL_PASSWORD" mysql -h db -u study_spots; then
		echo "Reset the database"
	else
		echo "Reset failed"
	fi
done
