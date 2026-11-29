# Justice et affaires

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Le cœur satirique : les actes douteux laissent des faits, qui peuvent devenir des dossiers à étapes (révélation, enquête, mise en examen, procès, appel) jusqu’à la relaxe ou la condamnation.

## Références

- GDD : §10.1 (affaires judiciaires), §4.2 (jauges d’exposition et de risque)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 (principes V1)
  - ARCHITECTURE §8.4 bis (registre des faits et jauges)
  - ARCHITECTURE §8.4 ter (dossiers judiciaires)
  - ARCHITECTURE §8.4 terdecies (capacités exigées par les infractions)

## Code

- Moteur (`src/lib/game/engine/`) : `justice.ts`
- Contenu (`src/lib/game/content/data/`) : `justice.json`, `data/events/justice.json`
- Projection (`src/lib/game/app/`, module `view/justice.ts`) : `JusticeView`, `CaseView`, `FactView`
- Interface (`src/lib/components/`) : `dashboard/Dashboard.svelte` (jauges, dossiers), `journal/Journal.svelte`
- Tests (`tests/`) : `unit/justice.test.ts`, `unit/capabilities.test.ts`

## État V1

- Cinq types d’affaires, dossiers simultanés y compris pour l’entourage ; défense, peines, inéligibilité, prison ferme terminale.
- Culpabilité et enquête restent des états distincts ; l’impunité n’est jamais garantie.

## Règles en vigueur

_Audit partiel (B-09, 29 novembre 2026) : registre des faits et financement occulte. Les étapes des dossiers seront condensées après la beta v2._

- **Faits** (`recordFact`, `engine/justice.ts`) : infraction, gravité 1 à 3, auteur, complices, fonds détournés (`divertedCents`, cumulés au bilan). Ils naissent seulement de choix d’événements ; aucune action ni démarche n’en inscrit. La capacité exigée par l’infraction se lit sur l’état (financement occulte : activité politique).
- **Risque judiciaire** (jauge cachée dans sa valeur exacte) : 8 points par point de gravité (50 % pour un complice), décroissant linéairement jusqu’à la prescription (24 trimestres), majoré jusqu’à + 50 % par l’exposition médiatique.
- **Révélation** : 2 % par point de gravité, majorés par l’exposition ; puis enquête (2 à 6 trimestres), classement sans suite (45 % − 10 % par point de gravité, + 20 % au maximum avec la défense), procès, condamnation (40 / 55 / 70 % selon la gravité, − 30 % de défense au maximum), appel. Peines : amende de 2 000 à 100 000 €, inéligibilité, prison avec sursis ou ferme possible à la gravité 3.
- **Entourage** : la mission « Désamorcer les ennuis » des affaires juridiques ajoute 5 points de défense par trimestre ; la trésorerie n’agit pas sur la justice.
- **Financement occulte** (`offense.illegal_financing`) : présent dans trois événements (finances, entourage, relations). D-04 demande qu’il naisse aussi du « payer de sa poche ».

## Décisions provisoires à confirmer

_À relever lors de l’audit (les « décisions déléguées, provisoires » des sections d’archive)._

## Limites connues

- Pas de trafic d’influence (après la V1).

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-04 (fait de financement occulte) → B-09 ; D-10 (affaires héritées) → B-13.
- [ ] Audit : règles en vigueur condensées ci-dessus (partiel : faits et financement occulte, B-09), décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [x] Plan B-09 (payer de sa poche) validé par le créateur le 29 novembre 2026 : courbe de gravité dans [economie-et-organisation](economie-et-organisation.md#plan-b-09-validé-par-le-créateur-29-novembre-2026)
- [ ] Mise en œuvre, tests et fiche à jour
