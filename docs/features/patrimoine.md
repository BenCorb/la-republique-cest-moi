# Patrimoine et train de vie

> Fiche de fonctionnalité. **Statut beta : montants recalés (B-08), prêt personnel (B-09) ; emploi (B-10) et origines (B-13) à venir.** Modèle et mode d’emploi : [README](README.md).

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
- Interface (`src/lib/components/`) : `wealth/Wealth.svelte` (dont « Emprunts »)
- Tests (`tests/`) : `unit/wealth.test.ts`

## État V1

- Six actifs dont un média local ; trois trains de vie, le modeste gratuit.

## Règles en vigueur

- Un actif est une amélioration personnelle avec valeur de marché : revenu trimestriel proportionnel (rendement annuel / 4), réévaluation à chaque frontière (tendance, conjoncture, aléa, rare perte totale), revente à un pourcentage de la valeur (`upgrades.json`, `engine/wealth.ts`). Valeur nette = argent personnel + actifs.
- **Prêt personnel** (B-09, D-11, démarches « Emprunts » du patrimoine) : 10 000, 30 000 ou 100 000 €, un seul à la fois, accordé avec une indemnité ou un patrimoine au moins double du montant ; 1,75 % par trimestre (environ 7 % par an) en huit échéances constantes sur l’argent personnel, à partir du trimestre suivant (30 000 € : 4 052 € par trimestre). Une échéance impayée ajoute 10 % de pénalité, 4 de stress et − 2 de soutien des milieux d’affaires ; au troisième impayé, le bien le moins cher est saisi et vendu au prix de revente, le surplus revient à l’argent personnel. La valeur nette ne déduit pas les dettes (décision déléguée, provisoire). Détail : [economie-et-organisation](economie-et-organisation.md#financement-politique-b-09).
- Train de vie payé chaque trimestre sur l’argent personnel ; impayé : retour au modeste et stress (+ 6). Le modeste est gratuit (D-11, contrôlé par la validation) : les revenus affichés sont ce qui reste une fois la vie courante payée. Enfants à charge : 1 500 € par trimestre jusqu’à 20 ans.
- Barème réaliste (B-08, [décision 0003](../decisions/0003-bareme-realiste.md)), par trimestre ou à l’achat :

| Poste | Montant |
| --- | --- |
| Train de vie modeste / confortable / fastueux | 0 / 9 000 / 30 000 € |
| Appartement en ville / maison de campagne (charges) | 150 000 € (1 500 €) / 200 000 € (2 500 €) |
| Portefeuille, parts de PME | 10 000 / 50 000 € |
| Vignoble, fondation (charges) | 600 000 € (9 000 €) / 300 000 € (6 000 €) |
| Média local / national (charges) | 1 000 000 € (10 000 €) / 15 000 000 € (50 000 €) |
| Think tank (charges) | 2 500 € (400 €) |
| Missions d’engagement (25 à 30 points) | 450 à 1 800 €, inchangées (mi-temps au SMIC ≈ 1 300 € net) |
| Vacances, défense en justice, mécénat | 2 500 / 5 000 / 20 000 € |
| Héritage : populaire / classe moyenne / dynastie / grande bourgeoisie | 1 500 / 10 000 / 30 000 / 125 000 € ; la grande bourgeoisie démarre avec 37 500 € de plus |

## Décisions provisoires à confirmer

- Les prix des biens sont des estimations des prix de 2000. Les héritages et l’argent de départ des origines suivent seulement la hausse des prix (× 2,5) : leur refonte relève de B-13.
- Événements : argent personnel × 2 ; montants au-delà de la fourchette habituelle signalés par `content:report`.

## Limites connues

- Pas d’activités parallèles (consultant, auteur, chroniqueur) : après la V1.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10 ; D-11 (coût de la vie, prêt personnel) → B-08, B-09.
- [x] Audit des montants (B-08) et recalage sur le barème réaliste
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
