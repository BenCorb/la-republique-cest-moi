# Partis, gouvernement et monde politique

> Fiche de fonctionnalité — état au 3 décembre 2026 (B-37). **Statut beta : à auditer (carrière partisane à jour de B-36, Matignon à jour de B-37).** Modèle et mode d’emploi : [README](README.md).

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

- Moteur (`src/lib/game/engine/`) : `world.ts` (dont `driftTrends`, B-23), `landscape.ts` (joueur locomotive et thèmes, B-23), `crises.ts` (grandes crises, colère, cliquet, B-25), `party.ts` (congrès joué, B-36), `currents.ts` (courants, B-36), `government.ts`, `parliament.ts` (Assemblée et Matignon, B-37)
- Contenu (`src/lib/game/content/data/`) : `events/party.json` (décisions du congrès, B-36), `balance.json` (`partyCareer.congress`), `rivals.json` (`archetypes[].current`), `world.json` (dont `rebatePercent` ; `startingGoverningParties`, `waves`, `shocks`, `themeOwners`, B-23 ; `crises`, `crisisParties`, B-25), `balance.json` (`world`, `crises`), `events/crises.json` (krachs, cordon sanitaire), cartes de crise dans `actions.json` ; dotation et rallonge : `balance.json` (`finance`), moteur `engine/finance.ts`
- Projection (`src/lib/game/app/`, module `view/world.ts`) : `WorldView`, `PollCurveView` (B-23, plages des crises B-25), `CrisisView` (B-25), `PartyView`, `PartyCareerView`, `AdvanceOfferView`, `IndicatorView`
- Interface (`src/lib/components/`) : `tabs/FranceTab.svelte`, `world/PollCurve.svelte` (B-23), `tabs/PartyTab.svelte`, `career/PartyBoard.svelte`, `career/CongressBoard.svelte` (B-36), `people/RivalsBoard.svelte` (rival au parti), `world/InstitutionsCard.svelte`
- Tests (`tests/`) : `unit/landscape.test.ts` (B-23), `unit/crises.test.ts` (B-25), `unit/world.test.ts`, `unit/party.test.ts`, `unit/government.test.ts`, `unit/parliament.test.ts` (B-37)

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
- **Grandes crises (B-25, `engine/crises.ts`, `balance.crises`, `world.json` `crises`)** :
  - ouverture : jamais avant 2007 ; ensuite dès que le joueur tient une position de pouvoir (mandat principal de rang 40 ou plus : député, sénateur, gouvernement ; mairie d’une commune moyenne ; cadre ou chef de parti), et en tout cas à partir de 2015 ;
  - risque cumulatif : 2 ‰ à l’ouverture, + 1 ‰ par trimestre, plafond 50 ‰ ; retombe à zéro au krach, puis répit tiré de 24 à 32 trimestres compté depuis le krach ; une fois ouvert, le risque court même si le joueur perd sa position ;
  - catalogue (une fois au plus chacun, poids 12 − écart à l’année de référence, au moins 1, parmi les types ouverts) : prêts pourris (2008), dettes souveraines (2011), grande pandémie (2020), flambée des prix (2022), puis anticipation : bulle de l’IA (2031), choc climatique (2034), pénurie d’eau (2037) ;
  - arc en trois actes : krach (choc sur les indicateurs, de − 10 à − 20 d’économie, événement bloquant du type au début du trimestre suivant), récession (dérive trimestrielle, durée tirée de 4 à 10 trimestres selon le type), reprise (4 trimestres de remontée) ; l’effet `steerCrisis` avance ou prolonge la récession (jamais pendant la reprise) ou attise la colère ;
  - cartes de crise (contexte) : « Défendre un plan de relance » (gouvernement, récession − 1 trimestre), « Annoncer un tour de vis budgétaire » (gouvernement, + 1 trimestre, patronat et aisés contents), « Surfer sur la colère » (parti dans l’opposition, colère + 3), « Organiser une collecte solidaire » (colère − 2), et une carte locale par type pour les élus ; au krach, le joueur choisit : mesure d’urgence (gouvernement), défendre ou dénoncer le gouvernement, appel à l’union nationale (repli) ;
  - indice de colère = écart sous 50 de l’économie + écart sous 50 du climat social + colère attisée ; à partir de 25, le parti au pouvoir cède 1 point de tendance par tranche de 10, au plus 2 par trimestre, répartis à la plus forte moyenne entre FN (poids 3), PCF et LTI (poids 1) ; vrai aussi hors crise ; pendant une crise, ces partis échappent au retour borné ;
  - effet cliquet : à la fin d’une crise, chaque bénéficiaire rend la moitié de ses gains aux partis qui les ont perdus ; l’autre moitié s’ajoute à sa force de référence (la référence du retour borné devient base + marche) ;
  - cordon sanitaire : au-delà de 20 % pour le Front du Non, carte « Courtiser les électeurs du Front du Non » et événement d’accord local pendant une campagne ; au-delà de 24 %, proposition d’alliance nationale au chef de parti ;
  - La France : carte « Conjoncture et colère » (acte en cours sur trois étapes, tampon de l’acte, risque dit en trois niveaux flous, colère sociale en quatre niveaux, Front du Non et cordon sanitaire, crises passées) et plages ocre des crises sur la courbe des intentions de vote ; au journal, une phrase par acte.
- Mesure (40 carrières ambitieuses simulées, B-23) : environ 5 alternances par carrière ; un troisième parti (UDF, FN, LVD) passe en tête au moins une fois dans une carrière sur quatre et gouverne environ 3 % du temps.
- Carrière partisane (`engine/party.ts`, `balance.partyCareer`) :
  - militant à l’adhésion, avec 8 points d’appui de l’appareil (référence d’un adhérent : 20 ; passe d’équilibrage du 1er décembre 2026) ;
  - cadre par opportunité : appui de l’appareil ≥ 40, 30 militants, quatre trimestres d’ancienneté, puis 25 % de chance par trimestre ;
  - chef après un congrès gagné (tous les douze trimestres ; chance de 5 à 50 %) ; chef contesté sous 25 d’appareil **ou si sa motion est battue**, renversé à 35 %.
- **Vie du parti (B-36, décisions du créateur du 3 décembre 2026 : congrès joué en décisions, courants, rival interne ; tout dans Mon parti, au format carte)** :
  - **courants** : trois par parti, un par posture de candidature, mêmes noms partout : les Légitimistes (appareil), le Grand Rassemblement (rassemblement), le Sursaut (rupture). Poids publics (somme 100) tirés à l’adhésion (45 / 35 / 20 de référence, ± 6 selon le parti, plancher 10) ; le plus lourd tient la direction ;
  - **décision du congrès**, au début du trimestre du congrès, selon le rang (chaque motion, candidature ou ligne tenue coûte 1 à 4 de stress, le buffet en rend 3) : militant ou cadre, signer la motion d’un courant ou « rester près du buffet » ; candidat, « la nuit des synthèses » : aller au vote, négocier une synthèse (+ 5 de chance, le rival au parti ne mobilise plus contre vous mais gagne 4 de poids ; nommé s’il existe), ou se retirer contre une place au secrétariat national (pas de défaite, + 6 d’appareil, + 3 d’influence) ; chef, ouvrir la direction à la minorité (risque de renversement divisé par deux) ou tenir la ligne ;
  - **vote des motions** à la fin du trimestre : chaque courant pèse son poids, plus l’apport du joueur à sa motion (appareil / 10 + militants / 50), plus celui du rival au parti à la sienne (poids / 6, nul sous pacte ; rallié, il pousse la vôtre), plus un aléa de ± 8 ; la motion en tête gagne 6 points pris aux autres. Motion signée gagnante : + 3 d’appareil ; battue : − 3 ;
  - la candidature porte la motion de sa ligne : sa chance gagne 40 % de l’écart entre le poids du courant et 33 ; candidatures closes pendant le trimestre du congrès ;
  - **rival interne** : le rival au parti (B-33, numéro 2) porte la motion du courant de son archétype (notable et technocrate : Grand Rassemblement ; baron : Légitimistes ; jeune loup et tribun : Sursaut). Sa carte est dans Mon parti ;
  - **durée** : pas de tirage d’événement ordinaire pendant les deux trimestres d’avant (campagne des motions), celui du congrès et les deux d’après (trêve) : le congrès en tient lieu ; l’ancien événement tiré au hasard « Congrès de votre parti » et la « fronde au bureau national » du chef sont retirés (la fronde devient la décision du chef au congrès) ;
  - Mon parti : carte « Congrès et courants » (échéance, ce qui s’y jouera ; fiche avec la salle des motions, l’appréciation d’une candidature et le dernier vote), une carte par courant (poids, direction, votre courant, motion du rival), puis la carte du rival au parti ; journal : motion signée et résultat du vote.
  - Bonus d’investiture : cadre + 10, chef + 30.
- **Argent** (B-09, D-11 ; barèmes dans [economie-et-organisation](economie-et-organisation.md#financement-politique-b-09)) :
  - taille d’un parti selon ses intentions de vote (`partySize` : petit < 8 %, moyen 8–18 %, grand ≥ 18 %) ;
  - dotation trimestrielle au budget politique selon la taille et la place (adhérent, cadre, direction), doublée pendant une candidature investie par le parti ;
  - reversement d’une part des indemnités, taux propre à chaque parti (`world.json`, `rebatePercent` : de 5 % à 70 %) ;
  - « Solliciter une rallonge » (démarche au parti) : une dotation de plus, une fois tous les quatre trimestres, si l’appui de l’appareil atteint 30, au prix de 2 points d’appui.

- **Matignon** (`engine/government.ts`, `balance.government`, réglé en B-17) :
  - à la formation d’un gouvernement (législatives), le chef du parti majoritaire n’est appelé qu’avec une stature d’au moins 85 et une fois sur dix (`leaderPrimeMinisterStature`, `leaderPrimeMinisterPercent` ; passe d’équilibrage du 1er décembre 2026, provisoire : avant, stature 95, devenue presque inaccessible après les rendements décroissants des soutiens) ; un ministre de stature 100 peut l’être à 3 % à chaque formation ou remaniement (`primeMinisterStature`, `primeMinisterChancePercent`) ;
  - à chaque formation ou remaniement, le Premier ministre en place n’est reconduit que quatre fois sur dix (`primeMinisterKeepPercent`) ; sinon il quitte Matignon (fin « remercié ») et redevient éligible à la formation suivante.
- **Matignon joué (B-37, décisions du créateur du 3 décembre 2026 : vraie fin de partie, sans présidentielle ; règles de l’Assemblée dans [institutions](institutions.md#règles-en-vigueur))** :
  - le Premier ministre tient la majorité : ses cartes « Remanier », « Déjeuner de la majorité », « Discours de politique générale » et « Arbitrer » ressoudent la cohésion ; trois cartes nouvelles : « Engager la responsabilité du gouvernement (49.3) » (le texte en discussion passe sans vote, la censure est votée dans la foulée ; stabilité − 6, cohésion − 8), « Poser la question de confiance » (une fois tous les huit trimestres) et « Demander la dissolution » (législatives anticipées deux trimestres plus tard ; gagnées, il reste à Matignon) ;
  - devant une motion de censure, une décision au début du trimestre du vote : discours de combat (10 voix, stress), concessions aux hésitants (22 voix, 4 d’influence, appareil − 2) ou menace de dissolution (15 voix ; si la censure passe, le président dissout à coup sûr) ;
  - **renversé** (censure ou confiance refusée), il perd Matignon (« gouvernement renversé ») et n’entre pas dans le gouvernement suivant ; remercié, battu ou renversé, une décision au trimestre suivant, « La passation de pouvoirs » : rester dans l’arène (influence + 3, appareil + 3), écrire ses mémoires et quitter la vie politique (30 000 €, fin de carrière comme une retraite) ou donner des conférences grassement payées (50 000 €, influence − 3) ;
  - bilan : chaque passage à Matignon (durée, textes adoptés dont 49.3, censures surmontées, confiances obtenues, fin) est gardé, affiché dans l’onglet Le Gouvernement et en une ligne « À Matignon » du parcours au bilan de fin de carrière.

## Décisions provisoires à confirmer

- Parlement et Matignon (B-37, décision déléguée, provisoire, à valider au playtest) : tous les chiffres de l’Assemblée et de Matignon ; mémoires qui terminent la carrière ; conférences sans fin de carrière. Mesure de durée : voir la pull request B-37 (`npm run balance:probe -- 60 big ambitious,mixed,mixed-ps,mixed-lvd`).

- Vie du parti (B-36, décision déléguée, provisoire, à valider au playtest) : noms et devises des trois courants, communs à tous les partis ; tous les chiffres ci-dessus ; cinq trimestres sans événement ordinaire autour de chaque congrès pour garder la durée ; démarches « Voter avec la direction au bureau fédéral » et « Signer une tribune dissidente » (ex-motions, renommées pour ne pas se confondre avec les motions du congrès). Mesure (`npm run balance:probe -- 60 big …`, 60 carrières par profil, moyenne puis médiane, 3 décembre 2026), avant → après : ambitieuse 113 / 117 → 112 / 112 min (119 → 115 décisions) ; mixte 84 / 91 → 78 / 82 min (104 → 94) ; mixte PS 84 / 89 → 84 / 87 min ; mixte LVD 84 / 88 → 80 / 84 min ; aucune erreur. Avec un seul trimestre calme de chaque côté, la carrière mixte gagnait 4 à 5 minutes ; sans stress au congrès, les carrières encartées vivaient plus longtemps (moins d’événements qui usent), d’où un peu de stress sur chaque motion signée, candidature et ligne tenue.

- Grandes crises (B-25, décision déléguée, provisoire, à valider au playtest B-18) : tous les chiffres ci-dessus ; position de pouvoir (mairie d’une commune moyenne, la plus grande taille du jeu, pour « grande ville » ; cadre de parti pour « cadre national ») ; répit compté depuis le krach ; colère active aussi hors crise ; seuils du cordon (20 % et 24 %) ; ton des textes de crise à relire en jeu. Mesure (150 carrières, toutes stratégies, graine `b25`, 1er décembre 2026), sans crise → avec : grandes crises par carrière 0 → 1,8 en moyenne (aucune dans 11 % des carrières, une dans 27 %, deux dans 35 %, trois ou quatre dans 27 %) ; pic du Front du Non 20 % → 25 % en médiane (p90 25 → 30 %) ; alternances 4,5 → 5,4 ; durée estimée inchangée (63 min en médiane) ; aucune erreur ni violation d’invariant.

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
- [x] B-25 (grandes crises) : risque cumulatif, catalogue, arc en trois actes, colère, effet cliquet, cordon sanitaire, conjoncture dans La France ; tests et fiche à jour
- [x] Mise en œuvre B-09 (dotation, reversement, rallonge), tests et fiche à jour
- [x] B-36 (vie du parti) : courants, congrès joué en décisions, rival interne dans Mon parti ; tests et fiche à jour
