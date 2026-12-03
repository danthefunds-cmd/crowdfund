#!/usr/bin/env bash
# Checks that the tests can use their own MySQL database, crowdfund_test.
#
#   bash scripts/setup-test-db.sh
#
# No root, no sudo, and this script never reads or prints a password: it asks
# Laravel (which reads DB_* from .env itself) to connect to crowdfund_test as
# the app's own user (DB_USERNAME). If that fails, it prints the two SQL lines
# a MySQL admin must run once, e.g. in MySQL Workbench.
#
# The tests wipe and rebuild crowdfund_test every run, so never point it at real data.
set -euo pipefail
cd "$(dirname "$0")/.."

TEST_DB=crowdfund_test

[[ -f .env ]] || { echo "No .env found. Copy .env.example to .env first." >&2; exit 1; }

DB_USER=$(grep -E '^DB_USERNAME=' .env | tail -1 | cut -d= -f2- | tr -d '"'"'"' ')
if [[ ! "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]]; then
  echo "DB_USERNAME in .env is missing or has unexpected characters." >&2
  exit 1
fi

echo "Checking that MySQL user '$DB_USER' can use '$TEST_DB'..."
# Environment variables win over .env, so this connects to the test database only.
if DB_DATABASE="$TEST_DB" DB_URL= php artisan db:show --counts >/dev/null 2>&1; then
  echo "OK: '$DB_USER' can use '$TEST_DB'. Run the tests with: php artisan test"
  exit 0
fi

cat >&2 <<EOF
'$DB_USER' can't use '$TEST_DB' yet. Ask a MySQL admin to run this once
(for example in MySQL Workbench, logged in as root):

  CREATE DATABASE IF NOT EXISTS \`$TEST_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  GRANT ALL PRIVILEGES ON \`$TEST_DB\`.* TO '$DB_USER'@'localhost';

Then run this script again.
EOF
exit 1
