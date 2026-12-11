#!/bin/bash
# Met à jour l'API et le panel depuis GitHub, puis redémarre PM2.
# Ne touche pas à /var/lib/lazycity/data. Le client Electron n'est pas installé ici.
# Usage : bash scripts/update-server.sh          (ne fait rien si déjà à jour)
#         bash scripts/update-server.sh --force  (recompile même sans nouveau commit)
set -euo pipefail

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${PATH:-}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

FORCE=0
if [ "${1:-}" = "--force" ]; then
  FORCE=1
fi

LOCK="/var/lock/lazycity-update.lock"
mkdir -p "$(dirname "$LOCK")"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "Mise à jour déjà en cours."
  exit 0
fi

echo "[$(date -Is)] Vérification de origin/main"
git fetch origin main
LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse origin/main)"

if [ "$LOCAL" = "$REMOTE" ] && [ "$FORCE" -eq 0 ]; then
  echo "Déjà à jour ($(git rev-parse --short HEAD))."
  exit 0
fi

if [ "$LOCAL" != "$REMOTE" ]; then
  echo "Mise à jour $(git rev-parse --short HEAD) -> $(git rev-parse --short origin/main)"
  git pull --ff-only origin main
else
  echo "Recompilation forcée ($(git rev-parse --short HEAD))."
fi

(cd "$ROOT/shared" && npm install)
(cd "$ROOT/server" && npm install)
(cd "$ROOT/web" && npm install)
(cd "$ROOT" && npm run build)

cd "$ROOT/server"
pm2 restart lazycity

echo
curl -fsS --max-time 8 http://127.0.0.1:3001/api/health || true
echo
echo "Mise à jour terminée."
