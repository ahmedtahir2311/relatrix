#!/bin/sh
# Prints fresh values for the API's secret settings, ready to paste into
# apps/api/.env. Nothing is written to disk.
#
#   pnpm secrets:gen
#
# JWT_SECRET signs access and refresh tokens (32+ characters).
# ENCRYPTION_KEY encrypts saved database passwords (AES-256-GCM, 64 hex
# characters). Changing it makes every saved connection password unreadable,
# so set it once per environment and keep it.
set -eu

if command -v openssl >/dev/null 2>&1; then
  jwt=$(openssl rand -base64 48 | tr -d '\n')
  key=$(openssl rand -hex 32)
else
  jwt=$(node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64'))")
  key=$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")
fi

echo "JWT_SECRET=$jwt"
echo "ENCRYPTION_KEY=$key"
