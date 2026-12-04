# Fiche de commande : actions d’agenda

Format des **actions de l’agenda en cartes** (B-11, D-02), appliqué par la vague de contenu B-16b (rotation et opportunités). Le [guide commun](README.md) s’applique (ton, langue, interdits, procédure, relecture) ; cette fiche précise le format et prime sur lui pour ce type. Règles du système : [fiche agenda](../features/agenda.md).

## 1. Ce qu’est une carte

Chaque thème de l’agenda montre **cinq cartes** chaque trimestre :

1. les cartes **« Toujours là »** (`always`) dont la condition est remplie ;
2. les cartes **de contexte** (`context`) dont la condition est remplie ;
3. dans les emplacements restants, les cartes **de rotation** (`rotation`) et les **opportunités** (`opportunity`, « Ce trimestre »), tirées chaque trimestre à partir de la graine de la partie.

Les deux premiers types ne quittent jamais l’agenda : au-delà de cinq, ils débordent sur une deuxième rangée (décision du créateur). Seuls ces deux types s’épinglent ; une carte de contexte épinglée sort du plan quand sa condition tombe. Une carte tirée n’est planifiable que le trimestre où elle est tirée.

| Type | Quand l’employer | Condition (`requires`) | Exemples |
| --- | --- | --- | --- |
| `always` | Geste de base du thème, ou action durable d’un rôle (mandat, adhésion, engagement, rang au parti). Le joueur doit pouvoir compter dessus. | Aucune, ou condition durable | `activism.leaflets`, `personal.family_dinner`, `mandate.mayor_budget` |
| `context` | Liée à une situation temporaire : campagne, saison, congrès, affaire, nomination. | Obligatoire, temporaire | `campaign.canvass`, `activism.agricultural_show`, `justice.prepare_defense` |
| `rotation` | Variante, sortie, coup de com’ : agréable à voir revenir, sans être indispensable. | Facultative | `activism.sunday_market`, `personal.vacation`, `mandate.mayor_twinning` |
| `opportunity` | Occasion datée : une invitation, un sponsor, un plateau. Rare : elle ne se présente qu’un trimestre sur quatre en moyenne (`balance.agenda`), et passe alors avant la rotation. | Facultative | `media.evening_news`, `personal.wedding_witness`, `mandate.fact_finding_mission` |

Repères : au plus **deux « toujours là » par rôle** (un mandat, un engagement) et par thème hors rôle, pour que le cumul tienne dans cinq cartes ; **au moins cinq cartes de rotation ou d’opportunité par thème**, hors classiques (B-16b ; vérifié par `tests/unit/agenda-cards.test.ts`). Une carte liée à une origine est une rotation conditionnée par l’origine, deux par origine (B-16c, fiche [origines](origines.md)).

## 2. Thèmes

Le thème d’une action est celui de sa **catégorie** (`categories[].theme`). Ne pas créer de catégorie sans chantier.

| Thème (`themes[].id`) | Libellé | Catégories | Cartes au catalogue (toujours là / contexte / rotation / ce trimestre) |
| --- | --- | --- | --- |
| `field` | Terrain | `activism`, `campaign` | 2 / 3 / 11 / 2 (trois rotations n’arrivent qu’avec leur époque, trois avec leur origine) |
| `party` | Parti | `party` | 3 / 4 / 6 / 1 (une rotation d’origine) |
| `media` | Médias | `media` | 2 / 0 / 11 / 2 (une rotation d’origine ; trois sans condition de notoriété) |
| `mandate` | Mandat | `mandate` | 29 / 2 / 53 / 3 (deux « toujours là » par mandat ; assez de rotation pour que chaque mandat seul remplisse cinq cartes) |
| `network` | Réseau et argent | `network`, `political_finance`, `wealth` | 2 / 0 / 10 / 2 (trois rotations d’origine) |
| `personal` | Vie perso | `personal`, `work`, `justice` | 14 / 1 / 7 / 2 (un seul engagement à la fois) |
| `team` | Équipe | `organisation` | 5 / 0 / 7 / 1 (deux sans collaborateur) |

Une famille à l’échelle (trois formats) compte pour une carte. État après B-16c (29 novembre 2026).

## 3. Format JSON

Champs d’une action d’agenda dans `actions.json`, en plus des champs habituels (`id`, `label`, `description`, `timeCost` ≥ 1, `maxPerTurn`, `costs`, `effects`, `requires` et `unavailableReason` ensemble) :

| Champ | Obligatoire | Règle |
| --- | --- | --- |
| `category` | oui | Catégorie existante, rattachée à un thème |
| `card` | oui | `always`, `context`, `rotation` ou `opportunity` |
| `icon` | oui | Nom Lucide de la **liste fermée** `ACTION_ICONS` (`src/lib/game/content/icons.ts`) |
| `contextNote` | carte `context` seulement | Situation qui fait apparaître la carte, 48 caractères au plus |
| `outcomes` | facultatif | Phrases d’issue propres à la carte (`lucky`, `flop`, 140 caractères au plus), à la place de celles du thème (B-24) |
| `target` | non | Seulement `media`, `search` ou `candidate` : la cible se choisit dans le panneau de détail |

La validation refuse : une activité sans cible sans `card` ; une `card` sans `icon` (et inversement) ; une icône hors liste ; une `contextNote` hors carte de contexte ou une carte de contexte sans elle ; une carte sur une démarche (`procedure`) ; une carte ciblée sur une autre cible. Les trois formats d’une famille partagent `card`, `icon` et `contextNote`.

```json
{
	"id": "activism.sunday_market",
	"category": "activism",
	"card": "rotation",
	"icon": "shopping-basket",
	"label": "Faire le marché du dimanche",
	"description": "…",
	"timeCost": 10,
	"maxPerTurn": 1,
	"costs": [],
	"effects": [{ "op": "addSupport", "group": "support.working_class", "value": 1 }]
}
```

```json
{
	"id": "campaign.canvass",
	"category": "campaign",
	"card": "context",
	"icon": "door-open",
	"contextNote": "Pendant votre campagne",
	"requires": { "op": "gte", "stat": "player.campaigning", "value": 1 },
	"unavailableReason": "…"
}
```

## 4. Icônes

- Une icône **propre à l’action** : l’objet ou le geste (`door-open` pour le porte-à-porte, `tractor` pour le comice), pas le thème (le bandeau de couleur dit déjà le thème). Deux cartes d’un même thème visibles ensemble évitent la même icône.
- Choisir d’abord dans `ACTION_ICONS`. Pour en ajouter une : vérifier le nom sur lucide.dev, l’ajouter à `ACTION_ICONS` **et** à `src/lib/components/common/action-icons.ts` (le typage refuse l’oubli), dans la même pull request ; signaler l’ajout.
- Aucune icône de marque, de drapeau réel ou de symbole religieux.

## 5. Longueurs

Mêmes normes que le [guide](README.md#5-longueurs) pour `label` (médiane 29, maximum 48) et `description` (médiane 133, maximum 292). Sur la carte, le titre est coupé à deux lignes (≈ 40 caractères) : viser 30. `contextNote` : 22 à 38 caractères au catalogue, 48 au plus, sans point final (« Pendant votre campagne », « Saison des comices (3ᵉ trimestre) »).

## 6. Effets et rendement

- Barème des actions voisines du même thème (guide §6) ; une carte de rotation n’est jamais la plus rentable de son thème, puisqu’on ne peut ni l’épingler ni compter sur elle.
- Une opportunité peut être plus généreuse ou plus risquée : elle ne passe qu’une fois. « Plus risquée » s’écrit avec une fourchette qui peut s’inverser (`addResourceRandom` de -3 à 9 d’influence) ou du stress : un fait (`recordFact`) reste réservé aux événements.
- Montants au barème réaliste ([décision 0003](../decisions/0003-bareme-realiste.md)). Repères par format (coût ; gain moyen) :
  - collecte : modeste 0 ; 1 000 €, soutenue 1 000 € ; 7 000 €, majeure 8 000 € ; 42 500 € ;
  - réunion publique : 1 000 / 8 000 / 60 000 € ;
  - tracts : 200 € ; déjeuner de presse : 200 € ; meeting de campagne : 4 000 € ;
  - missions rémunérées : 450 à 1 800 € pour 25 à 30 points.
- Vérifier le rendement de la nouvelle carte avec `npm run content:report` : sur chaque grandeur, une rotation ne dépasse pas la meilleure « toujours là » de son thème ; si aucune « toujours là » du thème ne produit cette grandeur (influence des Médias, tout ce que produit l’Équipe), la référence est la médiane des « toujours là » du catalogue qui la produisent (B-16b, délégué, provisoire). Le catalogue n’a aucune rotation signalée, et `tests/unit/content-economy.test.ts` le vérifie. Les opportunités ne sont pas contrôlées.
- Fourchettes (B-12) : écrire la **valeur moyenne** d’un effet fixe (`addResource`, `addStat`, `addSupport`) ; le moteur l’élargit lui-même (± 50 %, règle `forecast` de `balance.json`) et l’entourage la lit. N’écrire `addResourceRandom` que pour une fourchette volontairement différente (pari, effet qui peut s’inverser). Les pertes d’argent et les démarches restent exactes.

## 7. Contrôle avant pull request

`npm run content:validate`, `npm run content:report`, `npm run test`, `npm run lint`. Dans la pull request : liste des cartes par thème et par type, icônes ajoutées, échantillon de relecture (guide §8).
