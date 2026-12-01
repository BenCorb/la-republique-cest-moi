# Bilan, carnet des carrières et partage

> Fiche de fonctionnalité — état au tag `v1.0.0`, plus défis et classement en ligne (B-27, 1er décembre 2026). **Statut beta : à auditer (B-27 fait).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

La fin d’une vie politique : nécrologie, distinctions fondées sur l’historique, moments marquants, carnet des carrières passées, seed rejouable et export d’un retour. Depuis B-27 : record publié au classement en ligne et défi entre amis.

## Références

- GDD : §12 (fin de partie et rejouabilité)
- DESIGN : §6 (bilan de fin de carrière)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 nonies (bilan)
  - ARCHITECTURE §8.4 unquadragesies (carnet des carrières)
  - ARCHITECTURE §8.4 duoquadragesies (partage entre amis)

- Décision : [0004](../decisions/0004-classement-en-ligne.md) (classement en ligne, exception « backend »)

## Code

- Moteur (`src/lib/game/engine/`) : `legacy.ts`
- Contenu (`src/lib/game/content/data/`) : `epitaphs.json`
- Projection (`src/lib/game/app/`, module `view/legacy.ts`) : `LogbookEntry`, bilan dans `PlayerView`
- Interface (`src/lib/components/`) : `events/CareerEnd.svelte`, `shell/LogbookCard.svelte`, `app/logbook.ts`
- Tests (`tests/`) : `unit/legacy.test.ts`, `unit/logbook.test.ts`
- Défis et classement (B-27) : moteur `engine/replay.ts` (rejeu), `GameState.replay` (`engine/state.ts`, `engine/turn.ts`), schéma `persistence/replay-schema.ts` ; partie commune `leaderboard/index.ts` (score, codes de défi, pseudonymes, format d’envoi) ; client `app/leaderboard-client.ts`, `app/browser.ts` (lien, presse-papiers, pseudonyme) ; interface `events/RecordPanel.svelte`, `shell/LeaderboardPanel.svelte`, `shell/CreationScreen.svelte` (défi verrouillé), `shell/HomeScreen.svelte` (onglet Classement) ; service `server/` (voir [server/README.md](../../server/README.md)) ; tests `unit/replay.test.ts`, `unit/leaderboard.test.ts`, `e2e/leaderboard.e2e.ts`

## État V1

- Carnet affiché sans bonus ni méta-progression, dans ce navigateur.

## Règles en vigueur

_Bilan et carnet : à condenser lors de l’audit, à partir du code et des sections d’archive ci-dessus._

### Défis et classement (B-27)

- **Journal de rejeu** : chaque partie garde sa configuration de départ et ses commandes réussies (`GameState.replay`) ; `replayGame` les rejoue par les mêmes transitions et redonne exactement le même état (même version des règles et du catalogue).
- **Deux suites de tirages** : le monde (indicateurs, forces des partis, directions, présidentielle) tire sur une suite dérivée du trimestre (`<graine>#world-<trimestre>`), comme les tendances, vagues et crises ; la suite du joueur (`GameState.rng`) n’est ni lue ni avancée par le monde. Deux joueurs de la même graine traversent la même conjoncture ; seule leur influence sur les partis (locomotive, thèmes) les sépare. Les événements ordinaires restent sur la suite du joueur.
- **Record** : une partie dont l’objectif de carrière est atteint a un record, le nombre de trimestres pour l’atteindre (même compte que le bilan). L’objectif « Les mains propres », jugé en fin de carrière, ne se classe pas. Le bilan affiche « Objectif en N trimestres », « Publier mon record » et « Défier un ami ».
- **Publication** : pseudonyme de 3 à 24 caractères (lettres, chiffres, espaces, tirets, points, apostrophes), retenu dans ce navigateur. L’envoi contient le pseudonyme, les versions (jeu, règles, catalogue) et le journal de rejeu jusqu’à l’objectif atteint, sans prénom ni nom du personnage (l’accord reste). Le service rejoue, calcule le score, le classe et rend le rang dans l’objectif.
- **Classement** : par version mineure du jeu, par objectif, filtrable par origine et par terrain ; meilleur record de chaque pseudonyme (casse, accents et signes ignorés), puis antériorité. Onglet « Classement » de l’accueil, chargé à l’ouverture. Mini-classement d’un défi par son code.
- **Défi** : code `<graine>-<7 caractères>` (version majeure et mineure, origine, terrain, région, objectif, situation de départ, en rangs du catalogue de cette version, base 36), partagé par un lien `?defi=…`. Le lien ouvre la création verrouillée sur ce profil ; seuls le nom et l’accord restent libres. Un code d’une autre version mineure est refusé avec un message à l’accueil.
- **Service injoignable** : délai de 10 s par appel, message « Le classement est injoignable pour le moment… » ; rien d’autre ne change.

## Décisions provisoires à confirmer

_Bilan et carnet : à relever lors de l’audit._

- Classement B-27 (décision déléguée, provisoire) : score = trimestres seuls, sans départage autre que l’antériorité ; publication au bilan seulement (une carrière continuée après l’objectif publie à sa fin) ; un objectif « libre » ou « mains propres » ne se classe pas ; 50 lignes affichées ; nom du personnage jamais envoyé ; suite du monde limitée à `resolveWorld` (les événements ordinaires du monde restent sur la suite du joueur) ; limites du service : 5 envois par adresse et par quart d’heure, 60 lectures par minute, 12 envois en file, rejeu de 2 minutes au plus.

## Limites connues

- Un classement ne vaut que pour la révision déployée : un déploiement du site qui change règles ou catalogue doit être suivi du redéploiement du service (sinon refus « rechargez la page »).
- Rien n’empêche de chercher une bonne graine avant de jouer : c’est assumé pour le speedrun ; le rejeu empêche seulement un score fabriqué.

## Chantier beta

- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
