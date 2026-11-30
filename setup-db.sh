#!/usr/bin/env bash
# Creates the "crowdfund" MySQL database and a dedicated "crowdfund" user that can
# use only that database. Asks for the new user's password (not shown on screen).
#
#   bash setup-db.sh          (uses sudo mysql, so asks for your sudo password once)
#
# Put the same password in crowdfund-api/.env as DB_PASSWORD.
set -euo pipefail

read -r -s -p "New password for MySQL user 'crowdfund': " DB_PASS; echo
read -r -s -p "Type it again: " DB_PASS2; echo
if [[ -z "$DB_PASS" || "$DB_PASS" != "$DB_PASS2" ]]; then
  echo "The passwords are empty or don't match." >&2
  exit 1
fi
if [[ "$DB_PASS" == *"'"* || "$DB_PASS" == *"\\"* ]]; then
  echo "Please use a password without ' or \\ characters." >&2
  exit 1
fi

sudo mysql <<SQL
CREATE DATABASE IF NOT EXISTS crowdfund CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'crowdfund'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON crowdfund.* TO 'crowdfund'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "Database 'crowdfund' and user 'crowdfund'@'localhost' are ready."
echo "Next: set DB_PASSWORD in crowdfund-api/.env, then run: php artisan migrate"
