# Personnages nommés et relations

> Fiche de fonctionnalité. **Statut beta : catalogue de noms élargi (B-07), rivaux incarnés (B-33) ; reste à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Les figures persistantes : alliés, rivaux, dirigeants ; traits en partie cachés, liens orientés, vieillissement et mémoire des actes.

## Références

- GDD : §6.1 (un moteur commun), §6.3
- DESIGN : §4.5
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 ter (personnages et relations)
  - ARCHITECTURE §8.3 septies (adversaires récurrents)

## Code

- Moteur (`src/lib/game/engine/`) : `characters.ts`, `identity.ts` (tirage des noms), `rivals.ts` (rivaux incarnés, B-33)
- Contenu (`src/lib/game/content/data/`) : `cast.json`, `traits.json`, `world.json` (`names`), `rivals.json`, `events/rivals.json`, cartes `rival.*` d’`actions.json`
- Projection (`src/lib/game/app/`, modules `view/people.ts`, `view/rivals.ts`) : `PersonView`, `RivalsView`
- Interface (`src/lib/components/`) : `people/RelationsPanel.svelte`, `people/RivalsBoard.svelte` (Mon réseau › Rivaux), `common/Avatar.svelte`
- Tests (`tests/`) : `unit/characters.test.ts`, `unit/rivals.test.ts` (adversaires récurrents), `unit/rivals-incarnes.test.ts` (B-33), `unit/identity.test.ts`

## État V1

- Un rival peut réapparaître d’un scrutin à l’autre ; aucun personnage décédé candidat.

## Règles en vigueur

_Condensé partiel : seuls les noms (B-07) sont audités._

- **Catalogue de noms** (B-07, D-09 ; `world.json`, `names`) : 152 prénoms féminins, 151 masculins et 203 noms de famille, dans des proportions proches de la population française, sans lien avec les générations : environ 80 % de prénoms et de noms anciens ou régionaux (bretons, alsaciens, basques, corses, occitans, flamands), puis des origines maghrébine (environ 8 %), ibérique et italienne, d’Afrique subsaharienne, antillaise, d’Europe de l’Est, d’Arménie et d’Asie. Les noms de famille de la distribution fixe en sont retirés, pour éviter les homonymes.
- Un personnage généré (dirigeant, successeur, famille) tire un prénom de l’un ou l’autre genre et un nom, **indépendamment de son rôle, de ses traits et de ses affaires**, sans homonyme parmi les personnages existants (homonyme d’un personnage parti en dernier recours).
- **Personnalités réelles exclues** (`names.excluded`) : 92 noms complets et 64 noms de famille de figures politiques, syndicales et patronales nationales, de 1970 à nos jours. Une combinaison exclue n’est jamais tirée ; un nom de famille exclu ne peut pas entrer au catalogue ; la distribution fixe (`cast.json`) ne peut contenir ni l’un ni l’autre (validation du contenu).

### Rivaux incarnés (B-33, décisions du créateur du 3 décembre 2026)

- **Trois arènes, un rival actif au plus dans chacune**, à un poste réel des arènes du joueur : la commune (le maire sortant, visible dès le départ ; s’il tombe, celui qui dispute la mairie au joueur devenu maire), la circonscription (l’adversaire des premières législatives, député s’il a gagné), le parti (un numéro 2 tiré quand le joueur devient cadre ou chef). Carte dans Mon réseau › Rivaux : nom, parti, poste, visée, archétype, posture, attitude et poids en niveaux, traits et dossiers (cachés : « ? » et « Dossier scellé »).
- **Archétypes satiriques** (`rivals.json`) : notable, jeune loup, baron, technocrate, tribun ; chacun a son poids de départ, ses manœuvres préférées et sa façon de se laisser négocier, rallier ou humilier. Le genre du rival, déduit de son prénom, règle les accords de ces textes.
- **Manœuvres** : environ une par an tous rivaux confondus (chaque rival tous les 8 à 12 trimestres, première après 2 à 5, puis 4 trimestres au moins entre deux manœuvres de rivaux différents), en décision bloquante (tacle dans la presse, rumeur, alliance au conseil, candidature sur votre terrain, promotion, débauchage), choisie selon l’archétype et l’arène. **Une manœuvre prête prend la place du prochain tirage ordinaire réussi** : elle n’ajoute pas de décision (durée de partie inchangée) mais remplace environ un tiers des événements ordinaires. Pas de manœuvre sous pacte ni de la part d’un rallié.
- **Cartes ciblées** (fiche du rival) : Enquêter (10 temps, 1 500 € : un trait caché, puis un dossier), Négocier un pacte (10 influence : deux ans sans manœuvre), Humilier en public (15 temps, 5 influence : son poids recule ; retour de bâton possible), Rallier (15 influence, 2 500 € : il passe dans votre camp). **Coups bas payés de sa poche** (playtest 0.3.0, décision du créateur) : les euros des cartes de rival sortent de l’argent personnel, jamais du budget politique. **Influence selon la cible** (même décision) : le coût en influence du catalogue est une base, multipliée par poids du rival / 20 et par la part de son arène (local 100 %, parti 150 %, national 200 %), arrondie à 5, jamais sous la base (`rivals.rules.influenceCost`, `rivalActionCosts`) ; la fiche du rival affiche le coût réel. Diviseur et parts : décision déléguée, provisoire. Les issues se tirent à la validation ; la fiche n’en montre qu’un niveau (« Bonnes chances », « Risque de retour de bâton »).
- **Scrutins et congrès** : le rival de l’arène est l’adversaire désigné de son scrutin (après le maire sortant aux municipales) et son poids s’ajoute à sa force (± (poids − 50) / 10) ; un rallié ne se présente plus contre vous. Au congrès, le rival du parti retranche son poids à vos chances (rien sous pacte) ; rallié, il vous apporte des points. Victoire et défaite font monter ou baisser son poids ; battu deux fois, il quitte la scène.
- **Alliances** : le vaincu peut tendre la main (décision), l’ennemi commun facilite le ralliement, changer de parti pour celui du rival en fait un camarade ; chaque année, un rallié peut trahir et redevenir rival.
- **Sorties** : décès, retraite (à partir de 74 ans, 30 % par an ; le maire en place part selon les règles de la commune), promotion d’un rival au parti quand son parti gouverne, départ du parti (vous ou lui), deux défaites. Les anciens rivaux restent listés.
- **Dossiers** : 1 ou 2 par rival, cachés jusqu’à l’enquête ; une fois connus, ils peuvent fuiter dans la presse. **Scandales offensifs (B-34)** : cartes « Fuiter un dossier » et « Inventer un scandale », règles dans la fiche [justice](justice.md#scandales-offensifs-b-34).

## Décisions provisoires à confirmer

- Rivaux (B-33, décision déléguée, provisoire) : poids et chances des archétypes, rythme des manœuvres (part des événements ordinaires remplacés), coûts des cartes, retraite à 74 ans, bonus de force (poids − 50) / 10, deux défaites pour sortir ; genre déduit du prénom (masculin par défaut pour un prénom hors catalogue).

- Composition du catalogue et de la liste d’exclusion (décision déléguée, provisoire) : proportions estimées, à relire par le créateur ; le personnage généré n’a pas de genre enregistré (ses textes restent neutres).

## Limites connues

- Têtes de liste anonymes hors adversaire du joueur.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-09 (diversité des noms) → B-07, fait.
- [x] Catalogue de noms élargi et exclusion des personnalités réelles (B-07)
- [x] Rivaux incarnés : trois arènes, archétypes, manœuvres, cartes ciblées, alliances et sorties (B-33)
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
