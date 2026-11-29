# Création de partie, profil et premiers pas

> Fiche de fonctionnalité. **Statut beta : nom et accord (B-07) ; emploi selon le parcours (B-10) ; origines (B-13) à venir.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Le point de départ : origine sociale, profession, terrain d’engagement, territoire, ambition de départ, famille ; puis des objectifs guidés dans une vraie carrière.

## Références

- GDD : §3 (personnage et création), §3.3 (famille)
- DESIGN : §4.1 (accueil et création)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 nonies (origines, professions, famille)
  - ARCHITECTURE §8.4 novodecies (terrain d’engagement)
  - ARCHITECTURE §8.4 quindecies (territoire)
  - ARCHITECTURE §8.4 sextrigesies (ambition de départ)
  - ARCHITECTURE §8.4 quadragesies (premiers pas guidés)

## Code

- Moteur (`src/lib/game/engine/`) : `state.ts` (`createGame`), `identity.ts` (nom, accord), `family.ts`, `territory.ts`, `ambition.ts`
- Contenu (`src/lib/game/content/data/`) : `profiles.json`, `world.json` (`names`)
- Projection (`src/lib/game/app/`, module `view/creation.ts`) : `ProfileOptionView`, `RegionOptionView`, `TerritoryView`, `FirstStepsView`, `creationOptions`
- Interface (`src/lib/components/`) : `shell/HomeScreen.svelte`, `shell/CreationScreen.svelte`, `shell/FirstSteps.svelte`
- Tests (`tests/`) : `unit/identity.test.ts`, `unit/family.test.ts`, `unit/territory.test.ts`, `unit/ambition.test.ts`, `unit/engagement.test.ts`, `unit/state.test.ts`, `e2e/home.e2e.ts`

## État V1

- Âge de départ fixe à 25 ans (P3-06 abandonnée).
- Région choisie, département et commune fictive tirés ; ambition rappelée au dossier et jugée au bilan, sans bonus.

## Règles en vigueur

_Condensé partiel : seule l’identité (B-07) est auditée ; le reste de la création le sera avec B-13._

- **Nom et accord** (B-07, D-09) : l’écran de création commence par le prénom, le nom et l’accord (« Féminin » ou « Masculin », pas d’option neutre). Une proposition est tirée d’emblée ; « Tirer un autre nom » en tire une autre à l’accord choisi ; changer d’accord change le prénom tant qu’il n’a pas été modifié. Un champ laissé vide est tiré au lancement. Saisie nettoyée : espaces resserrés, 40 caractères au plus, sans accolade, barre ni chevron.
- Tirage seedé sur un générateur dérivé (`seed#identite#N`) : rejouer la seed redonne le même nom (le bilan rejoue aussi l’identité), et le nom ne décale aucun autre tirage.
- Le nom figure dans la bande d’identité de l’en-tête, le profil (onglet Trimestre), la nécrologie du bilan (`{name}`) et le carnet des carrières.
- Tous les textes qui parlent du joueur s’accordent : notation `{masculin|féminin}` dans le catalogue, le moteur et la projection, résolue à l’affichage (règles d’écriture : fiche [evenements-et-contenu](evenements-et-contenu.md)).

## Décisions provisoires à confirmer

- Proposition tirée à l’ouverture de la création, accord compris ; le joueur peut tout changer (décision déléguée, provisoire).
- Le nom choisi n’a aucun effet de jeu (décision déléguée, provisoire).

## Limites connues

- Pas de déménagement ni de parachutage (après la V1).

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10, fait : les offres d’emploi dépendent du terrain d’engagement, de l’origine et du parcours politique (fiche [patrimoine](patrimoine.md)) ; D-09 (nom, accord) → B-07, fait ; D-10 (origines) → B-13.
- [x] Nom, accord et tirage seedé à la création (B-07)
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
