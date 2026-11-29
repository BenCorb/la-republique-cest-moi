# Patrimoine et train de vie

> Fiche de fonctionnalité. **Statut beta : montants recalés (B-08), prêt personnel (B-09), emploi (B-10), origines (B-13).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Ce que devient l’argent personnel : emploi et salaire, actifs, revenus passifs, valeur nette, train de vie et ses effets sur le confort et la santé.

## Références

- GDD : §9.2 (patrimoine personnel)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 quater (patrimoine et train de vie)
  - ARCHITECTURE §8.4 septtrigesies (débouchés de l’argent)

## Code

- Moteur (`src/lib/game/engine/`) : `wealth.ts`, `employment.ts` (B-10)
- Contenu (`src/lib/game/content/data/`) : `wealth.json` (trains de vie, offres d’emploi et `employment`), `upgrades.json`, démarches `job.*` d’`actions.json`
- Projection (`src/lib/game/app/`, modules `view/wealth.ts`, `view/employment.ts`) : `WealthView`, `AssetView`, `EmploymentView`
- Interface (`src/lib/components/`) : `wealth/Wealth.svelte` (dont « Emprunts »), `wealth/Employment.svelte` (section « Emploi » de Vie privée)
- Tests (`tests/`) : `unit/wealth.test.ts`, `unit/employment.test.ts`, e2e « prend un emploi… (B-10) »

## État V1

- Six actifs dont un média local ; trois trains de vie, le modeste gratuit.

## Règles en vigueur

- Un actif est une amélioration personnelle avec valeur de marché : revenu trimestriel proportionnel (rendement annuel / 4), réévaluation à chaque frontière (tendance, conjoncture, aléa, rare perte totale), revente à un pourcentage de la valeur (`upgrades.json`, `engine/wealth.ts`). Valeur nette = argent personnel + actifs.
- **Prêt personnel** (B-09, D-11, démarches « Emprunts » du patrimoine) : 10 000, 30 000 ou 100 000 €, un seul à la fois, accordé avec une indemnité ou un patrimoine au moins double du montant ; 1,75 % par trimestre (environ 7 % par an) en huit échéances constantes sur l’argent personnel, à partir du trimestre suivant (30 000 € : 4 052 € par trimestre). Une échéance impayée ajoute 10 % de pénalité, 4 de stress et − 2 de soutien des milieux d’affaires ; au troisième impayé, le bien le moins cher est saisi et vendu au prix de revente, le surplus revient à l’argent personnel. La valeur nette ne déduit pas les dettes (décision déléguée, provisoire). Détail : [economie-et-organisation](economie-et-organisation.md#financement-politique-b-09).
- **Emploi** (B-10, D-05 ; règles dans `engine/employment.ts`, offres dans `wealth.json`) :
  - Une offre se prend à **mi-temps (40 points)** ou à **plein temps (70 points)**, réservés chaque trimestre comme un mandat ; le salaire est fixe et certain, net, le mi-temps payé moitié. Un emploi **de complaisance** se prend tel quel : 10 points, gros salaire.
  - **Préavis d’un trimestre** : une offre signée en T (démarche « Accepter… ») commence en T+1 (premier temps réservé, premier salaire) ; une démission signée en T laisse travailler T, le joueur est libre en T+1. Un seul emploi en cours ou à venir : pour en changer, démissionner puis signer la nouvelle offre, dans le même trimestre si l’on veut. Une prise est refusée si mandats et emploi dépassent 100 points ; un mandat gagné ensuite peut ne plus laisser de temps libre (le joueur démissionne s’il le faut).
  - **Offres selon le parcours** (`requires` de l’offre, destinataires affichés) : intérim ouvert à tous (3 600 € à plein temps) ; une offre par terrain d’engagement (assistant d’éducation 3 000 € avant 30 ans, technicien 4 200 €, coordinateur associatif 4 000 €, attaché territorial 4 800 €, journaliste 5 400 €, gérant de sa société 7 500 €) ; par origine (classe moyenne : cadre de mutuelle 6 000 € ; dynastie : cabinet d’avocats 10 500 € ; grande bourgeoisie : banque familiale 15 000 €) ; permanent du parti à partir du rang de cadre (5 400 €).
  - **Emplois de complaisance** : chargé de mission à l’office HLM (maire, conseiller régional ou cadre de parti, 20 d’influence ; 9 000 €, gravité 1) ; conseiller spécial d’un groupe de BTP (député ou sénateur, 40 d’influence ; 30 000 €, gravité 2). Un fait d’**emploi fictif** est inscrit au premier trimestre travaillé, puis tous les quatre trimestres (fonds détournés : un an de salaire). L’interface l’annonce en mots.
  - **Pas de mise en disponibilité** : un fonctionnaire qui démissionne perd son poste ; une offre reste proposée tant que sa condition tient.
  - **Gouvernement** : une nomination met fin à l’emploi immédiatement (dernier trimestre travaillé : celui d’avant la fonction) ; un emploi signé qui n’a pas commencé est retiré ; aucune offre au gouvernement.
  - **Salaire** versé à l’étape 3 bis, après les indemnités, sur l’argent personnel ; il n’est pas reversé au parti, il compte comme un revenu pour le prêt personnel. Il figure dans « Fixe ce trimestre » et au journal ; le temps réservé apparaît dans la barre du plan (« Emploi (réservé) »).
  - Les **missions ponctuelles** payées de « Métier et revenus » (heures à l’atelier, piges, petits boulots…) sont réservées à qui n’a pas d’emploi (`player.employed`).
- Train de vie payé chaque trimestre sur l’argent personnel ; impayé : retour au modeste et stress (+ 6). La partie démarre au train de vie naturel de l’origine ; vivre en dessous coûte 3 de stress par niveau et par trimestre (déclassement, B-13). Le modeste est gratuit (D-11, contrôlé par la validation) : les revenus affichés sont ce qui reste une fois la vie courante payée. Enfants à charge : 1 500 € par trimestre jusqu’à 20 ans.
- Barème réaliste (B-08, [décision 0003](../decisions/0003-bareme-realiste.md)), par trimestre ou à l’achat :

| Poste | Montant |
| --- | --- |
| Train de vie modeste / confortable / fastueux | 0 / 9 000 / 30 000 € |
| Appartement en ville / maison de campagne (charges) | 150 000 € (1 500 €) / 200 000 € (2 500 €) |
| Portefeuille, parts de PME | 10 000 / 50 000 € |
| Vignoble, fondation (charges) | 600 000 € (9 000 €) / 300 000 € (6 000 €) |
| Média local / national (charges) | 1 000 000 € (10 000 €) / 15 000 000 € (50 000 €) |
| Think tank (charges) | 2 500 € (400 €) |
| Missions d’engagement (25 à 30 points), sans emploi | 450 à 1 800 €, inchangées (mi-temps au SMIC ≈ 1 300 € net) |
| Emploi : plein temps (70 points), mi-temps (40 points, moitié du salaire) | 3 000 à 15 000 € selon l’offre ; complaisance (10 points) 9 000 et 30 000 € |
| Vacances, défense en justice, mécénat | 2 500 / 5 000 / 20 000 € |
| Héritage : populaire / classe moyenne / dynastie / grande bourgeoisie | 5 000 / 80 000 / 300 000 / 1 500 000 € ; la grande bourgeoisie démarre avec 37 500 € de plus |
| Revenu de famille (B-13) : populaire / classe moyenne / dynastie / grande bourgeoisie | 0 / 1 000 / 9 000 / 12 000 € par trimestre, tant qu’un parent vit |

## Décisions provisoires à confirmer

- Les prix des biens sont des estimations des prix de 2000. Héritages, revenu de famille, biens et train de vie de départ des origines : décisions déléguées de B-13, provisoires (fiche [creation-et-profil](creation-et-profil.md)).
- Événements : argent personnel × 2 ; montants au-delà de la fourchette habituelle signalés par `content:report`.
- Emploi (B-10, décisions déléguées, provisoires, plan annoncé au créateur le 29 novembre 2026) : 40 et 70 points ; mi-temps payé 50 % ; salaires des offres (estimations, ordres de grandeur du début des années 2000) ; seuils des emplois de complaisance (mandat ou rang, influence 20 ou 40) ; un fait par an et gravité par offre ; refus d’une prise qui dépasserait 100 points avec les mandats ; salaire accepté par la banque comme une indemnité. Les simulateurs ne prennent pas encore d’emploi : à intégrer à l’équilibrage (B-17).

## Limites connues

- Pas d’activités parallèles autres que l’emploi (consultant, auteur, chroniqueur) : après la V1.
- Offres d’emploi en nombre limité (une par parcours) : la vague de contenu B-16c les étoffe.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10 ; D-11 (coût de la vie, prêt personnel) → B-08, B-09.
- [x] Audit des montants (B-08) et recalage sur le barème réaliste
- [x] Emploi (B-10) : mi-temps et plein temps, préavis, offres selon le parcours, complaisance, fin au gouvernement
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
