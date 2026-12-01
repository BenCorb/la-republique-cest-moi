# Service du classement en ligne (B-27)

Petit service Node 26 + SQLite qui reçoit les records du jeu, **rejoue chaque partie avec le moteur du jeu** pour en calculer le score, et publie les classements. Le jeu reste un site statique : sans ce service, il fonctionne normalement ([décision 0004](../docs/decisions/0004-classement-en-ligne.md)).

- Code : `server/src/` (API `node:http`, base `node:sqlite`, rejeu dans un `Worker` à mémoire bornée). Aucune dépendance de plus que le jeu (zod).
- Tests : `tests/unit/leaderboard.test.ts` (lancés par `npm test`, donc par la CI).
- Hébergement prévu : `rpi-prod1`, dossier `/home/pi/classement`, projet Compose `classement`, sous-domaine `classement.bencorb.com` par un tunnel Cloudflare en conteneur. **Aucun port publié sur l’hôte.** Jamais sur `rpi-prod2`.

## API

| Méthode | Chemin                                                               | Rôle                                                                                                              |
| ------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| GET     | `/api/health`                                                        | Versions attendues (jeu, règles, catalogue) et longueur de la file                                                |
| GET     | `/api/leaderboard?ambition=&origin=&engagement=&challenge=&version=` | 50 premiers, meilleur record par pseudonyme ; version mineure courante par défaut                                 |
| POST    | `/api/records`                                                       | Envoi d’un record : 202 et un identifiant ; 409 si autre version, 429 si trop d’envois, 503 si la file est pleine |
| GET     | `/api/records/:id`                                                   | Statut : `queued`, `running`, `accepted` (rang, total), `rejected` (motif)                                        |

Garde-fous pour le Pi (~1 Go de mémoire) : un rejeu à la fois, 12 envois en file au plus, rejeu interrompu après 2 minutes, 5 envois par adresse et par quart d’heure, 60 lectures par minute, envoi de 2 Mo au plus. Mesuré sur PC : ~190 Mo de mémoire au pic, rejeu d’une carrière de 30 trimestres en ~50 ms (compter 10 à 20 fois plus sur un Pi 3).

Données gardées : pseudonyme, profil de départ, score, versions, date, rejeu compressé (pour un contrôle ultérieur). Pas d’adresse IP, pas de nom du personnage, pas de compte.

## Essai local

```sh
node server/src/main.ts            # écoute sur :8787, base dans data/classement.sqlite
LEADERBOARD_URL=http://localhost:8787 ALLOWED_ORIGINS=http://localhost:5173 npm run dev
```

Variables : `PORT`, `DATABASE_PATH`, `ALLOWED_ORIGINS` (virgules), `MAX_QUEUE`, `REPLAY_TIMEOUT_MS`, `REPLAY_MEMORY_MB`, `SUBMIT_BURST`, `SUBMIT_WINDOW_MS`, `READS_PER_MINUTE`, `TRUST_CLOUDFLARE` (`0` hors tunnel).

## Mise en ligne sur rpi-prod1

**Chaque étape qui touche le Pi, Cloudflare ou le DNS attend l’accord explicite de Ben.** Règles de l’infrastructure (dépôt `raspi-maintenance`) : sauvegarde validée hors du Pi avant tout changement, déploiement depuis le Mac avec `raspi-deploy`, jamais `docker compose down -v`, suppression de volume ni `docker system prune`.

### Première installation

1. **Vérifier la place** : `free -m`, `docker stats --no-stream`, `uname -m` (l’image `node:26-bookworm-slim` existe en `arm64` ; en `armv7l`, le signaler avant d’aller plus loin). Le service demande ~200 Mo, plafonnés à 320 Mo ; le tunnel 128 Mo au plus.
2. **Sauvegarder l’existant** selon `raspi-maintenance/docs/BACKUP_RESTORE.md` (Restock, Cinegacha), copie hors du Pi validée.
3. **Tunnel Cloudflare** (Zero Trust → Networks → Tunnels) : créer le tunnel `classement` (configuration distante), nom d’hôte public `classement.bencorb.com` → service `http://api:8787`. Copier le jeton.
4. **Sur le Pi** :
   ```sh
   git clone https://github.com/BenCorb/la-republique-cest-moi.git /home/pi/classement
   cd /home/pi/classement/server
   mkdir -p data/backups
   cp .env.example .env    # renseigner TUNNEL_TOKEN (et CLOUDFLARED_IMAGE comme Restock)
   chmod 600 .env
   docker compose build
   docker compose up -d
   ```
5. **Contrôles** : `docker compose ps` (deux conteneurs, `api` _healthy_), `docker compose logs --tail 20 api`, `curl -s https://classement.bencorb.com/api/health` (versions égales à celles du site), puis une publication réelle depuis le jeu.
6. **Inventaire** : ajouter l’application à `raspi-maintenance/docs/INVENTORY.md` (dossier, projet Compose, tunnel, sauvegarde).

### Mise à jour (à chaque déploiement du site)

Le service refuse les envois d’une autre version des règles ou du catalogue : il se redéploie **à la même révision** que le site GitHub Pages.

1. Sauvegarde : `server/scripts/backup.sh`, puis copie du fichier hors du Pi avec la révision Git (règle de l’infrastructure).
2. `git pull --ff-only`, puis `docker compose build api && docker compose up -d api` (dans `server/`).
3. Contrôles : `docker compose ps`, `/api/health` (nouvelles versions).

### Exploitation

```sh
cd /home/pi/classement/server
scripts/backup.sh                                          # copie cohérente dans data/backups/
docker compose exec api node server/src/admin.ts list 20   # derniers records
docker compose exec api node server/src/admin.ts hide 42   # masquer un record (pseudonyme injurieux…)
docker compose exec api node server/src/admin.ts show 42   # le rétablir
```

Restauration : arrêter `api` (`docker compose stop api`), remplacer `data/classement.sqlite` par la copie (et supprimer les fichiers `-wal`/`-shm` restants), relancer `docker compose up -d api`.
