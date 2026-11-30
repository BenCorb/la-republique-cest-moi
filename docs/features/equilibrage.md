# Équilibrage et simulation

> Fiche de fonctionnalité. **Statut beta : rapport de contenu livré (B-08) ; équilibrage de la beta v2 fait (B-17), à confirmer par le playtest B-18.** Modèle et mode d’emploi : [README](README.md).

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

- Moteur (`src/lib/game/engine/`) : tout le moteur via `simulation/index.ts`
- Contenu (`src/lib/game/content/data/`) : `balance.json` et chiffres des catalogues
- Projection (`src/lib/game/app/view-model.ts`) : —
- Interface (`src/lib/components/`) : —
- Tests (`tests/`) : `unit/simulation.test.ts`, `unit/content-economy.test.ts`, `scenarios/economy-origins.test.ts` ; `npm run simulate`, `npm run benchmark`, `npm run content:report`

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
- Le scénario `economy-origins` vérifie que des carrières du milieu populaire et de la grande bourgeoisie restent complètes et peuvent être élues.
- Dernier rapport (29 novembre 2026, B-16b) ; le prêt personnel de 100 000 € y figure au-delà de la fourchette habituelle des actions, comme attendu pour un emprunt :
  - deux montants d’événement au-delà de la fourchette habituelle (`chain.developer_opening`, `mandate.lobby_breakfast` : 40 000 €) ;
  - aucune rotation au-dessus de sa référence « toujours là » : les treize mesures héritées de la V1 ont été recalées en B-16b (marché, club de football, vidéo, direct, meeting holographique, livre-programme, émission de divertissement, subvention municipale, mécénat), avec une référence du catalogue pour les grandeurs qu’aucune « toujours là » du thème ne produit.

## Décisions provisoires à confirmer

- Tous les réglages du rush sont des décisions déléguées, à confirmer par le grand playtest chronométré (cible 60–90 minutes).
- B-17, décision déléguée, provisoire : Matignon atteint par environ une carrière persévérante sur cinq (cible retenue : une sur cinq à une sur quatre), Premier ministre reconduit quatre fois sur dix ; à valider par le créateur.
- B-17, décision déléguée, provisoire : seuils d’emploi des stratégies (mi-temps sous 30 000 €, démission à partir de 150 000 €).
- B-17 : les carrières ambitieuses et mixtes sont estimées à 93 minutes, un peu au-delà de la cible ; la médiane de toutes les stratégies (63 min) y est. À trancher au playtest B-18 (moins d’interruptions, trimestres plus rapides ou vie plus courte, question 4 du protocole B-02).

## Limites connues

- La durée humaine n’a pas encore été chronométrée.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-10, D-11 (écart entre origines, nouveaux barèmes), accès à Matignon → B-17.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [x] B-17 : simulation sur les nouvelles règles, écart entre origines mesuré, accès à Matignon réglé (provisoire), durée mesurée ; tests et fiche à jour
- [ ] Mise en œuvre, tests et fiche à jour
