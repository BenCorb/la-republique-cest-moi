# Fiche de commande : offres d’emploi

Format des **offres d’emploi** par parcours (B-10, D-05), étoffées par la vague de contenu B-16c. Le [guide commun](README.md) s’applique (ton, langue, interdits, procédure, relecture) ; cette fiche précise le format et prime sur lui pour ce type. Règles du système : [fiche patrimoine](../features/patrimoine.md).

## 1. Ce qu’est une offre

Une offre est un emploi que le joueur peut signer depuis « Métier et revenus », à mi-temps (40 points) ou à plein temps (70 points), avec un salaire net fixe par trimestre. Elle est proposée tant que sa condition (`requires`) tient ; le texte « Proposé à » (`offeredTo`) dit à qui, sans chiffre caché. Un emploi **de complaisance** (`sinecure`) prend 10 points et inscrit un fait d’emploi fictif : il n’en faut pas plus de deux au catalogue sans chantier.

## 2. Offres au catalogue (état après B-16c, 29 novembre 2026)

| Parcours (`requires`) | Offres | Salaire plein temps |
| --- | --- | --- |
| Tout le monde | intérim | 3 600 € |
| Syndicalisme | technicien de maintenance, formateur syndical | 4 200 €, 4 200 € |
| Vie associative | coordinateur de fédération, chargé de projets en fondation | 4 000 €, 4 500 € |
| Militantisme étudiant | assistant d’éducation (avant 30 ans), doctorant | 3 000 €, 3 900 € |
| Service public | attaché territorial, contrôleur des impôts | 4 800 €, 4 800 € |
| Entreprise | gérant de sa société, commercial en PME | 7 500 €, 6 000 € |
| Presse locale | journaliste, chargé de communication | 5 400 €, 5 400 € |
| Milieu populaire | magasinier, animateur de centre social | 3 500 €, 3 300 € |
| Classe moyenne | cadre de mutuelle, conseiller bancaire | 6 000 €, 5 100 € |
| Grande bourgeoisie | banque familiale, consultant en stratégie | 15 000 €, 13 500 € |
| Dynastie politique | cabinet d’avocats, fondation familiale | 10 500 €, 7 500 € |
| Rang de cadre au parti | permanent | 5 400 € |
| Complaisance | office HLM, groupe de BTP | 9 000 €, 30 000 € |

Repère : **au moins deux offres par terrain d’engagement et par origine** (`tests/unit/origins.test.ts`).

## 3. Format JSON (`wealth.json`, tableau `jobs`)

```json
{
	"id": "job.union.trainer",
	"label": "{Formateur|Formatrice} au centre de formation syndicale",
	"description": "Des stages sur le droit du travail, des délégués à former et un rétroprojecteur qui chauffe. …",
	"salaryCents": 420000,
	"offeredTo": "Qui vient du syndicalisme",
	"requires": { "op": "engagement", "engagement": "engagement.union" }
}
```

| Champ | Règle |
| --- | --- |
| `id` | `job.<parcours>.<poste>` (`job.union.`, `job.working_class.`, `job.sinecure.`…) ; jamais réutilisé |
| `label` | Intitulé du poste, **accordé au joueur** (`{Formateur|Formatrice}`, `{Attaché territorial|Attachée territoriale}`) ; 60 caractères au plus |
| `description` | Le quotidien du poste en une ou deux phrases, puis la chute ; 199 caractères au plus. Aucun rôle genré (« la direction du site », pas « le directeur ») |
| `salaryCents` | Salaire net à plein temps par trimestre, barème du début des années 2000 ([décision 0003](../decisions/0003-bareme-realiste.md)) ; rester dans l’ordre de grandeur des offres du même parcours |
| `offeredTo` | « Qui vient de … » ou le rôle requis ; reprendre la formule des offres voisines |
| `requires` | `engagement`, `origin`, `gte` sur `player.partyRank` ou `player.age`, `holdsMandate` ; combinés par `all` / `any` |
| `sinecure` | Complaisance seulement : `timePerTurn` (moins qu’un mi-temps) et `severity` |

## 4. Ton

Le métier tel qu’il se vit (horaires, collègues, paperasse), puis le frottement avec la carrière politique : un client qui demande des nouvelles de la mairie, des collègues qui attendent qu’on les défende. Une offre liée à une origine passe par **le réseau** de cette origine (un coup de téléphone, une fondation familiale, d’anciens camarades), jamais par un trait attribué au milieu (guide §4, interdit 2) : contenu sensible, relu par le créateur.

## 5. Contrôle avant pull request

`npm run content:validate`, `npm run test` (dont `employment.test.ts` et `origins.test.ts`), `npm run lint`. Les e2e lisent l’intitulé de l’intérim : une expression régulière accepte les deux accords.
