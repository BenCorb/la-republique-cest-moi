# Service du classement en ligne (B-27). Contexte de build : la racine du dépôt
# (`docker compose -f server/compose.yaml build`), pour reprendre le moteur du jeu tel quel.
FROM node:26-bookworm-slim

ENV NODE_ENV=production \
	PORT=8787 \
	DATABASE_PATH=/data/classement.sqlite

WORKDIR /app

# Seule dépendance d'exécution : zod (validation des catalogues et des envois).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force

# Le moteur, les catalogues et le service : rien d'autre du jeu.
COPY src/lib/game ./src/lib/game
COPY server/src ./server/src

USER node
EXPOSE 8787
HEALTHCHECK --interval=60s --timeout=5s --start-period=30s --retries=3 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/src/main.ts"]
