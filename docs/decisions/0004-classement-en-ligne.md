# 0004 — Classement en ligne : un service hors du jeu statique

- **Date :** 2026-12-01
- **Statut :** acceptée (chantier B-27)
- **Décidée par :** le créateur (vrai classement en ligne, hébergé sur son Raspberry Pi, exception à consigner ici) ; modalités techniques déléguées, provisoires.

## Contexte

La contrainte « pas de backend, base distante ni compte » (`AGENTS.md`, ARCHITECTURE §1) garde le jeu simple, gratuit à héberger et jouable hors ligne. La fin choisie (B-22) permet le speedrun : le créateur veut un vrai classement en ligne, au nombre de trimestres pour atteindre l’objectif, par catégorie (objectif, origine, terrain), sans compte ni donnée personnelle, sur son Raspberry Pi déjà allumé en permanence (domaine `bencorb.com` chez Cloudflare).

## Décision

- **Exception limitée au classement.** Le jeu reste un site statique (GitHub Pages), jouable sans le service ; aucune partie, sauvegarde ni règle n’en dépend. Rien d’autre ne passe par ce service.
- **Service séparé** (`server/`) : Node 26 et SQLite intégré (`node:sqlite`), sans dépendance de plus que celles du jeu ; projet Docker Compose isolé sur `rpi-prod1`, exposé sur `classement.bencorb.com` par un tunnel Cloudflare en conteneur, sans port ouvert. Pas sur `rpi-prod2`.
- **Anti-triche par rejeu.** Le jeu envoie la graine, le profil de départ et la liste de ses commandes (journal de rejeu, B-27) ; le service rejoue la partie avec le même moteur et calcule lui-même le score. Il refuse un envoi d’une autre version des règles ou du catalogue : le service et le site se déploient ensemble.
- **Pseudonyme seul.** Ni compte, ni e-mail, ni nom du personnage (retiré de l’envoi) ; l’adresse IP ne sert qu’à la limite de débit, en mémoire, jamais enregistrée.
- **Un classement par version mineure** du jeu (0.2, 0.3…) ; les anciens restent en base, consultables par l’API.

## Conséquences

- Le jeu garde son moteur pur : le rejeu (`engine/replay.ts`) et le journal (`GameState.replay`) sont du moteur ordinaire ; l’appel réseau vit dans `app/leaderboard-client.ts`, seule frontière concernée.
- Chaque déploiement du site qui change les règles ou le catalogue impose de redéployer le service à la même révision ; sinon les envois sont refusés avec un message (« rechargez la page »), sans autre effet.
- L’exploitation suit les règles de l’infrastructure du créateur (sauvegarde validée hors du Pi avant tout changement, déploiement depuis son Mac, aucun `down -v` ni `prune`) : `server/README.md`.
- Si le Pi est éteint ou le service injoignable, le bilan et l’accueil le disent ; tout le reste fonctionne.
