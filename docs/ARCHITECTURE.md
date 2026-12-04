# La République, c’est moi ! — Architecture technique

**Version beta — 28 novembre 2026.** Contrats techniques **en vigueur**. L’historique complet des décisions, tâche par tâche (P0-01 à P3-42), est figé dans [archive/v1/ARCHITECTURE.md](archive/v1/ARCHITECTURE.md) (tag `v1.0.0`). Les règles propres à chaque système de jeu sont dans les fiches [features/](features/README.md).
**Référence fonctionnelle :** [GAME_DESIGN.md](GAME_DESIGN.md). **Interface :** [DESIGN.md](DESIGN.md).

> Numérotation conservée pour les §1, 2, 4, 5, 6, 7, 9, 10, 11 et 12, auxquels le code renvoie dans ses commentaires (`ARCHITECTURE.md §9`…). Un renvoi du type « §8.4 sexies » vise l’archive V1.

## 1. Objectifs et décisions

Jeu solo de gestion narrative de carrière politique, joué dans un navigateur desktop et livré comme site statique. Le moteur permet une carrière complète, une simulation accélérée, des tests reproductibles et l’ajout d’événements sans modifier son code. Durée cible : 60–90 minutes de jeu actif pour une carrière typique (décision du créateur, 27 novembre 2026), à vérifier par playtests.

| Décision     | Choix                                                                                   |
| ------------ | --------------------------------------------------------------------------------------- |
| Frontend     | SvelteKit 3 + Svelte 5 (runes) + TypeScript strict + Tailwind CSS 4 + Lucide            |
| Moteur       | TypeScript pur, sans Svelte, DOM, stockage, réseau ni hasard réel                        |
| Déploiement  | adapter-static, page racine prérendue ; GitHub Pages, déploiement manuel                 |
| Contenu      | JSON validé par schémas Zod et contrôles de références                                  |
| État         | Un seul `GameState` sérialisable, transitions pures                                      |
| Sauvegarde   | localStorage versionné (`SAVE_VERSION`, refus des versions précédentes en beta), export/import JSON |
| Tests        | Vitest (unitaires, scénarios), Playwright (parcours), simulateur Node par lots           |
| IA           | Assistance au développement uniquement ; aucune API IA en jeu                            |

Pas de backend, compte, progression hors ligne, multijoueur ni méta-progression. **Seule exception** ([décision 0004](decisions/0004-classement-en-ligne.md)) : le classement en ligne, service séparé (`server/`) dont le jeu n’a pas besoin pour fonctionner. Les valeurs numériques de gameplay restent provisoires ; le GDD fait foi en cas d’écart fonctionnel.

## 2. Architecture et frontières

```mermaid
flowchart TD
    UI[Composants Svelte] --> APP[Contrôleur de partie]
    APP --> ENG[Moteur TypeScript pur]
    APP --> SAVE[Persistance navigateur]
    CAT[Catalogues JSON validés] --> ENG
    ENG --> RES[État suivant + résultat]
    RES --> APP
    APP --> VIEW[Projection PlayerView]
    VIEW --> UI
    CLI[Simulateur Node et tests] --> ENG
    CAT --> CLI
```

Le moteur reçoit le contenu, l’état précédent et une commande ; il renvoie un nouvel état et un résultat sans modifier ses arguments. Le contrôleur valide, persiste, publie l’état puis expose une projection. **Les composants n’écrivent jamais dans l’état métier** ; ils lisent `PlayerView` et appellent le contrôleur. Les règles de simulation n’existent qu’à un seul endroit : tests et simulateur importent exactement ce moteur.

Dépendances à sens unique : types et utilitaires → règles métier → orchestrateur ; le moteur ne dépend jamais de l’application ou de l’interface ; le contenu ne dépend pas du navigateur. `tests/unit/engine-boundaries.test.ts` vérifie par analyse statique l’absence d’import Svelte/`$app`/UI et de `Math.random`, `Date.now`, `new Date`, stockage, DOM, réseau ou `eval` dans `engine/`.

## 3. Carte du dépôt

```text
src/
  routes/                 +layout.svelte, +page.svelte (accueil, création, partie), layout.css (jetons)
  lib/game/
    engine/               moteur pur — index.ts (API, RULES_VERSION), state.ts, commands.ts, turn.ts,
                          plan.ts, acceleration.ts, events.ts, effects.ts, conditions.ts, invariants.ts,
                          random.ts, calendar.ts, selectors.ts, + un module par système (voir fiches)
    content/              types.ts (seul module lisible par le moteur), schemas.ts (Zod), validate.ts
                          (contrôles croisés), load.ts / load-node.ts, version.ts, data/*.json, data/events/*.json
    persistence/          envelope.ts (SAVE_VERSION), state-schema.ts, local-storage.ts,
                          import-export.ts
    app/                  view-model.ts (PlayerView, projectView, ré-exports), view/ (une projection par
                          système : agenda, career, entourage, justice, media, note, journal, shared…),
                          controller.ts, session.svelte.ts, format.ts, logbook.ts, browser.ts (frontière navigateur)
    simulation/           simulateur par lots (stratégies, rapports JSON/CSV)
    leaderboard/          défis et classement (B-27) : score, codes de défi, format d'envoi, communs au jeu
                          et au service
  lib/components/         common/ (composants partagés, identity.ts), shell/ (coque, en-tête, plan, alertes),
                          tabs/ (les six onglets), puis les blocs qu'ils assemblent : agenda, career,
                          dashboard, entourage, events, journal, news, organisation, people, wealth, world
scripts/                  validate-content, content-report, simulate, benchmark, serve-static, base-path
server/                   service du classement en ligne (B-27, décision 0004) : src/ (API node:http, SQLite,
                          rejeu dans un Worker), Dockerfile, compose.yaml, README (déploiement sur le Pi)
tests/                    unit/, scenarios/, fixtures/ (contenu figé, save-v1.json), e2e/
docs/                     GDD, architecture, design, feuille de route, fiches, décisions, playtests, archive
```

Correspondance système → fichiers : voir la fiche du système dans [features/](features/README.md).

## 4. Modèle de données

L’état complet est défini dans `engine/state.ts` (`GameState`, `STATE_SCHEMA_VERSION = 1`) et son schéma de lecture dans `persistence/state-schema.ts`, typé contre lui : toute modification de `GameState` impose de mettre à jour le schéma (la compilation l’exige) **et** d’incrémenter `SAVE_VERSION` (§10 ; pas de migration pendant la beta).

- **Ressources** : `influence`, `politicalBudgetCents`, `personalCashCents` ; entiers ≥ 0, jamais fusionnés. La valeur nette du patrimoine est dérivée (liquidités + actifs).
- **Joueur** : naissance (tour), santé, stress, notoriété, soutiens, affiliation, éligibilité, convictions internes, emplois (`player.jobs`, B-10 : offre, régime, début et fin). **Aucun score moral présenté au joueur** ; actes et conséquences vivent dans l’historique et le registre des faits.
- **Personnages** : identifiants stables, nom fictif, naissance, rôles, compétences, traits réels et traits connus du joueur ; liens orientés ; souvenirs datés. Ne jamais confondre identifiant de définition (`role.mayor`) et d’instance (`mandate.42`).
- **Monde** : partis, médias, règles institutionnelles, indicateurs nationaux, gouvernement ; scrutins comme instances datées (échéance, clôture des candidatures).
- **Journal** : union `JournalEntry` ; les faits durables (décisions, affaires, relations) sont conservés, les relevés ordinaires compactés.

### 4.3 Unités et invariants

- Dates : entiers en trimestres ; `turn` 0 = T1 2000 ; année = 2000 + floor(turn / 4), trimestre = turn % 4 + 1 ; âge dérivé de `player.birthTurn` (`ageAt`).
- Argent : centimes entiers ; coûts validés avant achat ; aucune fusion implicite budget politique / argent personnel.
- Jauges bornées (0–100 pour santé et stress), probabilités 0–1 ; jamais NaN ou Infinity ; pas de clamp masquant un bug.
- Temps : budget trimestriel entier non cumulable ; le temps délégué a sa propre capacité.
- Références stables, une seule résolution par événement, état terminal immuable, aucun tour avancé avec un choix bloquant en suspens.
- `checkInvariants(state)` (cohérence interne) et `checkContentReferences(state, content)` sont appelés après chaque transition dans les scénarios et à la lecture d’une sauvegarde.

## 5. API du moteur et résolution des tours

```ts
createGame(config, content): GameState;
previewPlan(state, plan, content): PlanPreview;          // pure, ne consomme aucun aléatoire
transition(state, command, content): TransitionResult;   // commitTurn(plan), chooseEvent(...), etc.
accelerate(state, { plan, maxTurns }, content);          // boucle de transition(commitTurn)
projectView(state, plan, content): PlayerView;           // app/view-model.ts, pas le moteur
```

Les commandes sont des unions discriminées. `chooseEvent` porte une cible facultative (`target`) quand le choix en exige une : la liste sollicitée par une fusion d’entre-deux-tours (B-15), parmi les `targets` publiées par `describePendingEvent` ; une cible manquante, inconnue ou superflue est refusée (`choice_unavailable`). Validation et exécution d’un plan réutilisent les mêmes règles et le même ordre de résolution. Une démarche ne s’épingle pas (refus `invalid_plan`) et `carryOverPlan` ne la reconduit jamais ; il retire aussi le drapeau `fromPocket` d’une étape reconduite (B-09). Une commande refusée renvoie des erreurs typées en français et **l’état d’entrée à l’identique, PRNG compris** ; aucun effet partiel. Les effets aléatoires des actions ne sont résolus qu’à la validation et ne financent pas d’autres actions du même plan ; la prévision compte leur pire borne (le stress au plus haut, le reste au plus bas, B-12 ; un gain au raté, B-24). `RULES_VERSION` (`engine/index.ts`) est incrémentée à chaque changement de règle.

### 5.1 Ordre de résolution d’un trimestre (verrouillé par tests)

1. Vérifier phase `planning`, références, éligibilité, coûts et limites ; refuser sans rien modifier.
2. Capturer producteurs, mandats et charges actifs au début de T ; appliquer d’abord les démarches (actions du catalogue marquées `procedure`, sans temps, B-05) dans l’ordre de signature, puis les activités dans l’ordre du plan (`resolutionOrder`, partagé par `previewPlan` et `executePlan`). **Un producteur recruté ou acquis en T ne produit qu’à partir de T+1.**
3. Délégation et productions ; revenus, charges et effets récurrents de T (charges et production des améliorations, indemnités des mandats, salaire de l’emploi et fait d’emploi fictif d’un emploi de complaisance (B-10), dotation du parti et reversement des indemnités (B-09), puis salaires de l’entourage payés d’abord sur le crédit collaborateurs des mandats, non cumulable, puis sur le budget politique (B-08), puis échéances des prêts sur l’argent personnel, défauts et saisies (B-09)) ; insolvabilité et départs explicites.
4. Contexte national (indicateurs, grande crise (acte suivant ou krach, B-25), tendances de fond des partis (colère et marches des crises comprises) puis forces, directions, présidentielle, relevé des intentions de vote, B-23), relations, personnages ; stress, récupération et vieillissement à la frontière T/T+1 ; décès et causes terminales vérifiés avant tout nouveau mandat.
5. Échéances de fin de T dans un ordre fixe : fins de droits/mandats, scrutins et nominations, remboursement public affecté au prêt de campagne (B-09), autres échéances ; réformes différées activées à leur date ; candidats revalidés à l’échéance.
5 bis-00. Parlement (B-37, `engine/parliament.ts`) après les scrutins et avant la formation du gouvernement : `syncMatignon` ouvre ou clôt le passage à Matignon, puis `resolveParliament` : législatives tenues (Assemblée neuve), dissolution demandée (législatives anticipées par `callEarlyElection`), cohésion, question de confiance, vote du texte ou 49.3, censure, chute (fonctions gouvernementales terminées, `censured`, puis dissolution ou formation d'un gouvernement au même trimestre, `GovernmentTrigger.excludePlayer` et `keepPrimeMinister`), motion de l'opposition, texte suivant inscrit. Aléa par `hashSeed("<graine>:parliament:<clé>:<tour>")`, sans `GameState.rng`. Les décisions du député (vote du texte, de la censure), la défense du Premier ministre et « La passation de pouvoirs » sont des suites programmées (`parliamentEvents`) au début de T+1.
5 bis. Rivaux (B-33, `resolveRivals`) après la base militante : sorties de vie, issues des scrutins de T face au joueur, congrès, révélations, ralliements, trahison, puis au plus une manœuvre prête (`RivalManoeuvre`), passée à la frontière des événements qui la joue à la place du premier tirage ordinaire réussi (`FrontierResult.manoeuvreFired`, puis `commitManoeuvre`) ; non jouée, elle attend le trimestre suivant.
6. Passer à T+1 exactement une fois ; produire le journal de T ; sélectionner les événements éligibles, créer leurs instances, figer leurs acteurs, les mettre en file. Autour d'un congrès du parti (B-36), pas de tirage ordinaire : la décision du congrès, programmée au début de son trimestre, en tient lieu. Une fin de partie interrompt la suite et clôt le bilan.
7. Phase `decision` s’il existe un choix bloquant, sinon `planning`. Résoudre un choix ne réexécute jamais les étapes 1–6 ; les événements en attente sont revalidés et annulés avec motif s’ils deviennent impossibles.

Un effet terminal survenu avant la frontière est daté de T, après elle de T+1 (`end.turn ≤ turn`).

### 5.2 Accélération

`accelerate` répète exclusivement `transition(commitTurn)` : mêmes règles qu’un tour manuel. Arrêts : limite demandée, décision bloquante, nouvelle alerte (plan, santé, échéance, carrière, entourage, finances), fin de carrière, plan devenu invalide ou vide. Les alertes déjà visibles au lancement sont reconnues. Une décision n’est jamais choisie automatiquement. Depuis B-04 (D-07), le jeu se joue au tour par tour : le contrôleur n’expose plus l’accélération, qui sert au simulateur et aux tests. Détail des règles de plan et d’alertes : fiches [agenda](features/agenda.md) et [tour-et-acceleration](features/tour-et-acceleration.md).

## 6. Aléatoire et reproductibilité

- **PRNG** Mulberry32, état 32 bits sérialisé `{ seed, algorithm: 'mulberry32', state }` ; seed → état par FNV-1a 32 bits des octets UTF-8. Fonctions pures `nextUint32`, `nextFloat`, `nextInt` renvoyant `{ value, rng }`. Vecteurs de référence dans `tests/unit/random.test.ts` : les changer impose une nouvelle version de règles.
- **Seed** : chaîne de 1 à 64 caractères ; `createGame` l’exige ; le navigateur la tire de `crypto.getRandomValues` (`app/browser.ts`). `?seed=…` impose la seed d’une nouvelle carrière (paramètre public assumé, affiché au bilan) ; depuis B-22, l’écran de création a aussi un champ « Graine » facultatif. Tirages propres à la création sur des PRNG dérivés, qui ne décalent aucun autre tirage : nom (`seed#identite#N`), territoire (`seed#territoire`), poste de départ (`seed#emploi`, `startingJobOffer`, le même pour l’affichage et pour `createGame({ startingJob })`).
- Identifiants d’instances issus d’un compteur sauvegardé. Candidats triés par identifiant stable avant tout tirage pondéré ; ordre de parcours fixé.
- Previews, sélecteurs, rendu et projection n’avancent jamais le PRNG.
- **Effets incertains (B-12)** : `engine/forecast.ts`. Les effets chiffrés d’une activité (ni démarche, ni perte d’argent, ni indicateur) deviennent des fourchettes selon `balance.forecast` ; le titulaire du poste lecteur (`forecastReaders`, état du début du trimestre) les resserre vers le côté favorable. `previewPlan` annonce cette fourchette (`PlanStepPreview.forecasts`, aligné sur `effects`) et compte sa pire borne ; `executePlan` tire dans la même fourchette par `hashSeed("<graine>:effect:<trimestre>:<position>:<effet>")`, sans avancer `GameState.rng`. Les fourchettes déclarées (`addResourceRandom`) des actions suivent la même voie.
- **Leviers et issues contrastées (B-24)** : `engine/levers.ts`. Avant toute prévision, la définition d'une activité passe par `originAction` (B-13) puis `leveredAction` : gains et pertes multipliés selon les niveaux (`leverContext`, état du début du trimestre : palier militant, influence, rang, meilleure relation de presse) et la règle de thème (`balance.levers`), préparation de campagne ajoutée aux cartes Terrain pendant une candidature. `previewPlan`, `executePlan` et `projectView` lisent la même définition (mise en cache). Une activité dont un gain est incertain tire ensuite son issue (`drawOutcome`, `hashSeed("<graine>:outcome:<trimestre>:<position>")`, sans `GameState.rng`) : heureux hasard ou raté multiplient les gains d'influence, d'argent, de soutien et d'exposition, ainsi que la préparation de campagne, exacte à la prévision (`outcomePreparation`) (`balance.outcomes`) ; la prévision compte le raté (`worstValue`). L'issue est inscrite au journal (`StepRecord.outcome`) ; la phrase satirique est choisie à l'affichage parmi celles du thème (`themes[].outcomes`), par hachage.
- **Rotation de l’agenda (B-11)** : les cartes de rotation et d’opportunité d’un trimestre sont classées par `hashSeed("<graine>:agenda:<trimestre>:<carte>")` (`engine/agenda.ts`, `agendaDraw`), sans `GameState.rng` ni écriture dans l’état : renouvelées à chaque trimestre, stables pendant la planification, reproductibles. Une opportunité ne concourt que les trimestres où `hashSeed("<graine>:opportunity:<trimestre>:<carte>") % 100` est sous `balance.agenda.opportunityChancePercent` (B-16b), et passe alors avant la rotation. La validation du plan (`previewPlan`) recalcule le même tirage et refuse une carte tirée absente (`not_on_agenda`) ou épinglée ; la simulation suit la même règle.
- **Promesses tirées (B-14)** : les engagements proposés à une campagne sont calculés par `campaignPromiseDraw` (`engine/promises.ts`) à partir de `hashSeed("<graine>:promesses:<campagne>:<étape>")`, de la campagne (élection, parti et trimestre de déclaration) et des traits de la commune (`PromiseDrawContext`), sans `GameState.rng` ni écriture dans l’état : fixes pour toute la campagne, sans changer `SAVE_VERSION`. `promiseIssue` refuse un engagement hors du tirage ; la projection et la simulation lisent le même tirage. Catalogue : `promises[].leaning`, `themes[].icon` et `themes[].topical`, `balance.draw`.
- **Identité du joueur (B-07)** : `engine/identity.ts`. Ce que le joueur ne saisit pas (prénom, nom, accord) est tiré sur un PRNG dérivé `seed#identite#N` (`suggestIdentity`, N = numéro du tirage demandé à l’écran de création, 0 au lancement), sans décaler aucun autre tirage ; le contrôleur fixe la seed de la création à la première proposition et la reprend au lancement. Un nom de personnalité réelle exclue (`world.names.excluded`) n’est jamais tiré, ni pour le joueur ni pour un personnage généré.
- **Partis vivants (B-23)** : `engine/world.ts`. Le parti au pouvoir au départ (parmi `world.startingGoverningParties`) et la variation des forces de départ sont tirés sur `seed#start` ; les tendances de fond (`driftTrends` : usure, vagues, secousses) sur un PRNG dérivé par trimestre, `seed#trend-<trimestre>` : les tirages du monde ne décalent pas ceux du joueur. L'influence du joueur sur les partis (`engine/landscape.ts`, `partyPull`) est calculée sans tirage.
- **Grandes crises (B-25)** : `engine/crises.ts`, état `WorldState.crises` (crise en cours, historique, début du risque, fin du répit, marches par parti). À la frontière, après les indicateurs, `resolveCrisis` avance l'acte de la crise en cours ou tire le krach sur `seed#crisis-<trimestre>` (risque cumulatif `crisisRisk`, ouvert dès 2007 si le joueur tient une position de pouvoir, `inPowerPosition`, sinon en 2015) ; le krach programme l'événement bloquant du type au début de T+1. `driftTrends` reporte la colère (`angerIndex`, `angerTransfer`) du parti au pouvoir vers `world.crisisParties.anger` et, à la fin d'une crise, applique la restitution et la marche (`crisisGiveBack`, référence du retour borné = force de référence + marche). L'effet `steerCrisis` (cartes et choix) change la durée de la récession ou la colère attisée ; conditions `world.crisisAct`, `world.anger`, `crisis`, `partyShare`. Le risque n'est projeté qu'en trois niveaux flous (`buildCrisis`).
- **Commune (B-32)** : `engine/commune.ts`, état `WorldState.commune` (facultatif : couleur, poids local des partis `leanings` en % de la part nationale, maire sortant `mayorId`, `null` quand c'est le joueur, dernières municipales, prétention à la succession, maire qui raccroche). Tirée à la création sur `seed#commune` (`createCommune`, d'après les traits de la commune et `territory.commune` de `profiles.json`) ; le maire se représente ou non à l'ouverture de la campagne (`seed#mandat#<scrutin>`, `drawStandDown`) ; départ en cours de mandat et successeur sur `seed#succession#<trimestre>` et `seed#successeur#<trimestre>` ; nouveau maire après une municipale sur `seed#maire#<trimestre>` (`afterMunicipal`). Aucun de ces tirages ne décale `GameState.rng`. Les municipales marquées `localAnchor` (`career.json`) votent sur les parts locales (`localShares`) ; les grands partis du scrutin sont figés à l'ouverture de la campagne (`Ballot.bigParties`).
- **Rivaux (B-33)** : `engine/rivals.ts`, état `WorldState.rivals` (facultatif : arène, archétype, poids, posture rival ou rallié, dossiers cachés ou connus, pacte, prochaine manœuvre, sortie). Tous les tirages passent par `rivalRng(seed, clé)` ou `hashSeed` (révélation, manœuvre, retraite, promotion, issues des cartes ciblées) : `GameState.rng` n'est jamais avancé. Les manœuvres sont des événements `followUp` (acteur `rival`) joués à la place d'un tirage ordinaire réussi, la main tendue et la trahison des suites programmées (`ScheduledEvent`) ; la prévision n'applique pas les issues incertaines d'une carte de rival. Catalogue facultatif `rivals.json` (sans archétype, les rivaux sont désactivés).
- **Scandales offensifs (B-34)** : `leakDossier` et `fabricateScandal` (cartes `rival.leak`, `rival.fabricate`) sont appliqués par `applyRivalEffect`, issues tirées par `hashSeed` ; l’affaire inventée renvoie un `RivalCalumny` que `executePlan` inscrit comme `Fact` (auteur le joueur, `victimId` le rival). Une infraction peut porter sa propre chance de révélation (`revealPercentPerSeverity`). À la frontière des rivaux, un dossier judiciaire ouvert à T sur un fait à `victimId` rend du poids au rival (`resolveRivals`, entrées `facts` et `cases`).
- **Parlement et Matignon (B-37)** : `engine/parliament.ts`. `WorldState.parliament` (facultatif : absent sans textes au catalogue, comme dans le contenu de test) porte la cohésion, le texte en discussion (`BillState`), la motion de censure (`CensureState`), la question de confiance, la dissolution, les derniers scrutins (`ParliamentVoteRecord`) et les passages à Matignon (`MatignonRecord`). Effets déclaratifs `parliamentMove` (vote, obstruction, censure, défense, 49.3, confiance, dissolution, motion) et `addCohesion` ; effet `retire` (fin de carrière) réservé aux choix d'événements. Statistiques `parliament.*` et `player.majorityDeputy` (le Premier ministre ne vote pas). Catalogue : `world.json` (`bills`), `balance.parliament`, `events/parliament.json` (sujet `bill`, variable `{bill}`) ; le validateur exige des événements du Parlement bloquants, programmés et aux groupes connus.
- **Vie du parti (B-36)** : `engine/currents.ts` (poids des courants, normalisation, courant majoritaire) et `engine/party.ts` (`motionsVote`, `congressEvents`, `congressQuiet`). `PartyCareer` porte les poids des trois courants (un par posture, somme 100, tirés à l'adhésion par `hashSeed` du parti), le courant du joueur et le geste du congrès (`congressMove` : synthèse, retrait, ouverture). Le vote des motions tire son aléa par `hashSeed("<graine>:motions:<tour>:<courant>")`, sans `GameState.rng` ; seuls la contestation du chef et l'élection du candidat avancent le PRNG, comme avant. La décision du congrès est une suite programmée (`ScheduledEvent`) au début du trimestre du congrès, choisie selon le rang (militant ou cadre, candidat, candidat face au rival au parti avec l'acteur `rival`, chef) ; la frontière des événements reçoit `quiet` et ne fait aucun tirage ordinaire pendant les trimestres d'avant (campagne des motions, `quietBefore`), celui du congrès et ceux d'après (trêve, `quietAfter`) : le congrès tient lieu d'événement, la durée de partie ne bouge pas. Effet `congressMove` (catalogue d'événements `events/party.json`, `balance.partyCareer.congress`).
- **Déménagement (B-35)** : `engine/relocation.ts`. Les villes proposées (`relocationOffers`) sont tirées par `createRng("<graine>#demenagement#<tour du scrutin>")`, communes et maires compris (`createCommune` avec sa propre clé), sans `GameState.rng` : la projection, la validation du plan et l’exécution lisent le même tirage. L’effet `moveTown` (carte ciblée, cible `city`) remplace territoire et commune, ajoute le maire et le dauphin aux personnages, inscrit un `MoveRecord` et reporte la candidature déposée ; `anointDauphin` l’adoube ; `settleDauphin` tire son scrutin (`hashSeed`) après les municipales. `parachutedFor` dit si une candidature paie le prix du parachuté. Revenus, cabinet et stature d’un mandat local suivent la taille de sa ville (`townSize`).
- **Suite du monde (B-27)** : `resolveWorld` (indicateurs, forces, directions, présidentielle) tire sur `seed#world-<trimestre>` et rend `GameState.rng` intact ; avec les tendances et les crises, tout le monde autonome est indépendant des tirages du joueur.
- **Journal de rejeu (B-27)** : `GameState.replay` garde la configuration de `createGame` et chaque commande réussie (copie canonique, `transition`) ; `replayGame(log, content, { stopWhen })` (`engine/replay.ts`) les rejoue et signale la commande refusée. Le classement en ligne rejoue ainsi un record pour en calculer le score.
- **Même seed + mêmes commandes + mêmes versions = même état et même journal.** Un changement de catalogue ne reproduit pas forcément une ancienne carrière ; les tests de moteur utilisent un contenu figé (`tests/fixtures/content.ts`).

## 7. Contenu déclaratif et moteur d’événements

- Catalogues JSON dans `content/data/` et `content/data/events/*.json`, validés en deux temps : schémas Zod stricts (`schemas.ts`, champs inconnus refusés), puis contrôles croisés (`validate.ts` : identifiants uniques, références, variables de texte déclarées, suites atteignables, choix de repli, capacités exigées, fenêtres et poids). `npm run content:validate` applique l’ensemble.
- Conditions (`all`, `any`, `not`, comparaisons) sur un **registre typé de statistiques** (`STAT_IDS`) lu par un switch exhaustif ; effets déclaratifs d’un vocabulaire fermé (`content/types.ts`). Ajouter une opération seulement quand plusieurs situations concrètes la justifient. Aucun chemin arbitraire vers l’état, aucun JavaScript embarqué, aucun `eval`.
- Événements : `trigger` aléatoire ou suite (`followUp`), fenêtre, poids, priorité, délai de réapparition, unicité, condition, rôles d’acteurs ; informatifs (effets immédiats) ou bloquants (choix avec tendances rédigées sans chiffres, coûts certains, prérequis, suite). Chaque événement bloquant garde un choix de repli sans coût ni prérequis.
- Sélection à la frontière : suites dues d’abord, puis un nombre plafonné de tirages ordinaires (paramètres dans `balance.json`), avec plafonds et pondération anti-répétition. La vue n’expose ni effets, ni suites, ni probabilités.
- Textes en français, identifiants en anglais, références entièrement fictives. Les textes sont échappés par Svelte, jamais injectés en HTML.

- **Agenda en cartes (B-11)** : `actions.json` déclare les thèmes (`themes`) et le thème de chaque catégorie (`categories[].theme`) ; une activité porte `card` (`always`, `context`, `rotation`, `opportunity`), `icon` (liste fermée `ACTION_ICONS`, `content/icons.ts`) et, pour une carte de contexte, `contextNote`. Contrôles croisés : toute activité sans cible a une carte, une carte appartient à une catégorie rattachée à un thème, aucune carte sur une démarche, cible de carte limitée à `media`, `search` et `candidate`, formats d’une famille identiques. Fiche de commande : [content/actions.md](content/actions.md).

- **Barème économique (B-08)** : montants en centimes, nets, par trimestre, au [barème de la décision 0003](decisions/0003-bareme-realiste.md). `balance.economy.moneyBands` fixe, par portée (action, événement) et par ressource, une borne stricte (`maxCents`, refusée par la validation) et le haut de la fourchette habituelle (`typicalMaxCents`, signalé par `content:report`). La validation vérifie aussi la croissance des barèmes : gain des formats d’une famille, frais des paliers militants, trains de vie (le plus sobre est le train de vie par défaut ; son coût non nul est vérifié par les tests du catalogue réel), recherches de candidats, courbe de salaire. Relevé commun : `content/economy.ts`. Un mandat déclare son crédit collaborateurs (`staffCreditCents`).

- **Financement politique (B-09)** : `balance.finance` (dotation par taille et place, majoration de campagne, rallonge, prêts, défaut, gravité du payer de sa poche), `rebatePercent` de chaque parti (`world.json`). Une démarche de financement porte `finance` (`topUp`, `campaignLoan`, `personalLoan` avec `amountCents`) : son montant dépend de l’état (rallonge, prêt de campagne) ou est déclaré par l’effet (prêt personnel, contrôlé égal). Une étape de plan peut porter `fromPocket` : la prévision calcule le budget manquant (`PlanStepPreview.pocketCents`), l’exécution le reprend tel quel et inscrit le fait (`StepRecord.pocketCents`, `factId`). Moteur : `engine/finance.ts`, fonctions pures sans aléa partagées par la prévision et la résolution. État : `GameState.finance` (prêts, dernière rallonge) ; journal : `HistoryEntry.finance`.

- **Emploi (B-10)** : `wealth.json` déclare les offres (`jobs` : salaire du plein temps, destinataires, condition `requires`, `sinecure` pour un emploi de complaisance) et leurs règles (`employment` : temps du mi-temps et du plein temps, salaire du mi-temps, infraction et rythme des faits). Une démarche d’emploi porte `employment` (`take` avec un régime `half`, `full` ou `sinecure` et la cible `job`, ou `leave`) ; elle peut n’avoir aucun effet déclaré. Validation : temps croissants sous le budget, complaisance plus courte qu’un mi-temps, une démarche par régime et une de démission. Moteur : `engine/employment.ts`, fonctions pures partagées par la prévision et la résolution ; l’emploi exercé au trimestre (début ≤ T ≤ fin) réserve son temps comme un mandat (`PlanPreview.timeEmployed`, compris dans `timeReserved`). Statistique `player.employed` (emploi exercé ce trimestre). Une fonction gouvernementale (`endsWithGovernment`) clôt l’emploi à la fin d’un choix d’événement et de chaque trimestre (`endJobsForGovernment`). Journal : `HistoryEntry.employment`.

- **Noms et accords (B-07)** : `world.json` porte `names` (`female`, `male`, `last`, et `excluded` : noms complets et noms de famille de personnalités réelles). La validation refuse un doublon, un prénom des deux genres, un nom de famille exclu au catalogue et un nom exclu dans la distribution (`cast.json`). Tout texte du catalogue peut noter un accord `{masculin|féminin}` (`AGREEMENT_PATTERN`, `content/types.ts`) : deux formes non vides, sans espace en bordure, vérifiées dans tous les fichiers ; une variable de texte ne contient jamais de barre. Les nécrologies disposent de `{name}` (prénom et nom du joueur).
- **Origines (B-13)** : chaque origine de `profiles.json` porte `lasting` (revenu de famille, biens de départ, train de vie naturel, bonus d’un thème de l’agenda, lecture d’une grandeur, plafonds de soutien) ; `wealth.json` porte `downgradeStressPerLevel`. La validation vérifie que les biens sont des actifs patrimoniaux, que le train de vie, le thème et les groupes existent. Moteur : `engine/origins.ts`. Le bonus passe par `originAction`, une définition majorée mise en cache, utilisée à l’identique par la prévision, la résolution et la projection ; la lecture par `originReading`, paramètre facultatif de `forecastEffect` et `forecastAction`. Le revenu de famille est versé dans `resolveFamily` (relevé `family.familyIncome`) et compté par la prévision du plan ; le déclassement s’ajoute au stress de confort (`comfortStress`). Les biens de départ sont des instances `upgrade.1…` acquises au trimestre `START_TURN - 1`.

Règles d’écriture et catalogue : fiche [evenements-et-contenu](features/evenements-et-contenu.md).

## 8. Systèmes de jeu

Les règles de chaque système (économie, santé, scrutins, justice, presse…) ne sont plus détaillées ici : chacune a sa fiche dans [features/](features/README.md), avec ses fichiers, ses tests, ses renvois à l’archive et ses chantiers ouverts.

## 9. Interface, projection et informations cachées

- `PlayerView` (`app/view-model.ts`, `projectView(state, plan, content)`, pure) est **la seule source des composants**. Chaque système a son module de projection dans `app/view/` ; `view/shared.ts` regroupe pastilles, libellés et descriptions communs, et ne dépend d’aucun autre module. Les composants importent toujours depuis `view-model.ts`, qui ré-exporte l’API publique. Elle ne contient ni PRNG, ni seed de tirage, ni probabilités, ni effets ou suites des choix, ni traits cachés (test dédié). Une fourchette d’activité que personne ne lit (poste vacant, B-12) n’y est jamais chiffrée, ni sur la carte, ni dans les totaux du plan : seulement sa direction et son intensité. Les données restent inspectables par un utilisateur technique : règle d’expérience, pas protection anti-triche.
- `GameController` (`app/controller.ts`, TypeScript pur à dépendances injectées) : brouillon de plan local non sauvegardé ; chaque transition réussie est sauvegardée aussitôt ; tant qu’une sauvegarde a échoué, aucune transition sauf « Continuer sans sauvegarder » explicite ; une sauvegarde existante n’est remplacée qu’après confirmation ; un événement `storage` d’un autre onglet bloque les écritures jusqu’au rechargement.
- Coque à six onglets (B-04, D-02) : `PlayerView.fixed` (revenus et charges certains du trimestre, hors actions) et `PlayerView.sections` (une ligne de résumé par section, `app/view/shell.ts`) ; `PlayerView.tabBadges` (B-19 : pastille d’alerte de Vie privée, Mon réseau et La France, `null` quand rien ne presse). Onglets par arène (B-30) : `PlayerView.arenas` liste les arènes ouvertes dans l’ordre de la navigation (`commune` toujours, `party` pour un adhérent, `region`, `parliament`, `government` dès qu’un mandat, une campagne ou une candidature signée s’y trouve), chacune avec sa raison d’ouverture, sa pastille (campagne en cours), ses résumés et ses scrutins, mandats et promesses en cours déjà projetés ; `BallotView`, `MandateView` et `PledgeView` portent leur `arena` (portée du scrutin du catalogue, nomination sans scrutin = Gouvernement, `view/shared.ts`). Projection seulement : ni `GameState` ni règle ne changent. La fiche d’un scrutin est unique pour la coque (`components/career/BallotSheet.svelte`, ouverte par `openBallot`, état d’interface hors sauvegarde) ; « Nouvelle arène » est un état de composant de `GameLayout`. Hors Trimestre, chaque section est une carte résumée (`components/tabs/Tile.svelte`), à plat ; le détail s’ouvre dans une fiche (`components/common/Sheet.svelte`). Les demandes d’ouverture posées par la coque sont un état d’interface de session (`components/tabs/sections.svelte.ts`), hors sauvegarde. `PlayerView.plan.retirement` porte l’annonce de la retraite (démarche du catalogue dont un effet est `retire`), absente de l’agenda. Démarches (B-05) : `PlayerView.plan.steps` ne contient que les activités, `PlayerView.plan.procedures` les démarches signées (hors temps) ; `PlayerView.actions` et `actionGroups` (agenda, recherche) excluent les démarches, présentées dans leur fiche (`procedureGroups` pour celles sans cible). Le contrôleur range les démarches en tête du plan, refuse de les épingler ou de les déplacer et les annule par `cancelStep`. Emploi (B-10) : `PlayerView.employment` (emploi en cours ou à venir, démission, offres avec leurs régimes et leur possibilité, emplois passés), section « Emploi » de Vie privée ; `PlayerView.plan.timeEmployed`. Agenda en cartes (B-11) : `PlayerView.agenda` (`themes` : cartes tirées par `agendaDraw` habillées de leur `CatalogItemView`, emplacements libres ; `outOfReach` : cartes « toujours là » et de contexte hors de portée, par thème) ; une carte ciblée porte ses cibles (`targets`). `PlanStepView` porte `theme`, `pinnable` et `contextual` ; le contrôleur n’épingle que les actions `pinnableAction`. L’interface choisit le thème et la carte affichés (état de composant, hors sauvegarde).
- **Accords (B-07)** : `projectView` résout en dernier tous les accords `{masculin|féminin}` de la vue (`agreeDeep`, d’après `player.identity.gender`), y compris les messages du moteur, le bilan et le carnet ; le contrôleur fait de même pour ses avis. Le moteur et les modules de projection écrivent donc les deux formes, jamais une seule. `PlayerView.profile` porte `name` et `gender`.
- `GameSession` (`app/session.svelte.ts`) expose un instantané réactif ; `app/browser.ts` est la seule frontière navigateur (stockage, horloge d’affichage, seed, téléchargement).
- Toujours visibles : temps restant, coûts, production prévue, alertes, commandes d’avance. Distinguer conséquences certaines (actions) et tendances incertaines (événements). Navigation clavier, contrastes, pas d’information portée par la seule couleur. Décision bloquante dans un `<dialog>` qu’Échap ne ferme pas.
- Mise en page vérifiée automatiquement à 1 100, 1 280 et 1 440 px de large, sans défilement horizontal.

## 10. Sauvegarde et compatibilité

```ts
interface SaveEnvelope {
  format: 'republique-save';
  saveVersion: number;   // SAVE_VERSION = 23 (playtest 0.3.0 : combat d’opposition `PromiseRecord.fight`, mairie datée du parti `CommuneState.partySince`, contribution de santé `rest`, B-38) ; 22 = (Parlement et Matignon : `WorldState.parliament`, fin de mandat `censured`, journal `parliamentMove`, `cohesion`, `parliamentVote`, `billTabled`, `censureFiled`, `governmentFell`, B-37) ; 21 = (vie du parti : courants, courant du joueur et geste du congrès dans `PartyCareer`, journal `congressMove` et `congressVote`, B-36) ; 20 = (déménagement : `PlayerState.moves`, ville d’un mandat local `MandateInstance.town`, journal `moved` et `dauphin`, B-35) ; 19 = scandales offensifs (dossiers fuités, dernière affaire inventée, victime d’un fait, B-34) ; 18 = rivaux incarnés (`WorldState.rivals`, journal `HistoryEntry.rivals`, B-33) ; 17 = (commune : couleur, maire sortant, succession ; grands partis figés au scrutin ; décision « Votre place sur la liste » retirée, B-32) ; 16 = institution « Mode de scrutin » retirée (B-31) ; 15 = place sur la liste à trancher, rattachement à la liste du parti ; 14 = train de vie vécu et prélevé au journal ; 13 = place de colistier renégociée au journal ; 12 = journal de rejeu (B-27) ; 11 = grandes crises (B-25) ; 10 = issue contrastée au journal (B-24) ; 9 = partis vivants (B-23) ; 8 = fusion de l’entre-deux-tours (B-15) ; 7 = revenu de famille (B-13) ; 6 = identité du joueur (B-07) ; 5 = emploi (B-10) ; 4 = financement politique (B-09) ; 3 = crédit collaborateurs (B-08) ; 2 = format de la V1
  rulesVersion: string;  // informatif
  contentVersion: string; // empreinte FNV-1a des catalogues, informative
  savedAt: string;       // métadonnée d’interface, jamais lue par la simulation
  state: GameState;
}
```

- **Lecture validée, dans l’ordre** : taille ≤ 5 Mo → JSON → format → version (future : refus `future_version` ; préversion, format 1 : refus `outdated_rules` ; version précédente de la beta : refus `previous_version`) → schéma Zod strict → invariants → références au catalogue. Aucune réparation silencieuse. Une sauvegarde de préversion (format 1) est refusée avec un message explicite, jamais modifiée ni effacée.
- **Règle beta ([décision 0002](decisions/0002-sauvegardes-beta.md)) : toute évolution de `GameState` incrémente `SAVE_VERSION`, sans migration.** Une sauvegarde d’une version précédente est refusée (`previous_version`, « version précédente de la beta », avant toute lecture de l’état), proposée à l’export telle qu’elle est stockée (`exportRefused`), jamais effacée ni modifiée ; elle n’est remplacée que par une nouvelle partie ou un import confirmés. Même refus à l’import. La chaîne de migrations est retirée ; les migrations redeviennent obligatoires à partir de la 1.0 publique. La sauvegarde témoin `tests/fixtures/save-v1.json` sert de cas « ancienne version refusée » (version courante injectable, `ReadOptions.saveVersion`, réservée aux tests).
- **Stockage** : clés `la-republique-cest-moi:save` et `:save:previous` (origine partagée sur GitHub Pages). La sauvegarde courante valide devient la copie précédente avant écriture. Une sauvegarde illisible, incompatible, ancienne ou future n’est jamais écrasée sans décision explicite du joueur ; la lecture n’écrit jamais. Quota et échecs d’écriture remontent (`quota_exceeded`, `storage_unavailable`, `write_failed`) : rien n’est présenté comme sauvegardé à tort.
- **Export / import** : fichier `la-republique-cest-moi-AAAA-Tn.json` ; l’import applique la même validation et n’écrit rien sans décision de l’interface.
- Ajout de contenu : ne jamais recycler un identifiant ; conserver les définitions historiques nécessaires ou prévoir alias et migration.
- Plus longue sauvegarde mesurée : ≈ 1,2 million de caractères, sous la moitié du quota usuel.

## 11. Tests et équilibrage

| Niveau             | Couverture                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Unitaire (Vitest)  | Calendrier, PRNG, validation, plan, économie, santé, prédicats, effets, un fichier par système |
| Scénario moteur    | Déterminisme, carrière complète, reprise de sauvegarde, accélération, catalogue réel (couverture des événements : carrières simulées jusqu’à ce que chaque événement attendu soit vu, délai propre de 120 s) |
| Contenu            | Schémas, références, textes résolus pour toutes les distributions d’acteurs, choix de repli  |
| Sauvegarde         | Aller-retour, ancienne version refusée, données invalides, décision en attente, quota, non-double application |
| E2E (Playwright)   | Parcours de jeu contre le build statique, à la racine et sous `BASE_PATH`                    |
| Simulation Node    | Lots seedés par stratégie, rapport JSON/CSV, seeds problématiques                            |

**Rapport de contenu** (`content/report.ts`, `npm run content:report`, B-08) : fonction pure du catalogue validé, en texte ou en JSON (`--format json`, `--output`). Il mesure le rendement moyen par point de temps des actions de l’agenda (par action et format, par thème, par type de carte), les volumes de cartes par thème et par type, les montants au-delà de la fourchette habituelle et les rotations plus rentables que les « toujours là » de leur thème. Il signale sans échouer ; un prêt personnel de 100 000 € y figure au-delà de la fourchette habituelle des actions, comme attendu pour un emprunt (sous la borne stricte). Testé par `unit/content-economy.test.ts`. Méthode : fiche [equilibrage](features/equilibrage.md).

Cas incontournables : même seed et commandes → égalité structurelle ; preview sans effet ; plan rejeté sans coût ; 4 tours = 1 an ; achat T → production T+1 ; accélération = tours unitaires ; choix bloquant résolu une seule fois après rechargement ; aucune commande après la fin.

**Simulateur** (`simulation/index.ts`, `npm run simulate`) : appelle exclusivement `createGame`, `previewPlan` et `transition` ; stratégies `prudent`, `ambitious`, `patrimonial`, `mixed`, `random-valid` ; elles ne lisent que la projection publique. Depuis B-09, l’ambitieuse emprunte pour ses campagnes et sollicite des rallonges, la mixte des rallonges ; la patrimoniale se sépare d’un élément aux charges impayées et n’achète que ce qu’elle peut entretenir quatre trimestres ; aucune ne paie de sa poche. Depuis B-17, la prudente et la patrimoniale signent un mi-temps sous 30 000 € d’argent personnel et le quittent à partir de 150 000 € ; le rapport compte les trimestres travaillés (`quartersEmployed`) ; depuis B-24 (version 27), la montée : trimestres avant le premier mandat et avant le gouvernement (`turnsToFirstMandate`, `turnsToGovernment`) ; depuis B-25 (version 28), les grandes crises par carrière et le pic de l'extrême droite (`crises`, `farRightPeak`). Une carrière plafonnée, une erreur ou une violation d’invariant apparaît dans `problemSeeds` et fait échouer la commande. La CI lance un petit lot. La durée humaine se mesure en playtest ; le rapport n’en donne qu’une estimation provisoire. Méthode et derniers chiffres : fiche [equilibrage](features/equilibrage.md).

## 12. Outils de développement, build et hébergement

- Node **26.13.1** (`.nvmrc`, `engines`, `engine-strict`), npm 11, dépendances en versions exactes et lockfile. SvelteKit 3 : configuration dans `vite.config.ts` ; alias `#lib/*` (champ `imports` de `package.json`).
- TypeScript : `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch` ; `svelte-check --fail-on-warnings`.
- Scripts `scripts/*.ts` exécutés directement par Node (syntaxe TypeScript effaçable uniquement).
- `npm run verify` enchaîne `check`, `lint`, `content:validate`, `test` et `build` ; `npm run test:e2e` en plus dès que l’interface ou la sauvegarde change.
- **GitHub Pages** : prérendu complet, `paths.relative: true`, `BASE_PATH` normalisé par `scripts/base-path.ts` ; fichiers de `static/` via `asset()`, liens internes via `resolve()`, jamais de chemin absolu. Toute nouvelle route doit être prérendue.
- **CI** (`.github/workflows/ci-pages.yml`) à chaque push sur `main` et pull request, en trois jobs parallèles : check, lint et contenu ; tests et simulation ; build puis E2E sous `/<dépôt>` (Playwright sans second build, `PLAYWRIGHT_PREBUILT=1`). Les E2E tournent en parallèle à 1 440 px ; à 1 280 px, seuls les tests étiquetés `@layout`. Une modification limitée à `docs/`, `AGENTS.md` ou `CLAUDE.md` saute ces jobs. Le job « Vérifications et tests » les agrège : c'est le contrôle obligatoire avant fusion. **Déploiement manuel uniquement** (`gh workflow run ci-pages.yml --ref main -f deploy=true`), sur demande explicite du créateur ; retour arrière en relançant le workflow sur un commit antérieur.
- Dépôt `https://github.com/BenCorb/la-republique-cest-moi`, site `https://bencorb.github.io/la-republique-cest-moi/`.
- **Classement en ligne (B-27)** : adresse du service fixée au build (`LEADERBOARD_URL`, défaut `https://classement.bencorb.com`, constante `__LEADERBOARD_URL__`) ; le service (`server/`) tourne sur le Raspberry Pi du créateur, déployé à la même révision que le site (il refuse les envois d’autres règles ou d’un autre catalogue). Ses tests unitaires tournent avec ceux du jeu (`tests/unit/leaderboard.test.ts`). Déploiement : [server/README.md](../server/README.md).

## 13. Limites connues et dette technique

État au tag `v1.0.0` (1 072 tests unitaires et de scénarios, 86 tests E2E, `RULES_VERSION = '0.52.0'`). Les limites propres à un système sont dans sa fiche.

- **Projection recalculée en entier** à chaque changement du contrôleur ; acceptable aux tailles mesurées (quelques ms), à mémoriser si le journal grossit.
- **Écriture de sauvegarde** : relit et valide la sauvegarde existante pour décider de la copie précédente.
- **Paquet client** : catalogue et Zod validés dans le navigateur ; une validation au seul build allégerait la page.
- **Tests dépendants du catalogue réel** (seuils de `real-catalog.test.ts`, seeds E2E) : un changement de tuning peut les faire échouer ; les ajuster consciemment, sans masquer un événement devenu inatteignable.
- **Messages d’invariants** en français libre, testés par fragments de texte ; un code structuré serait plus robuste.
- **Accessibilité** : tests clavier et rôles ARIA, sans audit automatisé (axe) ni lecteur d’écran ; zoom à 125 % non testé.
- **Environnement** : ne pas travailler dans un dossier synchronisé (iCloud Drive, Dropbox) ; il crée des copies « nom 2.ext » qui cassent les vérifications. Vérifier avec `find . -path ./node_modules -prune -o -name '* [0-9].*' -print`.

## 14. Historique

Décisions tâche par tâche, mesures et corrections des phases 0 à 3 : [archive/v1/ARCHITECTURE.md](archive/v1/ARCHITECTURE.md). Ne la lire que pour retrouver le pourquoi d’une règle ; une décision encore en vigueur doit figurer dans ce document ou dans une fiche.
