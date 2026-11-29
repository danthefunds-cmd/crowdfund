#!/usr/bin/env bash
# Creates the "crowdfund" MySQL database and a dedicated "crowdfund" user.
# The user's password is read from a private temp file, so it never appears
# on screen or in this script.
set -euo pipefail

PASS_FILE="${1:-/tmp/claude-1000/-home-daniel-crowdfund/af98ecc9-6bfb-4860-9217-e6aa16a29e0c/scratchpad/dbpass}"

if [[ ! -s "$PASS_FILE" ]]; then
  echo "Password file not found or empty: $PASS_FILE" >&2
  exit 1
fi

DB_PASS="$(cat "$PASS_FILE")"

mysql -u root -p <<SQL
CREATE DATABASE IF NOT EXISTS crowdfund CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'crowdfund'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON crowdfund.* TO 'crowdfund'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "Database 'crowdfund' and user 'crowdfund'@'localhost' are ready."
