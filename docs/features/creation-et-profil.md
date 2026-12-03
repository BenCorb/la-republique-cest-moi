# Création de partie, profil et premiers pas

> Fiche de fonctionnalité. **Statut beta : nom et accord (B-07) ; emploi selon le parcours (B-10) ; origines dans la durée (B-13) ; départ à 30 ans, emploi de départ, objectif de carrière et graine (B-22).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Le point de départ : origine sociale, terrain d’engagement, territoire, situation professionnelle, objectif de carrière, famille ; puis des objectifs guidés dans une vraie carrière.

## Références

- GDD : §3 (personnage et création), §3.3 (famille)
- DESIGN : §4.1 (accueil et création)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 nonies (origines, professions, famille)
  - ARCHITECTURE §8.4 novodecies (terrain d’engagement)
  - ARCHITECTURE §8.4 quindecies (territoire)
  - ARCHITECTURE §8.4 sextrigesies (ambition de départ)
  - ARCHITECTURE §8.4 quadragesies (premiers pas guidés)

## Code

- Moteur (`src/lib/game/engine/`) : `state.ts` (`createGame`, `STARTING_AGE`, `startingJobOffer`), `identity.ts` (nom, accord), `origins.ts` (effets durables, B-13), `family.ts` (revenu de famille, héritage), `territory.ts`, `ambition.ts`
- Contenu (`src/lib/game/content/data/`) : `profiles.json` (`origins[].lasting`), `wealth.json` (`downgradeStressPerLevel`), `events/origins.json` (événements propres), `world.json` (`names`)
- Projection (`src/lib/game/app/`, module `view/creation.ts`) : `ProfileOptionView` (dont `lasting`), `CareerChoices`, `StartingJobView` (`startingJobView`), `originBonusText`, `RegionOptionView`, `TerritoryView`, `FirstStepsView`, `creationOptions` ; « Fixe ce trimestre » (`view/shell.ts`), lecture par l’origine (`view/forecast.ts`)
- Interface (`src/lib/components/`) : `shell/HomeScreen.svelte`, `shell/CreationScreen.svelte`, `shell/FirstSteps.svelte`
- Tests (`tests/`) : `unit/identity.test.ts`, `unit/origins.test.ts`, `unit/family.test.ts`, `unit/territory.test.ts`, `unit/ambition.test.ts`, `unit/engagement.test.ts`, `unit/state.test.ts`, `unit/starting-career.test.ts`, `e2e/home.e2e.ts`

## État V1

- Âge de départ fixe (P3-06 abandonnée) : 25 ans en V1, 30 ans depuis B-22.
- Région choisie, département et commune fictive tirés ; ambition rappelée au dossier et jugée au bilan, sans bonus (objectif de carrière depuis B-22).

## Règles en vigueur

_Condensé partiel : identité (B-07) et origines (B-13) ; terrain, territoire et ambition restent à auditer._

- **Nom et accord** (B-07, D-09) : l’écran de création commence par le prénom, le nom et l’accord (« Féminin » ou « Masculin », pas d’option neutre). Une proposition est tirée d’emblée ; « Tirer un autre nom » en tire une autre à l’accord choisi ; changer d’accord change le prénom tant qu’il n’a pas été modifié. Un champ laissé vide est tiré au lancement. Saisie nettoyée : espaces resserrés, 40 caractères au plus, sans accolade, barre ni chevron.
- Tirage seedé sur un générateur dérivé (`seed#identite#N`) : rejouer la seed redonne le même nom (le bilan rejoue aussi l’identité), et le nom ne décale aucun autre tirage.
- Le nom figure dans la bande d’identité de l’en-tête, le profil (onglet Trimestre), la nécrologie du bilan (`{name}`) et le carnet des carrières.
- Tous les textes qui parlent du joueur s’accordent : notation `{masculin|féminin}` dans le catalogue, le moteur et la projection, résolue à l’affichage (règles d’écriture : fiche [evenements-et-contenu](evenements-et-contenu.md)).

- **Origines dans la durée** (B-13, D-10 ; `origins[].lasting` de `profiles.json`, règles dans `engine/origins.ts`) :

| | Milieu populaire | Classe moyenne | Grande bourgeoisie | Dynastie politique |
| --- | --- | --- | --- | --- |
| Revenu de famille par trimestre | — | 1 000 € | 12 000 € | 9 000 € |
| Biens de départ | — | portefeuille boursier | appartement en location, portefeuille boursier | portefeuille boursier |
| Train de vie naturel | modeste | modeste | confortable | confortable |
| Bonus de + 25 % | Terrain | — | Réseau et argent | Parti |
| Lecture sans collaborateur (compétence 40) | argent | soutiens | influence | exposition |
| Plafond de soutien | électeurs aisés ≤ 70 | — | classes populaires ≤ 60 | militants ≤ 80 |
| Héritage des parents | 5 000 € | 80 000 € | 1 500 000 € | 300 000 € |

  - **Revenu de famille** : versé à la frontière, avec la famille, tant qu’un parent vivait pendant le trimestre ; au décès du dernier, l’héritage prend le relais. Il figure dans « Fixe ce trimestre » et au journal.
  - **Biens de départ** : possédés à la création (acquis avant T0), ils produisent et se réévaluent dès le premier trimestre et se revendent comme les autres. Ils ne font pas une organisation : la capacité « organisation dotée de fonds » de la justice ne compte que les améliorations hors patrimoine.
  - **Train de vie naturel et déclassement** : la partie démarre au train de vie naturel. Pour une origine aisée, chaque trimestre vécu en dessous (choix ou impayé) coûte 3 de stress par niveau d’écart, annoncé dans « Fixe ce trimestre ». Pour les autres (B-31), pas de déclassement ; vivre au-dessus de son milieu éloigne les classes populaires et attire la presse une fois élu (fiche [patrimoine](patrimoine.md)).
  - **Bonus d’un thème** : les gains (ressources, soutiens, préparation de campagne) des activités du thème sont majorés de 25 %, arrondis au point ou à 10 € ; pertes, coûts, stress et exposition restent ceux du catalogue. Démarches (dons, prêts, train de vie), financement et emploi sont exclus. Les fourchettes affichées comprennent déjà le bonus, rappelé sur la carte.
  - **Lecture** : la grandeur indiquée est chiffrée comme par un titulaire de compétence 40 (« lu par : votre instinct (origine) ») ; un titulaire plus compétent prend le relais.
  - **Plafonds** : un soutien plafonné ne dépasse pas son plafond, par les actions comme par le retour vers la référence ; un soutien déjà au-dessus n’est pas rabaissé.
  - **Événements propres** (`events/origins.json`, contenu sensible relu par le créateur) : quatre par origine, trois pour la dynastie qui a déjà son parrainage (`family.dynasty_endorsement`) ; parmi eux **les vieux dossiers de son parent** (affaires héritées : défendre, prendre ses distances ou laisser passer l’orage, trois fois au plus). Deux tentations inscrivent un fait de financement illégal (cagnotte en espèces, donation au-delà du plafond), seulement une fois la vie politique commencée (B-16c).
  - **Cartes et emplois propres** (B-16c) : deux cartes de rotation et deux offres d’emploi par origine ; les cartes des autres origines restent « hors de portée ». Contenu et format : fiche de commande [origines](../content/origines.md).
  - La création décrit ces effets en mots (« Dans la durée : … »), sans jugement de difficulté (D-10).

- **Départ à 30 ans** (B-22, décision du créateur du 1er décembre 2026) : `STARTING_AGE` ; parents et fratrie tirés cinq ans plus âgés qu’avant (`origins[].family`). Argent personnel de base : 9 000 € (au lieu de 3 000 €), « quelques années d’économies », avant les effets de l’origine et du terrain.
- **Situation professionnelle de départ** (B-22) : trois cartes, « Sans emploi » (par défaut), « Mi-temps » et « Plein temps ». Le poste est tiré sur un PRNG dérivé (`seed#emploi`) parmi les offres faites au personnage de départ (conditions des offres de `wealth.json` : origine, terrain d’engagement), emplois de complaisance exclus ; tirage uniforme, offre « Tout le monde » comprise. Il est affiché avant de valider (titre, description, temps réservé et salaire de chaque régime), change avec l’origine, le terrain ou la graine, et commence au premier trimestre, sans préavis (`startTurn` = T0). Ensuite, c’est un emploi ordinaire (démission, changement, fin au gouvernement : fiche [patrimoine](patrimoine.md)). « Rejouer cette partie » reprend le même régime.
- **Objectif de carrière** (B-22, prolonge l’ambition de départ P3-38) : cartes « Carrière libre » (par défaut, aucun objectif), Maire, Député·e, Ministre, Matignon, Fortune faite, Les mains propres (`profiles.json`, `ambitions`). Aucun avantage. Atteint, il est salué dans la note de cabinet (« Objectif atteint en N trimestres ») et la carrière continue ; la retraite reste une démarche. Le dossier et le bilan affichent « Député — atteint en 34 trimestres (T3 2008) », N comptant les trimestres joués depuis T1 2000 (`quartersToGoal`). « Les mains propres » se juge toujours en fin de carrière, sans nombre de trimestres.
- **Graine** (B-22) : champ facultatif ; vide, la partie en tire une au hasard. La même graine et les mêmes choix redonnent la même partie (nom saisi compris). Une graine invalide (contrôle de `validateSeed`) bloque le lancement avec un message. Le bilan l’affiche déjà (« Seed de la partie »).

**Couleur de la commune (B-32).** La commune tirée reçoit aussi sa couleur politique, le poids local de chaque parti, son maire sortant nommé et ses dernières municipales (`createCommune`, PRNG dérivé `seed#commune`, sans décaler les autres tirages) : voir la fiche [élections et mandats](elections-et-mandats.md). Les traits de la commune y penchent (`leanings` : ouvrière vers le PCF et l’extrême gauche, bourgeoise vers le RPR et l’UDF, etc.).

## Décisions provisoires à confirmer

- B-22 (décisions déléguées, provisoires, 1er décembre 2026) : argent de base de 9 000 € ; parents vieillis de cinq ans ; tirage uniforme du poste, offre « Tout le monde » comprise ; « Sans emploi » par défaut ; objectifs « Fortune faite » et « Les mains propres » gardés à côté de la liste du créateur ; **objectif « Élysée » non proposé** tant que la présidentielle n’est pas jouable (« Après la V1 ») ; ambitions renommées « objectif » à l’écran sans changer leurs identifiants (`ambition.*`). À équilibrer avec B-24.

- Origines (B-13, décisions déléguées, provisoires, plan annoncé au créateur le 29 novembre 2026) : tous les chiffres du tableau ci-dessus ; revenu de famille lié à la vie des parents ; déclassement à 3 de stress par niveau ; bonus limité aux gains et hors démarches ; compétence de lecture 40 ; choix des grandeurs lues et des plafonds ; affaires héritées traitées par un événement d’image, sans fait judiciaire au nom du joueur. À équilibrer en B-17 (écart entre origines jouable).

- Proposition tirée à l’ouverture de la création, accord compris ; le joueur peut tout changer (décision déléguée, provisoire).
- Le nom choisi n’a aucun effet de jeu (décision déléguée, provisoire).

## Limites connues

- Le territoire de départ ne change qu’en déménageant, aux municipales, pour un maire (B-35, fiche [élections](elections-et-mandats.md)).

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10, fait : les offres d’emploi dépendent du terrain d’engagement, de l’origine et du parcours politique (fiche [patrimoine](patrimoine.md)) ; D-09 (nom, accord) → B-07, fait ; D-10 (origines) → B-13, fait.
- [x] Nom, accord et tirage seedé à la création (B-07)
- [x] Origines dans la durée (B-13) : revenu, biens, train de vie et déclassement, bonus, lecture, plafonds, événements propres
- [x] Contenu propre à chaque origine (B-16c) : événements, cartes de rotation, offres d’emploi
- [x] Création de carrière (B-22) : départ à 30 ans, emploi de départ, objectif de carrière, graine
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
