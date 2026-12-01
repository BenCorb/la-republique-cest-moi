# Groupes de soutien et base militante

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Popularité auprès des groupes électoraux, appuis d’influence (militants, appareil, affaires) et base militante qui grandit, s’active ou s’use.

## Références

- GDD : §4.4 (groupes de soutien), §5.2
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 quinquies (groupes et popularité)
  - ARCHITECTURE §8.4 unvicies (militants organiques)
  - ARCHITECTURE §8.4 septvicies (leviers de la base militante)

## Code

- Moteur (`src/lib/game/engine/`) : `supports.ts`, `activists.ts`
- Contenu (`src/lib/game/content/data/`) : `supports.json`
- Projection (`src/lib/game/app/`, module `view/supports.ts`, `view/organisation.ts`) : `SupportsView`, `SupportGroupView`, `ActivistsView`, `ActivistLeverView`
- Interface (`src/lib/components/`) : `career/SupportsCard.svelte`, `organisation/Organisation.svelte`
- Tests (`tests/`) : `unit/supports.test.ts`, `unit/activists.test.ts`

## État V1

- Six groupes : trois électoraux pondérés dans la popularité, trois d’influence sans voix.

## Règles en vigueur

_À condenser lors de l’audit : les règles et chiffres actuels, tirés du code et des sections d’archive ci-dessus, de façon à ne plus avoir besoin de l’archive._

- **Rendements décroissants** (1er décembre 2026) : plus un groupe électoral vous soutient, moins un gain d’activité y compte (100 % sous 20, jusqu’à 15 % à partir de 80) ; notoriété en racine carrée de l’influence. Détail et mesures : [equilibrage](equilibrage.md).
- **Appareil du parti** (passe d’équilibrage du 1er décembre 2026, provisoire) : l’adhésion apporte 8 points d’appui (3 avant) et la référence d’un adhérent passe à 20 (15 avant, soit le seuil d’investiture locale, `investitureMinApparatus`) : un adhérent qui ne fait rien pour le parti finit désormais au-dessus du seuil, au lieu d’y rester collé ; il l’atteint en environ sept trimestres au lieu de douze. Les mandats ajoutent toujours 4 points de référence chacun.

## Décisions provisoires à confirmer

- Forme d’interface des leviers militants (P3-32) à juger en jeu.
- Seuils et parts des rendements décroissants des soutiens électoraux : délégué, provisoire ([equilibrage](equilibrage.md)).

## Limites connues

- Recrues militantes d’un scrutin tranché au second tour non comptées.

## Chantier beta

- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
