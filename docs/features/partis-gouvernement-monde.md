# Partis, gouvernement et monde politique

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

La France alternative qui vit sans le joueur : huit partis fictifs, contexte national, gouvernement et portefeuilles, carrière dans l’appareil, Matignon.

## Références

- GDD : §8.1, §8.2 (France alternative, évolution du monde)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 bis (partis et contexte national)
  - ARCHITECTURE §8.4 duotrigesies (carrière partisane)
  - ARCHITECTURE §8.4 tertrigesies (gouvernement et portefeuilles)
  - ARCHITECTURE §8.4 quatertrigesies (Matignon)

## Code

- Moteur (`src/lib/game/engine/`) : `world.ts` (dont `driftTrends`, B-23), `landscape.ts` (joueur locomotive et thèmes, B-23), `party.ts`, `government.ts`
- Contenu (`src/lib/game/content/data/`) : `world.json` (dont `rebatePercent` ; `startingGoverningParties`, `waves`, `shocks`, `themeOwners`, B-23), `balance.json` (`world`) ; dotation et rallonge : `balance.json` (`finance`), moteur `engine/finance.ts`
- Projection (`src/lib/game/app/`, module `view/world.ts`) : `WorldView`, `PollCurveView` (B-23), `PartyView`, `PartyCareerView`, `AdvanceOfferView`, `IndicatorView`
- Interface (`src/lib/components/`) : `tabs/FranceTab.svelte`, `world/PollCurve.svelte` (B-23), `career/PartyBoard.svelte`, `world/InstitutionsCard.svelte`
- Tests (`tests/`) : `unit/landscape.test.ts` (B-23), `unit/world.test.ts`, `unit/party.test.ts`, `unit/government.test.ts`

## État V1

- Huit ministères jouables plus le secrétariat d’État ; Premier ministre au plus en V1 ; président, gouvernement et cohabitation existent.

## Règles en vigueur

_Audit partiel (B-09, 29 novembre 2026) : carrière partisane et argent, à jour de B-09 ; accès à Matignon réglé en B-17. Le reste (monde, gouvernement) sera condensé après la beta v2._

- Huit partis fictifs (`world.json`), force de référence (`baseStrength`) de 3 à 25 ; la force sert aux intentions de vote (`partyPollShare`).
- **Partis vivants (B-23, `balance.world`, `world.json`)** :
  - départ : PS ou RPR au pouvoir selon la graine (`startingGoverningParties`), président du même bord (plus de cohabitation au départ) ; forces de départ à ± 2 de la référence, + 2 pour le parti au pouvoir ;
  - chaque parti a une **tendance** vers laquelle sa force revient (10 % de l’écart par trimestre, ± 1 d’aléa) ; s’y ajoutent, pour le parti au pouvoir, l’humeur (économie et climat social) et, pour tous, l’influence du joueur ;
  - **usure du pouvoir** : après 4 trimestres de grâce, le parti au pouvoir cède 1 point de tendance au premier opposant tous les 3 trimestres ; le compteur repart à chaque alternance ;
  - **vagues d’époque** (5, une fois au plus, de 1,7 à 2,1 % de chance par trimestre dans leur fenêtre, soit environ trois chances sur quatre par carrière) : poussée du Non (FN, 2001–2016, + 7), « ni gauche ni droite » (UDF, 2006–2020, + 14), vague verte (LVD, 2007–2024, + 8), colère à gauche (PCF, 2009–2022, + 5), révolte des ronds-points (CPNA, 2017–2030, + 5) ; les points viennent de partis désignés (`from`) ;
  - **secousses** : affaire (2,5 % par trimestre, − 3) et scission (0,8 %, − 5), sur un parti tiré selon sa tendance (jamais celui que dirige le joueur) ; ses deux voisins les plus proches sur les trois axes récupèrent les points ;
  - **retour borné** : au-delà de ± 5 de la référence, la tendance y revient d’un point par trimestre, sauf pendant une vague ; une vague laisse donc une marche ;
  - **joueur locomotive** : bonus de cible de son parti = (popularité − 50) × poids public / 300, borné à ± 10 ; poids public = influence / 4 (au plus 25) + rang du mandat principal / 2 + 15 (chef) ou 5 (cadre) ;
  - **thèmes imposés** : avec un poids public d’au moins 15, chaque promesse annoncée ou en cours donne + 1 (au plus + 3) aux partis qui possèdent son thème (`themeOwners`) ;
  - vagues et secousses s’inscrivent au journal ; intentions de vote relevées chaque trimestre (`world.polls`) et tracées dans La France (« Intentions de vote depuis 2000 »), avec le bandeau du parti au gouvernement.
- Mesure (40 carrières ambitieuses simulées, B-23) : environ 5 alternances par carrière ; un troisième parti (UDF, FN, LVD) passe en tête au moins une fois dans une carrière sur quatre et gouverne environ 3 % du temps.
- Carrière partisane (`engine/party.ts`, `balance.partyCareer`) :
  - militant à l’adhésion ;
  - cadre par opportunité : appui de l’appareil ≥ 40, 30 militants, quatre trimestres d’ancienneté, puis 25 % de chance par trimestre ;
  - chef après un congrès gagné (tous les douze trimestres ; chance de 5 à 50 %) ; chef contesté sous 25 d’appareil, renversé à 35 %.
  - Bonus d’investiture : cadre + 10, chef + 30.
- **Argent** (B-09, D-11 ; barèmes dans [economie-et-organisation](economie-et-organisation.md#financement-politique-b-09)) :
  - taille d’un parti selon ses intentions de vote (`partySize` : petit < 8 %, moyen 8–18 %, grand ≥ 18 %) ;
  - dotation trimestrielle au budget politique selon la taille et la place (adhérent, cadre, direction), triplée pendant une candidature investie par le parti ;
  - reversement d’une part des indemnités, taux propre à chaque parti (`world.json`, `rebatePercent` : de 5 % à 70 %) ;
  - « Solliciter une rallonge » (démarche au parti) : une dotation de plus, une fois tous les quatre trimestres, si l’appui de l’appareil atteint 30, au prix de 2 points d’appui.

- **Matignon** (`engine/government.ts`, `balance.government`, réglé en B-17) :
  - à la formation d’un gouvernement (législatives), le chef du parti majoritaire n’est appelé qu’avec une stature d’au moins 95 et une fois sur dix (`leaderPrimeMinisterStature`, `leaderPrimeMinisterPercent`) ; un ministre de stature 100 peut l’être à 3 % à chaque formation ou remaniement (`primeMinisterStature`, `primeMinisterChancePercent`) ;
  - à chaque formation ou remaniement, le Premier ministre en place n’est reconduit que quatre fois sur dix (`primeMinisterKeepPercent`) ; sinon il quitte Matignon (fin « remercié ») et redevient éligible à la formation suivante.

## Décisions provisoires à confirmer

- Partis vivants (B-23, décision déléguée, provisoire, à valider au playtest B-18) : tous les chiffres ci-dessus ; liste et dates des vagues ; partis propriétaires des thèmes ; président du même bord au départ ; le joueur impopulaire fait aussi baisser son parti (choix symétrique, cohérent avec « les pertes suivent le levier »).

- Accès à Matignon (B-17, décision déléguée, provisoire, à valider par le créateur) : cible d’environ une carrière persévérante (ambitieuse ou mixte) sur cinq à quatre, durée moyenne en poste de quelques années ; chiffres ci-dessus et mesure dans [equilibrage](equilibrage.md).

## Limites connues

- Carrière partisane sans scission ni création de parti (après la V1).

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-11 (dotation du parti, reversement des indemnités) → B-09.
- [ ] Audit : règles en vigueur condensées ci-dessus (partiel : carrière partisane et argent, B-09), décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [x] Plan B-09 (dotation, rallonge, reversement) validé par le créateur le 29 novembre 2026 : barèmes dans [economie-et-organisation](economie-et-organisation.md#plan-b-09-validé-par-le-créateur-29-novembre-2026)
- [ ] Mise en œuvre, tests et fiche à jour
- [x] B-23 (partis vivants) : départ tiré, tendances de fond, joueur locomotive, thèmes, courbe des intentions de vote ; tests et fiche à jour
- [x] Mise en œuvre B-09 (dotation, reversement, rallonge), tests et fiche à jour
