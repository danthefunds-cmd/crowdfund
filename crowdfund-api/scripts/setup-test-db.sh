#!/usr/bin/env bash
# Creates the separate MySQL database the tests use (crowdfund_test). Your real
# database (DB_DATABASE in .env) is not touched.
#
#   bash scripts/setup-test-db.sh
#
# It logs in to MySQL with DB_HOST, DB_PORT, DB_USERNAME and DB_PASSWORD from .env
# (the password is passed to mysql privately and never printed). If that user may
# create databases (e.g. root), that's all it needs. If not, it falls back to
# `sudo mysql` to create the database and grant DB_USERNAME access to it only.
#
# The tests wipe and rebuild crowdfund_test every run, so never point it at real data.
set -euo pipefail
cd "$(dirname "$0")/.."

TEST_DB=crowdfund_test

env_value() {
  grep -E "^$1=" .env | tail -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/'
}

[[ -f .env ]] || { echo "No .env found. Copy .env.example to .env first." >&2; exit 1; }

DB_USER=$(env_value DB_USERNAME)
DB_HOST=$(env_value DB_HOST); DB_HOST=${DB_HOST:-127.0.0.1}
DB_PORT=$(env_value DB_PORT); DB_PORT=${DB_PORT:-3306}

if [[ ! "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]]; then
  echo "DB_USERNAME in .env is missing or has unexpected characters." >&2
  exit 1
fi

CREATE_SQL="CREATE DATABASE IF NOT EXISTS \`$TEST_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "Creating database '$TEST_DB' as MySQL user '$DB_USER' on $DB_HOST:$DB_PORT..."
if MYSQL_PWD="$(env_value DB_PASSWORD)" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -e "$CREATE_SQL" 2>/dev/null; then
  echo "Done. Run the tests with: php artisan test"
  exit 0
fi

# The app's user can't create databases: create it as the MySQL admin instead.
GRANT_HOST=localhost
[[ "$DB_HOST" == "127.0.0.1" || "$DB_HOST" == "localhost" ]] || GRANT_HOST="%"
echo "'$DB_USER' can't create databases (or can't log in). Using sudo mysql to create"
echo "'$TEST_DB' and give '$DB_USER'@'$GRANT_HOST' access to it (and only it)..."
sudo mysql <<SQL
$CREATE_SQL
GRANT ALL PRIVILEGES ON \`$TEST_DB\`.* TO '$DB_USER'@'$GRANT_HOST';
SQL
echo "Done. Run the tests with: php artisan test"
