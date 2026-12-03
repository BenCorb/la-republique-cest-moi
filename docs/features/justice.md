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

- Moteur (`src/lib/game/engine/`) : `justice.ts`, `finance.ts` (fait du payer de sa poche), `rivals.ts` (scandales offensifs, B-34)
- Contenu (`src/lib/game/content/data/`) : `justice.json`, `data/events/justice.json`
- Projection (`src/lib/game/app/`, module `view/justice.ts`) : `JusticeView`, `CaseView`, `FactView`
- Interface (`src/lib/components/`) : `dashboard/Dashboard.svelte` (jauges, dossiers), `journal/Journal.svelte`
- Tests (`tests/`) : `unit/justice.test.ts`, `unit/capabilities.test.ts`, `unit/scandales-offensifs.test.ts`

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

### Scandales offensifs (B-34)

Décisions du créateur du 3 décembre 2026 ; code `engine/rivals.ts` (`leakDossier`, `fabricateScandal`, `scandalChances`), règles `rivals.json` › `scandals`. Deux cartes de plus dans la fiche d’un rival (Mon réseau › Rivaux), jamais contre un allié :

- **Fuiter un dossier** (10 temps, 5 influence) : sort le plus grave des dossiers mis au jour par l’enquête et pas encore sortis. Le rival perd 8 de poids par point de gravité ; il démissionne et quitte la vie publique selon la gravité (0, 15 ou 40 %, à coup sûr sous 10 de poids) ; un maire démissionnaire laisse sa succession au conseil (B-32). Une fuite rompt un pacte. **Retour de bâton** : 10 % plus 30 % du poids au-dessus de 50 (bornes 5-90) que la fuite remonte jusqu’au joueur (soutien des classes moyennes − 3, exposition + 6, rancune plus forte). Aucun fait au dossier du joueur.
- **Inventer un scandale** (15 temps, 20 000 € de budget politique, 5 influence) : marche contre n’importe quel rival, même sans dossier ; une affaire tirée du catalogue (`fabrications`). Elle lui coûte 18 de poids, sauf **démenti** : 25 % plus 40 % de sa compétence et 30 % de son poids au-dessus de 50, + 15 si les médias l’aiment (trait charisme, même caché), + 20 par affaire inventée dans les trois dernières années. Démentie, elle lui rend 6 de poids et coûte au joueur comme une fuite remontée. **Il s’en souvient dans tous les cas** (attitude − 15, − 25 démentie, souvenir) et sa riposte vient dans les deux trimestres. Délai de huit trimestres avant une nouvelle affaire contre le même rival.
- **Trace** : toute affaire inventée inscrit au dossier du joueur une **dénonciation calomnieuse** (`offense.false_accusation`, auteur le joueur, victime le rival), de gravité 2, 3 si elle a été démentie, + 1 après une autre dans les trois ans (plafond 3). Sa révélation est plus rapide qu’un fait ordinaire (3 % par point de gravité et par trimestre au lieu de 2) ; elle suit ensuite le parcours commun (enquête, procès, peines). Le paiement reste traçable : compléter le budget sur son argent personnel ajoute le fait de financement occulte ordinaire.
- **Rival blanchi** : quand ce fait est révélé, le rival encore actif reprend 15 de poids et garde une rancune de plus (− 20).
- **Garde-fous contre le joueur riche** : l’argent ne suffit pas, chaque affaire laisse un fait au dossier, le démenti et la gravité montent avec la récidive, et une affaire inventée affaiblit sans jamais faire tomber ; seule une vraie fuite peut pousser un rival à la démission.
- Projection : risques en niveaux (« Peut remonter jusqu’à vous », « Démenti possible »), dossier qui sortirait nommé sur la carte, dossiers sortis marqués « à la une ».

## Décisions provisoires à confirmer

- Scandales offensifs (B-34, décision déléguée, provisoire) : coûts des deux cartes, poids perdus, chances de démission, de retour de bâton et de démenti, gravités et vitesse de révélation de la dénonciation calomnieuse, délai de huit trimestres. La simulation d’équilibrage ne joue pas encore les cartes de rival.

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
- [x] Scandales offensifs (B-34) : fuite, affaire inventée, dénonciation calomnieuse, rival blanchi ; tests et fiche à jour
