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

- Moteur (`src/lib/game/engine/`) : `justice.ts`, `finance.ts` (fait du payer de sa poche)
- Contenu (`src/lib/game/content/data/`) : `justice.json`, `data/events/justice.json`
- Projection (`src/lib/game/app/`, module `view/justice.ts`) : `JusticeView`, `CaseView`, `FactView`
- Interface (`src/lib/components/`) : `dashboard/Dashboard.svelte` (jauges, dossiers), `journal/Journal.svelte`
- Tests (`tests/`) : `unit/justice.test.ts`, `unit/capabilities.test.ts`

## État V1

- Cinq types d’affaires, dossiers simultanés y compris pour l’entourage ; défense, peines, inéligibilité, prison ferme terminale.
- Culpabilité et enquête restent des états distincts ; l’impunité n’est jamais garantie.

## Règles en vigueur

_Audit partiel (B-09, 29 novembre 2026) : registre des faits et financement occulte. Les étapes des dossiers seront condensées après la beta v2._

- **Faits** (`recordFact`, `engine/justice.ts`) : infraction, gravité 1 à 3, auteur, complices, fonds détournés (`divertedCents`, cumulés au bilan). Ils naissent de choix d’événements, d’une étape payée de sa poche (B-09) et d’un emploi de complaisance (B-10) ; `eventId` désigne alors l’action, l’amélioration ou l’offre d’emploi concernée. La capacité exigée par l’infraction se lit sur l’état (financement occulte : activité politique).
- **Risque judiciaire** (jauge cachée dans sa valeur exacte) : 8 points par point de gravité (50 % pour un complice), décroissant linéairement jusqu’à la prescription (24 trimestres), majoré jusqu’à + 50 % par l’exposition médiatique.
- **Révélation** : 2 % par point de gravité, majorés par l’exposition ; puis enquête (2 à 6 trimestres), classement sans suite (45 % − 10 % par point de gravité, + 20 % au maximum avec la défense), procès, condamnation (40 / 55 / 70 % selon la gravité, − 30 % de défense au maximum), appel. Peines : amende de 2 000 à 100 000 €, inéligibilité, prison avec sursis ou ferme possible à la gravité 3.
- **Entourage** : la mission « Désamorcer les ennuis » des affaires juridiques ajoute 5 points de défense par trimestre ; la trésorerie n’agit pas sur la justice.
- **Financement occulte** (`offense.illegal_financing`) : trois événements (finances, entourage, relations), et **payer de sa poche** (B-09, D-04 ; `engine/finance.ts`, `pocketFact`) :
  - complément exact du budget politique sur l’argent personnel, inscrit comme fait du joueur, sans fonds détournés ;
  - gravité 1 sous 5 000 €, 2 jusqu’à 30 000 €, 3 au-delà ; + 1 pendant une candidature en cours ; + 1 après deux faits de financement occulte dans les huit derniers trimestres ; plafond 3 ;
  - une trésorerie en poste retire un point (minimum 1) ; les affaires juridiques ajoutent 5 points de défense ;
  - l’avertissement est qualitatif (`pocketWarning`), sans probabilité de poursuite.
- **Emploi fictif d’un emploi de complaisance** (B-10, D-05 ; `engine/employment.ts`) : le joueur en est l’auteur, sans complice ; un fait au premier trimestre travaillé puis tous les quatre trimestres, de la gravité de l’offre (1 ou 2), avec un an de salaire en fonds détournés. La capacité « embauche réelle » des événements ne s’applique pas : l’emploi est bien réel, c’est le travail qui ne l’est pas. Fiche [patrimoine](patrimoine.md).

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
- [x] Mise en œuvre B-09 (fait du payer de sa poche), tests et fiche à jour
