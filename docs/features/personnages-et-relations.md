# Personnages nommés et relations

> Fiche de fonctionnalité. **Statut beta : catalogue de noms élargi (B-07) ; reste à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Les figures persistantes : alliés, rivaux, dirigeants ; traits en partie cachés, liens orientés, vieillissement et mémoire des actes.

## Références

- GDD : §6.1 (un moteur commun), §6.3
- DESIGN : §4.5
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 ter (personnages et relations)
  - ARCHITECTURE §8.3 septies (adversaires récurrents)

## Code

- Moteur (`src/lib/game/engine/`) : `characters.ts`, `identity.ts` (tirage des noms)
- Contenu (`src/lib/game/content/data/`) : `cast.json`, `traits.json`, `world.json` (`names`)
- Projection (`src/lib/game/app/`, module `view/people.ts`) : `PersonView`
- Interface (`src/lib/components/`) : `people/RelationsPanel.svelte`, `common/Avatar.svelte`
- Tests (`tests/`) : `unit/characters.test.ts`, `unit/rivals.test.ts`, `unit/identity.test.ts`

## État V1

- Un rival peut réapparaître d’un scrutin à l’autre ; aucun personnage décédé candidat.

## Règles en vigueur

_Condensé partiel : seuls les noms (B-07) sont audités._

- **Catalogue de noms** (B-07, D-09 ; `world.json`, `names`) : 152 prénoms féminins, 151 masculins et 203 noms de famille, dans des proportions proches de la population française, sans lien avec les générations : environ 80 % de prénoms et de noms anciens ou régionaux (bretons, alsaciens, basques, corses, occitans, flamands), puis des origines maghrébine (environ 8 %), ibérique et italienne, d’Afrique subsaharienne, antillaise, d’Europe de l’Est, d’Arménie et d’Asie. Les noms de famille de la distribution fixe en sont retirés, pour éviter les homonymes.
- Un personnage généré (dirigeant, successeur, famille) tire un prénom de l’un ou l’autre genre et un nom, **indépendamment de son rôle, de ses traits et de ses affaires**, sans homonyme parmi les personnages existants (homonyme d’un personnage parti en dernier recours).
- **Personnalités réelles exclues** (`names.excluded`) : 92 noms complets et 64 noms de famille de figures politiques, syndicales et patronales nationales, de 1970 à nos jours. Une combinaison exclue n’est jamais tirée ; un nom de famille exclu ne peut pas entrer au catalogue ; la distribution fixe (`cast.json`) ne peut contenir ni l’un ni l’autre (validation du contenu).

## Décisions provisoires à confirmer

- Composition du catalogue et de la liste d’exclusion (décision déléguée, provisoire) : proportions estimées, à relire par le créateur ; le personnage généré n’a pas de genre enregistré (ses textes restent neutres).

## Limites connues

- Têtes de liste anonymes hors adversaire du joueur.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-09 (diversité des noms) → B-07, fait.
- [x] Catalogue de noms élargi et exclusion des personnalités réelles (B-07)
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
