#!/usr/bin/env bash
set -euo pipefail

# One-command safe deployment script for Ubuntu 22.04 + PM2
APP_DIR="${APP_DIR:-/var/www/cyber-event}"
DATA_DIR="${DATA_DIR:-/var/lib/cyber-event}"
PM2_APP="${PM2_APP:-cyber-event}"
BRANCH="${BRANCH:-main}"

mkdir -p "$DATA_DIR"

cd "$APP_DIR"
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

# Keep /data symlinked to the persistent directory outside the Git repository
if [ ! -L "$APP_DIR/data" ]; then
  if [ -d "$APP_DIR/data" ]; then
    cp -an "$APP_DIR/data/." "$DATA_DIR/" || true
    rm -rf "$APP_DIR/data"
  fi
  ln -s "$DATA_DIR" "$APP_DIR/data"
fi

npm install --no-audit --no-fund
npm run build
pm2 restart "$PM2_APP" --update-env
pm2 save

echo "Deployment complete. Persistent data directory: $DATA_DIR"
