#!/bin/sh
# Copie cohérente de la base du classement (B-27), à lancer sur le Pi depuis la
# racine du dépôt cloné. La copie est écrite dans server/data/backups/ ; la règle de
# l'infrastructure veut ensuite une copie hors du Pi (voir server/README.md).
set -eu
cd "$(dirname "$0")/.."
stamp="$(date -u +%Y%m%d-%H%M%S)"
revision="$(git rev-parse --short HEAD 2>/dev/null || echo inconnue)"
target="/data/backups/classement-${stamp}-${revision}.sqlite"
docker compose exec -T api node server/src/admin.ts backup "$target"
echo "server/data/backups/classement-${stamp}-${revision}.sqlite"
