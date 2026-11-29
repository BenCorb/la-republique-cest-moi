# Patrimoine et train de vie

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Ce que devient l’argent personnel : actifs, revenus passifs, valeur nette, train de vie et ses effets sur le confort et la santé.

## Références

- GDD : §9.2 (patrimoine personnel)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 quater (patrimoine et train de vie)
  - ARCHITECTURE §8.4 septtrigesies (débouchés de l’argent)

## Code

- Moteur (`src/lib/game/engine/`) : `wealth.ts`
- Contenu (`src/lib/game/content/data/`) : `wealth.json`, `upgrades.json`
- Projection (`src/lib/game/app/`, module `view/wealth.ts`) : `WealthView`, `AssetView`
- Interface (`src/lib/components/`) : `wealth/Wealth.svelte`
- Tests (`tests/`) : `unit/wealth.test.ts`

## État V1

- Six actifs dont un média local ; trois trains de vie, le modeste gratuit.

## Règles en vigueur

- Un actif est une amélioration personnelle avec valeur de marché : revenu trimestriel proportionnel (rendement annuel / 4), réévaluation à chaque frontière (tendance, conjoncture, aléa, rare perte totale), revente à un pourcentage de la valeur (`upgrades.json`, `engine/wealth.ts`). Valeur nette = argent personnel + actifs.
- Train de vie payé chaque trimestre sur l’argent personnel ; impayé : stress (+ 6). Enfants à charge : 400 € par trimestre jusqu’à 20 ans.

### Audit des montants (B-08, état au 29 novembre 2026)

| Poste | Jeu | Écart au réel (début des années 2000) |
| --- | --- | --- |
| Train de vie modeste / confortable / fastueux (par trimestre) | 0 / 4 000 / 10 000 € | modeste gratuit (décision) ; ≈ 2 / ≈ 3 |
| Enfant à charge (par trimestre) | 400 € | ≈ 3 |
| Appartement en ville / maison de campagne | 60 000 / 120 000 € | ≈ 2 à 3 / ≈ 1,5 |
| Portefeuille, parts de PME | 10 000 / 30 000 € | ≈ 1 (montants libres en réalité) |
| Vignoble, fondation | 200 000 / 50 000 € | ≈ 3 / ≈ 5 à 10 |
| Média local / national | 250 000 / 600 000 € | ≈ 2 à 4 / ≈ 20 à 50 |
| Missions d’engagement (25–30 points) | 450 à 1 800 € | ≈ 1 (mi-temps au SMIC ≈ 1 300 € net par trimestre) |
| Héritage (populaire, moyenne, dynastie, bourgeoisie) | 600 / 4 000 / 12 000 / 50 000 € | ≈ 1 à 20 (relève de B-13) |

Problèmes relevés : PT-B02-011 (montants irréalistes) ; question B-02 « l’argent personnel a-t-il un usage intéressant ? » ; médias nationaux bradés ; aucun coût de la vie au-delà des enfants.

## Décisions provisoires à confirmer

- Prix, rendements et trains de vie V1 sans source : recalés par B-08.

## Limites connues

- Pas d’activités parallèles (consultant, auteur, chroniqueur) : après la V1.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10 ; D-11 (coût de la vie, prêt personnel) → B-08, B-09.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
