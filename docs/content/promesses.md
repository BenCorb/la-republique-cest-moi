# Fiche de commande : promesses de campagne

Format des **promesses et de leurs déclinaisons** par thème, scrutin et couleur politique (B-14, D-06), appliqué par la vague de contenu B-16c. Le [guide commun](README.md) s’applique (ton, langue, interdits, procédure, relecture) ; cette fiche précise le format et prime sur lui pour ce type. Règles du système : [fiche promesses](../features/promesses.md).

## 1. Ce qu’est une déclinaison

À la déclaration de candidature, le jeu tire **quatre thèmes** déclinés pour l’élection (deux sujets du moment, deux au hasard) et, pour chacun, **une déclinaison** à la couleur du parti, parfois à contre-emploi. Le joueur en annonce trois au plus. Une déclinaison est donc lue seule, sur une carte, à côté de trois autres thèmes : elle doit se comprendre sans les autres déclinaisons du même thème.

- **Une déclinaison par thème, scrutin et couleur** : au plus trois par thème et par élection, de couleurs distinctes (la validation le vérifie). Depuis B-16c : trois déclinaisons pour chaque thème et chaque scrutin, avec au moins deux côtés distincts parmi gauche, droite et consensuel (`tests/unit/promise-draw.test.ts`). Une nouvelle déclinaison remplace une existante ou attend un chantier qui relève ce plafond.
- **Couleur** (`leaning`) : l’axe et le côté que la mesure flatte, tels qu’un électeur les lirait (`economy` : `negative` interventionniste, `positive` libéral ; `society` : progressiste / conservateur ; `sovereignty` : pro-européen / souverainiste), ou `null` pour une mesure consensuelle. Ne pas viser un parti : la couleur suffit, le tirage choisit.
- **À contre-emploi** : une déclinaison tirée contre la couleur du parti. Elle doit rester plausible dans la bouche de n’importe quel candidat : c’est la satire du pragmatisme électoral, pas une erreur de casting.

## 2. Thèmes et sujets du moment

| Thème (`themes[].id`) | Libellé | Icône | Sujet du moment quand… (`topical`) | Déclinaisons (mun. / rég. / lég. / sén.) |
| --- | --- | --- | --- | --- |
| `theme.taxes` | Fiscalité | `calculator` | commune bourgeoise + 3, touristique + 1 | 3 / 3 / 3 / 3 |
| `theme.security` | Sécurité | `shield` | touristique + 1, bourgeoise + 1, années 2000 + 1 | 3 / 3 / 3 / 3 |
| `theme.ecology` | Écologie | `leaf` | universitaire + 3, années 2020 et 2030 + 3, années 2010 + 1 | 3 / 3 / 3 / 3 |
| `theme.public_services` | Services publics | `building` | rurale + 3, ouvrière + 1 | 3 / 3 / 3 / 3 |
| `theme.institutions` | Institutions | `scale` | années 2010 + 2, universitaire + 1 | 3 / 3 / 3 / 3 |
| `theme.housing` | Logement | `house` | ouvrière, universitaire, touristique + 2 | 3 / 3 / 3 / 3 |
| `theme.employment` | Emploi | `factory` | industrielle + 3, ouvrière + 2 | 3 / 3 / 3 / 3 |
| `theme.transports` | Transports | `train-front` | rurale + 2, touristique + 1 | 3 / 3 / 3 / 3 |

Poids de base 1 pour chaque thème (`balance.draw.topicalBaseWeight`). Chaque scrutin doit décliner au moins quatre thèmes (`tests/unit/promise-draw.test.ts`). Ne pas créer de thème sans chantier. État après B-16c (29 novembre 2026) : 96 déclinaisons, huit thèmes sur chaque scrutin.

## 3. Format JSON

```json
{
	"id": "promise.mediators.municipal",
	"label": "Recruter des médiateurs de quartier",
	"theme": "theme.security",
	"description": "Pour {place} : quatre médiateurs en gilet orange et un local au pied des immeubles. …",
	"election": "election.municipal",
	"leaning": { "axis": "society", "side": "negative" },
	"lever": ["mandate.mayor"],
	"mode": "decide",
	"dilemmaEvent": "promise.dilemma_budget",
	"announce": [{ "op": "addSupport", "group": "support.activists", "value": 2 }],
	"kept": [{ "op": "addSupport", "group": "support.activists", "value": 3 }],
	"partial": [{ "op": "addSupport", "group": "support.activists", "value": 1 }],
	"abandoned": [{ "op": "addSupport", "group": "support.activists", "value": -4 }]
}
```

| Champ | Règle |
| --- | --- |
| `id` | `promise.<mesure>.<scrutin>` (`municipal`, `regional`, `legislative`, `senatorial`) ; jamais réutilisé |
| `label` | Verbe à l’infinitif, sans variable ; tient sur deux lignes de carte |
| `description` | `{place}` seul permis (commune, région ou département) ; accord du joueur en `{élu|élue}` |
| `election`, `lever` | Le levier est un mandat attribué par cette élection : `mandate.mayor` (« décide », `mode: decide`), `mandate.regional_councillor`, `mandate.deputy`, `mandate.senator` (« porte et vote », `mode: carry`) |
| `leaning` | `{ "axis", "side" }` ou `null` ; distinct des autres déclinaisons du même thème et scrutin |
| `dilemmaEvent` | Un dilemme existant de `events/promises.json` : `promise.dilemma_budget` (coût), `promise.dilemma_lobby` (intérêts contraires), `promise.dilemma_street` (chantier, riverains), `promise.dilemma_colleagues` (pairs, appareil) |
| `announce`, `kept`, `partial`, `abandoned` | Effets certains seulement : `addSupport`, `addResource`, `addStat` |

## 4. Longueurs et ton

- Mêmes normes que le [guide](README.md#5-longueurs) : `label` médiane 41, maximum 57 ; `description` médiane 177, maximum 199. Viser 35 caractères pour l’intitulé.
- Description en deux temps : la mesure, concrète et chiffrée (« quatre médiateurs », « deux cents logements »), puis la chute qui montre qui grince (« les promoteurs ont déjà des suggestions de terrains »). Aucun camp ridiculisé : la contradiction vient de la mesure, pas de ceux qui la portent.
- Une mesure par déclinaison, à la portée réelle du mandat : le maire décide, le député fait voter, le sénateur défend les collectivités.

## 5. Effets

- **Annonce** : 2 à 4 points répartis sur deux ou trois groupes, dont un groupe qui perd 1 ou 2 points (la mesure a des perdants). Une mesure de couleur gagne surtout dans son camp (classes populaires et militants à gauche, possédants et milieux d’affaires à droite).
- **Tenue** : environ 1,5 fois l’annonce chez les mêmes groupes ; **partielle** : 1 point au groupe principal ; **abandonnée** : − 3 à − 5 au groupe principal, − 1 à − 2 à un second.
- Pas d’argent ni de temps : une promesse se paie en soutiens, et en dilemme une fois élu.

## 6. Contrôle avant pull request

`npm run content:validate`, `npm run test` (dont `promise-draw.test.ts`), `npm run lint`. Dans la pull request : liste des déclinaisons ajoutées par thème, scrutin et couleur, et échantillon de relecture (guide §8).
