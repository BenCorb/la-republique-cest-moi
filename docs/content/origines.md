# Fiche de commande : contenu propre à une origine

Format des **événements, cartes d’agenda et offres d’emploi propres à une origine sociale** (B-13, D-10), étoffés par la vague de contenu B-16c. Le [guide commun](README.md) s’applique ; cette fiche précise le format et prime sur lui pour ce type. Règles du système : [fiche création et profil](../features/creation-et-profil.md). **Contenu sensible : le créateur relit toujours tout le lot** (guide §8).

## 1. Ce que porte une origine

Une origine (`profiles.json`, `origins[]`) donne des effets durables chiffrés (revenu de famille, biens, train de vie, bonus, lecture, plafond) et du contenu qui ne se présente qu’à elle :

| Origine | Événements (`events/origins.json`) | Cartes de rotation (`actions.json`) | Offres d’emploi |
| --- | --- | --- | --- |
| Milieu populaire | chaudière, fête des voisins, cagnotte de l’escalier, pot de départ | quartier de l’enfance, amicale des anciens de l’usine | magasinier, animateur de centre social |
| Classe moyenne | crédit du pavillon, dérogation scolaire, dimanche au lotissement | vide-grenier, dîner de promotion | cadre de mutuelle, conseiller bancaire |
| Grande bourgeoisie | conseil de famille, rallye des anciens, chemin du domaine, donation anticipée | déjeuner au cercle, domaine dans un magazine | banque familiale, consultant |
| Dynastie politique | vieux dossiers (et `family.dynasty_endorsement`), nom de la médiathèque, fidèles du parent | fidèles de la famille, tournée des marchés | cabinet d’avocats, fondation familiale |

Repères : au moins **trois événements, deux cartes de rotation et deux offres** par origine (`tests/unit/origins.test.ts`). État après B-16c (29 novembre 2026).

## 2. Ce qu’on écrit, ce qu’on n’écrit pas

- **La situation, pas le milieu.** Une origine se raconte par ce qu’elle met autour du joueur : la famille (`{parent}`), le voisinage, le réseau, les biens, l’héritage politique. La satire vise la contradiction entre ce cadre et la carrière (le discours au pot de départ, la barrière du domaine, la médiathèque au nom du parent), jamais un trait attribué au groupe (guide §4, interdits 2 et 3).
- **Chaque origine a ses tentations et ses coûts**, à barème comparable : ni misérabilisme ni privilège sans prix. Une tentation qui inscrit un fait (cagnotte en espèces, donation au-delà du plafond) suit la règle du guide §6 (fragment d’avertissement dans l’aperçu, condition `capability: political_activity` exigée par la validation pour un financement illégal).
- **`{parent}`** est un personnage généré sans genre : aucun accord sur lui (« {parent} rayonne », pas « ravi »). Le joueur s’accorde en `{seul|seule}`.

## 3. Formats

- **Événement** : format des événements de `events/origins.json` (catégorie `family`, `trigger: random`, poids 3 ou 4, `cooldownTurns` 20 ou plus, acteur `parent`, `politician` en plus pour la dynastie) ; condition `{ "op": "origin", "origin": "origin.…" }`, combinée par `all` si besoin. Deux ou trois choix, effets du guide §6.
- **Carte d’agenda** : carte `rotation` (fiche [actions](actions.md)) avec `requires` sur l’origine et `unavailableReason` « Réservé à qui vient de … » ; rendement sous la meilleure « toujours là » du thème (`content:report`).
- **Offre d’emploi** : fiche [emplois](emplois.md), condition `origin`.

## 4. Contrôle avant pull request

`npm run content:validate`, `npm run content:report`, `npm run test`, `npm run lint`. Dans la pull request : la liste complète des textes d’origine, signalée au créateur pour relecture.
