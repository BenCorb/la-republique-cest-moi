# Équilibrage et simulation

> Fiche de fonctionnalité. **Statut beta : rapport de contenu livré (B-08) ; équilibrage de la beta v2 en B-17.** Modèle et mode d’emploi : [README](README.md).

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
- Le scénario `economy-origins` vérifie que des carrières du milieu populaire et de la grande bourgeoisie restent complètes et peuvent être élues.
- Dernier rapport (29 novembre 2026, B-16b) ; le prêt personnel de 100 000 € y figure au-delà de la fourchette habituelle des actions, comme attendu pour un emprunt :
  - deux montants d’événement au-delà de la fourchette habituelle (`chain.developer_opening`, `mandate.lobby_breakfast` : 40 000 €) ;
  - aucune rotation au-dessus de sa référence « toujours là » : les treize mesures héritées de la V1 ont été recalées en B-16b (marché, club de football, vidéo, direct, meeting holographique, livre-programme, émission de divertissement, subvention municipale, mécénat), avec une référence du catalogue pour les grandeurs qu’aucune « toujours là » du thème ne produit.

## Décisions provisoires à confirmer

- Tous les réglages du rush sont des décisions déléguées, à confirmer par le grand playtest chronométré (cible 60–90 minutes).

## Limites connues

- La durée humaine n’a pas encore été chronométrée.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-10, D-11 (écart entre origines, nouveaux barèmes), accès à Matignon → B-17.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
