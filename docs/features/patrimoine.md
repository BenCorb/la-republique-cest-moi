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
- Interface (`src/lib/components/`) : `wealth/WealthBoard.svelte` (dont « Emprunts »), `wealth/Employment.svelte` (section « Emploi » de Vie privée)
- Tests (`tests/`) : `unit/wealth.test.ts`, `unit/employment.test.ts`, e2e « prend un emploi… (B-10) »

## État V1

- Six actifs dont un média local ; trois trains de vie, le modeste gratuit (remplacé le 1er décembre 2026 : quatre trains de vie, tous payants).

## Règles en vigueur

- Un actif est une amélioration personnelle avec valeur de marché : revenu trimestriel proportionnel (rendement annuel / 4), réévaluation à chaque frontière (tendance, conjoncture, aléa, rare perte totale), revente à un pourcentage de la valeur (`upgrades.json`, `engine/wealth.ts`). Valeur nette = argent personnel + actifs.
- **Prêt personnel** (B-09, D-11, démarches « Emprunts » du patrimoine) : 10 000, 30 000 ou 100 000 €, un seul à la fois, accordé avec une indemnité ou un patrimoine au moins double du montant ; 1,75 % par trimestre (environ 7 % par an) en huit échéances constantes sur l’argent personnel, à partir du trimestre suivant (30 000 € : 4 052 € par trimestre). Une échéance impayée ajoute 10 % de pénalité, 4 de stress et − 2 de soutien des milieux d’affaires ; au troisième impayé, le bien le moins cher est saisi et vendu au prix de revente, le surplus revient à l’argent personnel. La valeur nette ne déduit pas les dettes (décision déléguée, provisoire). Détail : [economie-et-organisation](economie-et-organisation.md#financement-politique-b-09).
- **Emploi** (B-10, D-05 ; règles dans `engine/employment.ts`, offres dans `wealth.json`) :
  - Une offre se prend à **mi-temps (40 points)** ou à **plein temps (70 points)**, réservés chaque trimestre comme un mandat ; le salaire est fixe et certain, net ; le mi-temps est payé 65 % du plein temps, au moins 2 600 € par trimestre sans dépasser le plein temps (playtest 0.3.0, décision du créateur : un mi-temps et un petit mandat couvrent le modeste). Un emploi **de complaisance** se prend tel quel : 10 points, gros salaire.
  - **Préavis d’un trimestre** : une offre signée en T (démarche « Accepter… ») commence en T+1 (premier temps réservé, premier salaire) ; une démission signée en T laisse travailler T, le joueur est libre en T+1. Un seul emploi en cours ou à venir : pour en changer, démissionner puis signer la nouvelle offre, dans le même trimestre si l’on veut. Une prise est refusée si mandats et emploi dépassent 100 points ; un mandat gagné ensuite peut ne plus laisser de temps libre (le joueur démissionne s’il le faut).
  - **Offres selon le parcours** (`requires` de l’offre, destinataires affichés) : intérim ouvert à tous (3 600 € à plein temps) ; deux offres par terrain d’engagement et deux par origine (B-16c), de 3 000 à 15 000 € ; permanent du parti à partir du rang de cadre (5 400 €). Liste et format : fiche de commande [emplois](../content/emplois.md). Intitulés accordés au joueur.
  - **Emplois de complaisance** : chargé de mission à l’office HLM (maire, conseiller régional ou cadre de parti, 20 d’influence ; 9 000 €, gravité 1) ; conseiller spécial d’un groupe de BTP (député ou sénateur, 40 d’influence ; 30 000 €, gravité 2). Un fait d’**emploi fictif** est inscrit au premier trimestre travaillé, puis tous les quatre trimestres (fonds détournés : un an de salaire). L’interface l’annonce en mots.
  - **Pas de mise en disponibilité** : un fonctionnaire qui démissionne perd son poste ; une offre reste proposée tant que sa condition tient.
  - **Gouvernement** : une nomination met fin à l’emploi immédiatement (dernier trimestre travaillé : celui d’avant la fonction) ; un emploi signé qui n’a pas commencé est retiré ; aucune offre au gouvernement.
  - **Salaire** versé à l’étape 3 bis, après les indemnités, sur l’argent personnel ; il n’est pas reversé au parti, il compte comme un revenu pour le prêt personnel. Il figure dans « Fixe ce trimestre » et au journal ; le temps réservé apparaît dans la barre du plan (« Emploi (réservé) »).
  - Les **missions ponctuelles** payées de « Métier et revenus » (heures à l’atelier, piges, petits boulots…) sont réservées à qui n’a pas d’emploi (`player.employed`).
- **Train de vie** (décision du créateur du 1er décembre 2026 : un minimum incompressible, pour que l’argent et l’emploi comptent ; montants délégués, provisoires) : quatre niveaux, spartiate 1 200 €, modeste 2 700 €, confortable 9 000 €, fastueux 30 000 € par trimestre, payés sur l’argent personnel avant les charges (`engine/economy.ts`, `lifestyleCharge`).
  - Le spartiate (colocation) est le plus sobre. Le modeste, le confortable et le fastueux apaisent (− 4, − 6, − 9 de stress par trimestre ; playtest 0.3.0, décision du créateur : un train de vie au-dessus du spartiate doit rapporter quelque chose à tous) ; le fastueux expose (+ 8) et la presse le remarque à partir du confortable.
  - **Milieu d’origine (B-31, N5b, décision du créateur du 3 décembre 2026)** : le **déclassement** (3 de stress par niveau et par trimestre sous le train de vie naturel) est réservé aux origines aisées (`lasting.downgrade` : grande bourgeoisie, dynastie politique) ; milieu populaire et classes moyennes vivent au spartiate sans stress. Pour eux, un train de vie **au-dessus de leur milieu** apaise comme pour tous, avec une contrepartie visible : le soutien de référence des classes populaires baisse de 5 par niveau au-dessus (`wealth.aboveOrigin`, vers lequel le soutien revient à chaque frontière), et, élu, l’article « L’élu qui ne se refuse rien » peut tomber (`press.lifestyle_article` : assumer, inviter le journaliste, ou revenir au modeste). Annoncé dans « Fixe ce trimestre », sur chaque train de vie de la fiche et à la création. Montants délégués, provisoires.
  - **Impayé** : repli sur le plus coûteux des trains de vie moins chers que l’argent personnel couvre (prélevé, il devient le train de vie du joueur) ; sans rien pouvoir payer, le joueur vit au spartiate sans prélèvement, « fins de mois impossibles ». Dans les deux cas, + 6 de stress ce trimestre, déclassement en plus. L’avertissement du plan dit lequel, et propose l’emploi ou les missions.
  - Repères : l’intérim à plein temps (3 600 €) couvre le modeste avec une petite marge ; un mi-temps (au moins 2 600 €) le couvre avec un petit mandat ou le revenu de famille. Enfants à charge : 1 500 € par trimestre jusqu’à 20 ans.
- Barème réaliste (B-08, [décision 0003](../decisions/0003-bareme-realiste.md)), par trimestre ou à l’achat :

| Poste | Montant |
| --- | --- |
| Train de vie spartiate / modeste / confortable / fastueux | 1 200 / 2 700 / 9 000 / 30 000 € |
| Appartement en ville / maison de campagne (charges) | 150 000 € (1 500 €) / 200 000 € (2 500 €) |
| Portefeuille, parts de PME | 10 000 / 50 000 € |
| Vignoble, fondation (charges) | 600 000 € (9 000 €) / 300 000 € (6 000 €) |
| Média local / national (charges) | 1 000 000 € (10 000 €) / 15 000 000 € (50 000 €) |
| Think tank (charges) | 2 500 € (400 €) |
| Missions d’engagement (25 à 30 points), sans emploi | 450 à 1 800 €, inchangées (mi-temps au SMIC ≈ 1 300 € net) |
| Emploi : plein temps (70 points), mi-temps (40 points, 65 % du salaire, au moins 2 600 €) | 3 000 à 15 000 € selon l’offre ; complaisance (10 points) 9 000 et 30 000 € |
| Vacances, défense en justice, mécénat | 2 500 / 5 000 / 20 000 € |
| Héritage : populaire / classe moyenne / dynastie / grande bourgeoisie | 5 000 / 80 000 / 300 000 / 1 500 000 € ; la grande bourgeoisie démarre avec 37 500 € de plus |
| Revenu de famille (B-13) : populaire / classe moyenne / dynastie / grande bourgeoisie | 0 / 1 000 / 9 000 / 12 000 € par trimestre, tant qu’un parent vit |

## Décisions provisoires à confirmer

- Les prix des biens sont des estimations des prix de 2000. Héritages, revenu de famille, biens et train de vie de départ des origines : décisions déléguées de B-13, provisoires (fiche [creation-et-profil](creation-et-profil.md)).
- Événements : argent personnel × 2 ; montants au-delà de la fourchette habituelle signalés par `content:report`.
- Emploi (B-10, décisions déléguées, provisoires, plan annoncé au créateur le 29 novembre 2026) : 40 et 70 points ; mi-temps payé 65 %, plancher 2 600 € (playtest 0.3.0) ; salaires des offres (estimations, ordres de grandeur du début des années 2000) ; seuils des emplois de complaisance (mandat ou rang, influence 20 ou 40) ; un fait par an et gravité par offre ; refus d’une prise qui dépasserait 100 points avec les mandats ; salaire accepté par la banque comme une indemnité. Les simulateurs ne prennent pas encore d’emploi : à intégrer à l’équilibrage (B-17).

## Limites connues

- Pas d’activités parallèles autres que l’emploi (consultant, auteur, chroniqueur) : après la V1.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-05 (emploi) → B-10 ; D-11 (coût de la vie, prêt personnel) → B-08, B-09.
- [x] Audit des montants (B-08) et recalage sur le barème réaliste
- [x] Emploi (B-10) : mi-temps et plein temps, préavis, offres selon le parcours, complaisance, fin au gouvernement
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
