#!/bin/bash
# Met à jour l'API et le panel depuis GitHub, puis redémarre PM2.
# Ne touche pas à DATA_DIR. Le client Electron n'est pas installé ici.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

LOCK="/var/lock/lazycity-update.lock"
mkdir -p "$(dirname "$LOCK")"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "Mise à jour déjà en cours."
  exit 0
fi

git fetch origin main
LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse origin/main)"

if [ "$LOCAL" = "$REMOTE" ]; then
  echo "Déjà à jour ($(git rev-parse --short HEAD))."
  exit 0
fi

echo "Mise à jour $LOCAL -> $REMOTE"
git pull --ff-only origin main

(cd "$ROOT/shared" && npm install && npm run build)
(cd "$ROOT/server" && npm install)
(cd "$ROOT/web" && npm install)
(cd "$ROOT" && npm run build)

cd "$ROOT/server"
pm2 restart lazycity

echo
curl -fsS --max-time 8 http://127.0.0.1:3001/api/health || true
echo
echo "Mise à jour terminée."
