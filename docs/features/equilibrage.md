# Équilibrage et simulation

> Fiche de fonctionnalité. **Statut beta : rapport de contenu livré (B-08) ; équilibrage de la beta v2 fait (B-17) ; leviers de progression et issues contrastées (B-24) ; à confirmer par le playtest B-18.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Mesurer avant d’ajuster : lots de carrières seedées par stratégie, durée active estimée, répétitions, causes de fin, seeds problématiques.

## Références

- GDD : §16 (équilibrage et validation)
- DESIGN : —
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §11.1 bis (simulateur, première mesure)
  - ARCHITECTURE §8.4 undecies (P3-09, premier volet)
  - ARCHITECTURE §8.4 quaterquadragesies (P3-09, second volet)
  - PLAYTEST (archive) : protocole P3-09

## Code

- Moteur (`src/lib/game/engine/`) : tout le moteur via `simulation/index.ts` ; leviers : `levers.ts` (`leverContext`, `leveredAction`, `actionLevers`) ; issues : `forecast.ts` (`drawOutcome`, `outcomeValue`)
- Contenu (`src/lib/game/content/data/`) : `balance.json` (dont `levers` et `outcomes`, B-24), phrases d’issue par thème (`actions.json`, `themes[].outcomes`) et chiffres des catalogues
- Projection (`src/lib/game/app/view-model.ts`) : —
- Interface (`src/lib/components/`) : —
- Tests (`tests/`) : `unit/levers.test.ts`, `unit/simulation.test.ts`, `unit/content-economy.test.ts`, `scenarios/economy-origins.test.ts` ; `npm run simulate`, `npm run benchmark`, `npm run content:report`

## État V1

- Lots de 2 500 carrières (500 par stratégie) au second volet de P3-09 ; aucun plafond ni violation.

## Règles en vigueur

- `npm run simulate` : lots seedés par stratégie (`prudent`, `ambitious`, `patrimonial`, `mixed`, `random-valid`), rapport JSON ou CSV, `problemSeeds` en échec.
- `npm run content:report` (B-08, D-12 ; `content/report.ts`, `--format json` ou texte) mesure le catalogue sans le faire échouer :
  - rendement moyen par point de temps de chaque action de l’agenda et de chaque format (budget, argent personnel, influence, soutiens, exposition ; coûts déduits ; bonus de contexte exclus) ;
  - médianes et maximums par thème de l’agenda et par type de carte ;
  - volumes de cartes par thème et par type (une famille compte pour une carte) ;
  - montants au-delà de la fourchette habituelle (`balance.economy.moneyBands`) ;
  - cartes de rotation plus rentables que la meilleure « toujours là » de leur thème, sur au moins une mesure.
- Les bornes strictes des fourchettes et la croissance des barèmes (formats, paliers, trains de vie, recherches, salaires) sont vérifiées par `content:validate`.
- Mesure du recalage B-08 (`--runs 50 --seed b08 --strategy all`, 29 novembre 2026), avant → après :
  - 50 carrières terminées, aucune plafonnée, en erreur ni en violation ;
  - durée active estimée médiane : 65 → 62 min ;
  - budget politique final médian : ≈ 14 900 € → ≈ 309 000 € ; argent personnel final médian : ≈ 499 000 € → ≈ 1 340 000 € ;
  - Matignon comme plus haut mandat : 9 → 15 carrières sur 50, à surveiller en B-17 (accès à Matignon) ;
  - stratégie patrimoniale : trimestres avec production suspendue (médiane) 8 → 200, à cause d’un attaché de presse non payé (voir [economie-et-organisation](economie-et-organisation.md)).
- Mesure du financement politique B-09 (mêmes paramètres, 29 novembre 2026), avant (`main` après B-08) → après :
  - 50 carrières terminées, aucune plafonnée, en erreur ni en violation ;
  - durée active estimée médiane : 62 → 63 min ;
  - budget politique final médian : ≈ 309 000 € → ≈ 1 279 000 € (mixte : ≈ 174 000 € → ≈ 2 746 000 €, rallonges et dotation triplée en campagne) ; argent personnel final médian : ≈ 1 340 000 € → ≈ 1 197 000 € (reversements) ;
  - stratégie patrimoniale : trimestres avec production suspendue (médiane) 200 → 8. La dotation n’y est pour rien (elle n’adhère à aucun parti) : la stratégie se sépare désormais d’un élément aux charges impayées et n’achète que ce qu’elle peut entretenir quatre trimestres (décision du créateur) ; les 8 trimestres restants sont ceux des premiers achats ;
  - Matignon comme plus haut mandat : 15 → 7 carrières sur 50, ministère 5 → 9 ; écart à surveiller en B-17 (petit lot, tirages décalés par les nouvelles démarches) ;
  - le payer de sa poche et le prêt personnel ne sont joués par aucune stratégie : seuls les tests les mesurent.
- Mesure des cartes B-16b (`--runs 50 --seed b08 --strategy all`, 29 novembre 2026), avant (`main` après B-16a) → après : 50 carrières terminées, aucune plafonnée, en erreur ni en violation ; durée active estimée médiane 62 → 61 min ; trimestres joués (médiane) 182 → 196 ; mandats tenus (médiane) 15 → 15 ; Matignon comme plus haut mandat 17 → 17 carrières sur 50 (écart déjà présent sur `main`, à trancher en B-17). Les stratégies ne jouent les nouvelles cartes que lorsqu’elles sont tirées.
- Équilibrage B-17 (`--runs 250 --seed b17 --strategy all`, 29 novembre 2026), avant (`main` après B-19) → après :
  - 250 carrières terminées, aucune plafonnée, en erreur ni en violation ;
  - **Matignon** comme plus haut mandat : 64 → 15 carrières sur 250, soit 64 → 15 carrières persévérantes sur 100 (ambitieuse 27 → 5 sur 50, mixte 37 → 10 sur 50) ; ministère 23 → 71. Avant, le chef du parti majoritaire était appelé une fois sur deux à chaque législatives, sans condition de stature quand il était déjà ministre, et le Premier ministre restait en place tant que son parti gouvernait (jusqu’à 29 ans dans le lot `b08`). Règles retenues : [partis-gouvernement-monde](partis-gouvernement-monde.md) ;
  - **durée** active estimée médiane : 61 → 63 min (p10 40 → 44, p90 96 → 106) ; prudente 54 → 50, patrimoniale 54 → 58, aléatoire 58 → 58, ambitieuse 82 → 93, mixte 87 → 93. Les carrières persévérantes vivent plus longtemps sans l’usure de Matignon (âge de fin médian de l’ambitieuse 60 → 70 ans) et dépassent un peu les 90 minutes ;
  - **emploi** : la prudente et la patrimoniale signent désormais un mi-temps quand l’argent manque (trimestres travaillés, médiane : prudente 11, patrimoniale 170) ;
  - **origines** (après) : mandats tenus (médiane) de 14 à 16, campagnes gagnées de 8 à 10, gouvernement atteint dans 24 à 27 carrières sur 63, Matignon de 2 à 5 ; argent personnel final médian ≈ 1 303 000 € (milieu populaire), ≈ 1 505 000 € (classe moyenne), ≈ 2 692 000 € (grande bourgeoisie), ≈ 2 483 000 € (dynastie). L’écart tient à l’argent, pas à la carrière : la patrimoniale du milieu populaire travaille 240 trimestres (médiane), celle de la grande bourgeoisie 56 ; la prudente 38 contre 0. Chaque origine reste jouable jusqu’au sommet, conformément à D-10 ;
  - lot de référence `--runs 50 --seed b08` : Matignon 15 → 4 sur 50, durée médiane 63 → 66 min ;
  - chiffres provisoires de B-09 (plafond des dons), B-10 (emploi), B-12 (entourage), B-13 (revenus de famille, héritages, bonus d’origine) et B-15 (fusions) mesurés dans ce lot sans écart bloquant et laissés inchangés : ils restent provisoires jusqu’au playtest B-18.
- **Leviers de progression (B-24, idées 1 à 3 du créateur, 1er décembre 2026)** : `engine/levers.ts`, `balance.levers` (délégué, provisoire sauf mention).
  - Six niveaux par source, multiplicateur `curvePercent` : ×1, ×1,5, ×2,5, ×4, ×7, ×12 (exemple de la synthèse des retours). Sources : **palier militant** (le rang du palier, de « Quelques fidèles » à « Organisation nationale ») ; **influence** (seuils 0, 50, 150, 400, 1 000, 2 500) ; **rang** (plus haut mandat en cours ou place au parti : seuils 0, 10, 30, 40, 60, 80 sur le rang du catalogue, soit conseiller municipal ou régional 1, maire ou cadre du parti 2, parlementaire ou secrétaire d’État 3, ministre ou chef du parti 4, Matignon 5) ; **presse** (meilleure relation avec un média : seuils −100, 20, 35, 50, 70, 90).
  - Source d’un gain : Terrain → militants (créateur) ; Médias et Parti → influence (créateur), sauf l’influence → rang (pas de boucle influence → influence) ; ailleurs, influence → rang, budget politique → influence, argent personnel → rang (plutôt que le patrimoine, pour éviter la boucle argent → argent), soutiens → rang, exposition → presse.
  - **Pertes** (créateur) : le même levier que les gains (une perte de soutien d’un reportage, une fourchette d’influence qui peut être négative).
  - **Garde-fous** : soutiens, exposition et préparation de campagne, jauges plafonnées, au plus ×2 (`gaugeMaxPercent`) ; stress, santé, défense, indicateurs, forces des partis et coûts restent ceux du catalogue ; démarches, financements et emploi exclus ; le bonus de terrain du palier militant (P3-19) reste à part, non multiplié ; niveaux lus au début du trimestre (stables pendant la planification).
  - **Campagne par le terrain** (idée 1) : pendant une candidature, une carte Terrain sans effet de préparation propre ajoute un point de préparation par tranche de 15 points de temps (au moins un), multiplié par le levier militant ; le porte-à-porte et le meeting de campagne gardent le leur, multiplié, sans autre point de préparation (ni ce point, ni le bonus de palier militant : une seule pastille de préparation).
  - **Affichage** : la carte montre ses gains déjà multipliés ; sa fiche dit le levier en clair (« Levier ×2,5 grâce à votre base militante (section implantée) : soutiens »), dans la lecture de l’entourage, sans infobulle native.
- **Issues contrastées (B-24, idée 2 ; forme décidée par le créateur)** : une activité dont un gain est incertain (influence, argent, soutien, exposition) tire son issue après le levier : **heureux hasard** 15 % (gains ×2), **raté** 15 % (aucun gain), normale sinon (`balance.outcomes`, délégué, provisoire). La préparation de campagne, exacte à la prévision, suit aussi l’issue (×2 ou rien ; décision du créateur du 1ᵉʳ décembre 2026). Les pertes, le stress et la santé ne changent pas. La prévision compte le raté (un gain incertain ne finance rien d’avance). Phrase satirique par thème (trois par issue et par thème, `themes[].outcomes`), au journal et en tête de la note de cabinet ; la fiche d’une carte annonce l’effet des issues sans leur probabilité (information cachée).
- Mesure B-24 (`--runs 250 --seed b17 --strategy all`, 1er décembre 2026), avant (`main` après B-23) → après :
  - 250 carrières terminées, aucune plafonnée, en erreur ni en violation ;
  - **durée** active estimée médiane 66 → 65 min (p90 101 → 101) ; trimestres joués (médiane) 181 → 180 ;
  - **montée** (nouvelle mesure du simulateur, `turnsToFirstMandate`, `turnsToGovernment`) : premier mandat 5 → 5 trimestres (médiane), p90 58 → 36 ; entrée au gouvernement (carrières qui y arrivent) p10 47 → 34, médiane 70 → 70 ; ambitieuse 60 → 50 ;
  - **Matignon** comme plus haut mandat 11 → 19 sur 250, soit 19 carrières persévérantes sur 100 (ambitieuse 3 → 10 sur 50, mixte 8 → 9) : dans la cible de B-17 (une sur cinq à une sur quatre) ; secrétariat d’État 18 → 32, maire 54 → 36 ;
  - **ressources finales** (médiane) : influence ≈ 1 480 → ≈ 2 350 (p90 ≈ 2 340 → ≈ 7 770) ; budget politique ≈ 1,18 → ≈ 2,35 M€ ; argent personnel ≈ 1,58 → ≈ 2,09 M€ ;
  - la courbe ne raccourcit pas la carrière, que l’âge de fin borne (médiane 75 → 74 ans) : la durée reste l’affaire du playtest B-18.
- **Rendements décroissants des soutiens (retour du créateur du 1er décembre 2026 : « 90 % des classes populaires en 4 ans sans mandat »)** : le premier palier vient vite, chaque palier suivant demande plus d’efforts.
  - Un gain de soutien **électoral** apporté par une activité ne compte plus qu’à une part de sa valeur selon le niveau du groupe au début du trimestre : 100 % sous 20, 75 % de 20 à 34, 50 % de 35 à 49, 35 % de 50 à 64, 25 % de 65 à 79, 15 % à partir de 80 (`balance.supports.climb`). Il s’ajoute au levier (`leveredAction`, `supportClimb`) : la carte montre le gain réel et sa fiche dit en clair quels groupes sont freinés (« Soutien déjà acquis, plus long à faire grandir : classes populaires (gains à 35 %) »). Les pertes, les appuis d’influence (militants, appareil, affaires), les événements, la presse et les promesses ne changent pas.
  - **Un seul chiffre net sur la carte (B-31, N5a, décision du créateur du 3 décembre 2026)** : la fiche de la carte ne montre plus le levier puis la part freinée (« ×2 … gains à 35 % ») mais un chiffre par grandeur ; un groupe électoral déjà acquis a son propre chiffre, levier et rendement décroissant composés (« classes populaires : ×0,7 (soutien déjà acquis) »). Une seule fonction du moteur calcule ce chiffre (`supportGainPercent`), pour la carte comme pour la résolution ; les deux barèmes restent distincts dans `balance.json`, les fusionner en une seule courbe changerait l’équilibrage (non fait).
  - **Notoriété** (référence électorale vers laquelle les soutiens reviennent) : racine carrée de l’influence au lieu d’un point par 5 d’influence, toujours plafonnée à 30 (`influencePerPoint` = 1) : 100 d’influence donnent 10 points (20 avant), 400 en donnent 20, 900 le plafond (150 avant).
- Mesure des rendements décroissants (règles 0.63.0, 1er décembre 2026), avant (`main` après #101) → après :
  - à 4 ans de carrière (trimestre 16), lot de 270 carrières ambitieuses, mixtes et aléatoires encartées au PCF, au PS ou sans étiquette : popularité p10 30 → 25, médiane 41 → 31, p90 50 → 40, maximum 59 → 49 ; aucune carrière « Solide » (50 et plus) contre 27 ; classes populaires médiane 44 → 34, maximum 89 → 64 ; influence inchangée (médiane ≈ 110) ;
  - lot `--runs 250 --seed b17 --strategy all` : 250 carrières terminées, aucune plafonnée, en erreur ni en violation ; popularité au sommet de la carrière médiane 66 → 63, p90 84 → 74 ; finale médiane 58 → 56 ; premier mandat 5 → 5 trimestres (médiane) ; entrée au gouvernement médiane 66 → 90 trimestres (p10 31 → 50) ; Matignon 6 → 8, ministère 92 → 82 sur 250 ; durée active estimée médiane 63 → 65 min ; mandats tenus (médiane) 14 → 14.
- **Passe d’équilibrage globale (1er décembre 2026, règles 0.65.0)** : demandée par le créateur sur toute la carrière. Mesures : `npm run balance:probe` (`scripts/balance-probe.ts`, neuf profils de 30 carrières : les cinq stratégies, plus l’ambitieuse imposée au PCF et à l’UDF, la mixte imposée au PS et à LVD ; relevés à 4, 10 et 20 ans de carrière) et le lot de référence `--runs 250 --seed b17 --strategy all`. Règles :
  - **Train de vie incompressible** (décision du créateur : à 0 €, l’emploi ne servait à rien) : spartiate 1 200 €, modeste 2 700 €, confortable 9 000 €, fastueux 30 000 € par trimestre ; repli sur ce que l’argent couvre. Détail : [patrimoine](patrimoine.md) ;
  - **Appareil** : adhésion + 8 (+ 3 avant), référence d’un adhérent 20 (15, le seuil d’investiture locale). Détail : [soutiens-et-militants](soutiens-et-militants.md) ;
  - **Matignon** : stature du chef du parti majoritaire 85 (95 avant), toujours une fois sur dix ;
  - **Dotation du parti** : direction 4 000 / 8 000 / 15 000 € (6 000 / 12 000 / 25 000 €), × 2 en campagne investie (× 3) ;
  - **Simulateur** : toutes les stratégies signent un mi-temps quand leurs revenus réguliers (indemnités, revenu de famille) ne couvrent pas leur train de vie et que leur réserve tombe sous huit trimestres, et le quittent quand leurs indemnités le couvrent deux fois ; repliées faute d’argent, elles reviennent au train de vie naturel de leur origine avec dix trimestres d’avance.
- Mesure de la passe globale (avant : `main` après #106 ; après : règles 0.65.0), 270 carrières de la sonde sauf mention :
  - **argent personnel** (médiane) : à 4 ans de carrière ≈ 42 500 → ≈ 32 500 € (classe moyenne ≈ 13 000 → ≈ 11 700 €, milieu populaire ≈ 3 800 → ≈ 7 100 €, en travaillant désormais : la moitié des carrières a un emploi à 4 ans, contre moins d’une sur cinq) ; à 10 ans ≈ 177 000 → ≈ 151 000 € ; à 20 ans ≈ 750 000 → ≈ 547 000 €. Sans emploi ni mandat, une carrière de la classe moyenne est à sec en un an et demi ; un mi-temps au SMIC ne couvre pas le modeste du milieu populaire (spartiate ou plein temps) ;
  - **budget politique** (médiane) : à 10 ans ≈ 201 000 → ≈ 140 000 € ; à 20 ans ≈ 1 051 000 → ≈ 609 000 € ; final du lot `b17` ≈ 1,70 → ≈ 1,33 M€. Les chefs de grand parti restent riches (ambitieuse à 20 ans ≈ 2,6 → ≈ 2,2 M€) : il manque des dépenses qui comptent en fin de carrière, ce qu’un réglage de chiffres ne règle pas ;
  - **appareil** (médiane) : à 4 ans 21 → 24 ; investitures accordées 67 → 68 % (ambitieuse 73 → 76 %) ; l’aléatoire, qui ne travaille pas son parti, reste à 13 % ;
  - **montée** : premier mandat 5 → 5 trimestres (médiane) ; Parlement atteint par 187 → 182 carrières sur 270 ; gouvernement 115 → 117, entrée médiane 90 → 90 trimestres (lot `b17` : p90 150 → 130) ;
  - **Matignon** : 6 → 15 carrières sur 270 ; carrières persévérantes (ambitieuse et mixte, au grand parti) 6 → 15 sur 90 ; lot `b17` 8 → 22 sur 250, soit 8 → 22 carrières persévérantes sur 100 (ambitieuse 2 → 10, mixte 6 → 12) : environ une sur cinq, dans la cible de B-17. Les petits partis (PCF, UDF, LVD) n’y arrivent presque jamais (0 à 2 sur 30), faute de gouverner ;
  - **durée** active estimée (lot `b17`) : médiane 65 → 65 min, p90 99 → 109 ; ambitieuse 84 → 106, mixte 88 → 91, prudente 49 → 47. L’allongement de l’ambitieuse ne vient pas des règles : avant, une ambitieuse de la grande bourgeoisie ou d’une dynastie tombée au modeste n’en remontait jamais et mourait d’épuisement vers 65 ans (déclassement, + 3 de stress par trimestre) ; elle revient désormais à son train de vie (fin à 74 ans au lieu de 65, morts d’épuisement 23 → 8 sur 50). La durée réelle d’une carrière persévérante est donc plutôt de 100 à 110 minutes estimées : à trancher au playtest B-18 ;
  - aucune carrière plafonnée, en erreur ni en violation (250 et 270).
- Le scénario `economy-origins` vérifie que des carrières du milieu populaire et de la grande bourgeoisie restent complètes et peuvent être élues.
- Dernier rapport (29 novembre 2026, B-16b) ; le prêt personnel de 100 000 € y figure au-delà de la fourchette habituelle des actions, comme attendu pour un emprunt :
  - deux montants d’événement au-delà de la fourchette habituelle (`chain.developer_opening`, `mandate.lobby_breakfast` : 40 000 €) ;
  - aucune rotation au-dessus de sa référence « toujours là » : les treize mesures héritées de la V1 ont été recalées en B-16b (marché, club de football, vidéo, direct, meeting holographique, livre-programme, émission de divertissement, subvention municipale, mécénat), avec une référence du catalogue pour les grandeurs qu’aucune « toujours là » du thème ne produit.

## Décisions provisoires à confirmer

- Tous les réglages du rush sont des décisions déléguées, à confirmer par le grand playtest chronométré (cible 60–90 minutes).
- B-17, décision déléguée, provisoire : Matignon atteint par environ une carrière persévérante sur cinq (cible retenue : une sur cinq à une sur quatre), Premier ministre reconduit quatre fois sur dix ; à valider par le créateur.
- B-17, décision déléguée, provisoire : seuils d’emploi des stratégies (mi-temps sous 30 000 €, démission à partir de 150 000 €).
- B-24, délégué, provisoire : courbe, seuils, sources hors des règles du créateur, plafond doux ×2, campagne par le terrain (1 point par 15 points de temps), chances et effets des issues (15 %, ×2 ; 15 %, rien), phrases d’issue par thème plutôt que par carte. Le haut de la distribution de l’influence s’envole (p90 × 3) : à surveiller au playtest B-18.
- Rendements décroissants des soutiens (1er décembre 2026), délégué, provisoire : seuils et parts (20/35/50/65/80 ; 75/50/35/25/15 %), restriction aux gains électoraux des activités, notoriété en racine carrée de l’influence. À juger au playtest B-18.
- B-17 : les carrières ambitieuses et mixtes sont estimées à 93 minutes, un peu au-delà de la cible ; la médiane de toutes les stratégies (63 min) y est. À trancher au playtest B-18 (moins d’interruptions, trimestres plus rapides ou vie plus courte, question 4 du protocole B-02).
- Passe globale du 1er décembre 2026, délégué, provisoire : montants des trains de vie, appareil à l’adhésion et référence, stature du chef pour Matignon, dotation de direction et multiplicateur de campagne, politique d’emploi et de train de vie du simulateur. À juger au playtest B-18 ; la durée des carrières persévérantes (≈ 100 à 110 min estimées) dépasse la cible.

## Limites connues

- La durée humaine n’a pas encore été chronométrée.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-10, D-11 (écart entre origines, nouveaux barèmes), accès à Matignon → B-17.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [x] B-17 : simulation sur les nouvelles règles, écart entre origines mesuré, accès à Matignon réglé (provisoire), durée mesurée ; tests et fiche à jour
- [ ] Mise en œuvre, tests et fiche à jour
