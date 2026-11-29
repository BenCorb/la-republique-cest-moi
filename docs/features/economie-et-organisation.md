# Ressources, économie et organisation

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Influence, budget politique et argent personnel ; les améliorations de l’organisation qui produisent à partir du trimestre suivant et coûtent des charges.

## Références

- GDD : §4.1 (ressources), §5.2 (améliorations et organisation)
- DESIGN : §4.5 (organisation et entourage)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.1, §8.1 bis, §8.1 ter (économie, producteurs, départ d’un élément)
  - ARCHITECTURE §8.3 duodecies (budget politique)

## Code

- Moteur (`src/lib/game/engine/`) : `economy.ts`, `selectors.ts`
- Contenu (`src/lib/game/content/data/`) : `upgrades.json`, `balance.json`
- Projection (`src/lib/game/app/`, module `view/organisation.ts`) : `ResourceView`, `ProducerView`, `OrganisationGroupView`, `UpgradeView`
- Interface (`src/lib/components/`) : `organisation/Organisation.svelte`, `common/ResourceTile.svelte`, `common/ResourceIcon.svelte`, `shell/HeaderStat.svelte`
- Tests (`tests/`) : `unit/economy.test.ts`, `unit/organisation.test.ts`

## État V1

- Trois ressources jamais fusionnées ; achat en T, production en T+1 ; charges impayées : production suspendue.
- Affichage regroupé par définition, départ d’un exemplaire possible.

## Règles en vigueur

- Trois ressources en centimes entiers (budget politique, argent personnel) et en points (influence), jamais fusionnées ; départ : 100 € de budget, 3 000 € d’argent personnel (`balance.json`), modifiés par l’origine et l’engagement (`profiles.json`).
- Chaque trimestre : indemnités des mandats (`career.json`), production et charges des améliorations (`upgrades.json`), salaires de l’équipe payés **sur le budget politique** (`entourage.json`, courbe de salaire selon la compétence dans `balance.json`), cotisations (1,50 € par militant) et frais logistiques des paliers militants (30 € à 2 000 €). Charge impayée : production suspendue.

### Audit des montants (B-08, état au 29 novembre 2026)

Montants par trimestre, tels qu’au catalogue. « Écart » : ordre de grandeur du réel au début des années 2000 divisé par la valeur du jeu (estimation d’audit, sources dans le plan B-08).

| Poste | Jeu | Écart au réel |
| --- | --- | --- |
| Député : indemnité personnelle / budget politique | 15 000 € / 2 500 € | ≈ 1 / ≈ 7 (frais de mandat ≈ 16 000 €, sans crédit collaborateurs) |
| Sénateur | 15 000 € / 2 000 € | ≈ 1 / ≈ 8 |
| Maire : personnel / budget | 3 000 € / 600 € | ≈ 2 à 3 / à définir (pas d’équivalent direct) |
| Conseil régional / municipal (personnel) | 1 500 € / 300 € | ≈ 3 / ≈ 1 |
| Secrétariat d’État, ministère, Matignon (personnel) | 21 000 / 24 000 / 36 000 € | ≈ 1,5 (barème d’avant août 2002) à 2 (après) |
| Salaires de l’équipe (compétence de référence 60) | 1 000 à 1 500 € (× 1,3) | ≈ 6 (constat B-02) |
| Recherche de candidats (simple, ciblée, chasseur) | 800 / 3 000 / 10 000 € | ≈ 2 à 3 |
| Améliorations de l’organisation (permanence : 1 500 € puis 200 €/trim.) | — | ≈ 3 à 10 |
| Collectes (modeste, soutenue, majeure) | gain 100–400 / 600–1 500 / 2 500–6 000 € | ≈ 5 à 10 |
| Meetings (salle des fêtes, congrès, Zénith) | 300 / 1 500 / 6 000 € | ≈ 3 / ≈ 5 / ≈ 10 |
| Tracts (15 points) | 20 € | ≈ 10 |
| Remboursement de campagne (municipales, sénatoriales, législatives, régionales) | 800 / 500 / 1 500 / 1 000 € | ≈ 10 à 20 ; les sénatoriales ne sont pas remboursées en réalité |
| Cotisation par militant / frais des paliers | 1,50 € / 30 à 2 000 € | ≈ 3 à 5 |

Problèmes relevés : montants éloignés du réel pour un trimestre de trois mois (PT-B02-011) ; écarts **non uniformes** (indemnités personnelles parlementaires proches du réel, dépenses politiques 5 à 20 fois trop basses) : un facteur global unique déséquilibrerait le personnel et le politique ; pas de frais de mandat ni de crédit collaborateurs du député ; pas d’outil pour mesurer le rendement des actions (`content:report` absent).

## Décisions provisoires à confirmer

- Tous les montants V1 sont des hypothèses du rush, sans source : recalés par B-08.

## Limites connues

_Aucune relevée à la V1._

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-04 (payer de sa poche, plafond des dons) → B-09 ; D-11 (montants, financement politique) → B-08, B-09.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
