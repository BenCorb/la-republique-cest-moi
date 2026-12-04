# Entourage, recrutement et délégation

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer ; lecture des effets faite (B-12, en revue).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Les postes clés (cabinet, communication, trésorerie, conseil politique, affaires juridiques) : recherche, vérification, salaire, missions et qualité des conseils.

## Références

- GDD : §5.3 (délégation), §6.2 (postes clés), §6.3 (informations partielles)
- DESIGN : §4.5
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 octies (entourage et délégation)
  - ARCHITECTURE §8.4 duovicies, §8.4 tervicies (recrutement I et II)
  - ARCHITECTURE §8.4 sexvicies (issue du recrutement dans la note)
  - ARCHITECTURE §8.4 terdecies (embauche familiale)

## Code

- Moteur (`src/lib/game/engine/`) : `staff.ts`, `recruitment.ts`, `forecast.ts` (lecture des effets, B-12)
- Contenu (`src/lib/game/content/data/`) : `entourage.json`
- Projection (`src/lib/game/app/`, module `view/entourage.ts`) : `EntourageView`, `PostView`, `StaffPersonView`, `CandidateView`, `PostSearchView`, `HireOfferView`
- Interface (`src/lib/components/`) : `entourage/EntouragePanel.svelte`
- Tests (`tests/`) : `unit/staff.test.ts`, `unit/recruitment.test.ts`, `unit/recruitment-search.test.ts`

## État V1

- Recherche, vérification, acceptation selon salaire et attractivité ; issue annoncée dans la note de cabinet.

## Règles en vigueur

_À condenser lors de l’audit : les règles et chiffres actuels, tirés du code et des sections d’archive ci-dessus, de façon à ne plus avoir besoin de l’archive._

- **Lecture des effets de l’agenda (B-12, D-03)** : chaque poste lit des grandeurs (`balance.json`, `forecast.quantities`) — conseil politique : influence et soutiens ; communication : exposition ; trésorerie : gains de budget et d’argent ; direction de cabinet : stress et santé ; affaires juridiques : préparation de la défense. Un titulaire en poste, quelle que soit sa mission, chiffre la fourchette et la resserre vers le côté favorable selon sa compétence (le tirage suit) ; sans titulaire, l’agenda n’en donne que la direction et l’intensité. Règles détaillées : fiche [agenda](agenda.md#effets-incertains-et-prévision-par-lentourage-b-12-d-03). Le conseil sur les choix d’événements (`adviceCategories`, précision selon la compétence) reste distinct.
- **Temps rendu (playtest 0.3.0, décision du créateur du 4 décembre 2026)** : une mission qui libère l’agenda rend un temps modulé par la compétence, arrondi au multiple de 5 inférieur et d’au moins 5 (`missionTimeBonus`, `engine/staff.ts`), pour que le temps libéré se joue toujours en cartes.
- **Recrutement en tableau (playtest 0.3.0)** : les candidats d’un poste sont comparés dans un tableau (`entourage/CandidatesTable.svelte`) : nom, âge et traits connus, compétence, demande, vérification du dossier et entretien en boutons-icônes. La ligne choisie ouvre l’offre : profil, contre-proposition et références éventuelles, sélecteur à trois crans (basse, normale, généreuse, plus « sa contre-proposition » s’il en a fait une) avec salaire et intérêt estimé du cran, un seul bouton « Faire l’offre ».

## Décisions provisoires à confirmer

_À relever lors de l’audit (les « décisions déléguées, provisoires » des sections d’archive)._

## Limites connues

- Pas de délégation complète des tâches de l’organisation, de débauchage par un rival ni de réputation d’employeur (après la V1).

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-03 (prévision par poste) → B-12 (fait, en revue ; audit complet de la fiche à venir).
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
