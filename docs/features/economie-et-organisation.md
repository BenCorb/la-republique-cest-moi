# Ressources, économie et organisation

> Fiche de fonctionnalité. **Statut beta : montants recalés (B-08), financement politique à venir (B-09).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Influence, budget politique et argent personnel ; les améliorations de l’organisation qui produisent à partir du trimestre suivant et coûtent des charges.

## Références

- GDD : §4.1 (ressources), §5.2 (améliorations et organisation)
- DESIGN : §4.5 (organisation et entourage)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.1, §8.1 bis, §8.1 ter (économie, producteurs, départ d’un élément)
  - ARCHITECTURE §8.3 duodecies (budget politique)

## Code

- Moteur (`src/lib/game/engine/`) : `economy.ts`, `selectors.ts`, `career.ts` (`staffCreditCents`), `staff.ts` (paie)
- Contenu (`src/lib/game/content/data/`) : `upgrades.json`, `balance.json` (`economy.moneyBands`), `career.json` ; relevé et rapport : `content/economy.ts`, `content/report.ts`
- Projection (`src/lib/game/app/`, module `view/organisation.ts`) : `ResourceView`, `ProducerView`, `OrganisationGroupView`, `UpgradeView`
- Interface (`src/lib/components/`) : `organisation/Organisation.svelte`, `common/ResourceTile.svelte`, `common/ResourceIcon.svelte`, `shell/HeaderStat.svelte`
- Tests (`tests/`) : `unit/economy.test.ts`, `unit/organisation.test.ts`, `unit/content-economy.test.ts`, `unit/staff.test.ts` (crédit), `scenarios/economy-origins.test.ts`

## État V1

- Trois ressources jamais fusionnées ; achat en T, production en T+1 ; charges impayées : production suspendue.
- Affichage regroupé par définition, départ d’un exemplaire possible.

## Règles en vigueur

- Trois ressources en centimes entiers (budget politique, argent personnel) et en points (influence), jamais fusionnées ; départ : 1 000 € de budget, 3 000 € d’argent personnel (`balance.json`), modifiés par l’origine et l’engagement (`profiles.json`).
- **Barème réaliste** (B-08, [décision 0003](../decisions/0003-bareme-realiste.md), sources) : montants nets, par trimestre, calés sur le début des années 2000, fixes toute la partie.
- Chaque trimestre, dans l’ordre du tour :
  - charges puis production des améliorations (`upgrades.json`) ;
  - indemnités des mandats (`career.json`) ;
  - salaires de l’équipe, payés d’abord sur le **crédit collaborateurs** des mandats, puis sur le budget politique (`entourage.json` ; courbe de salaire selon la compétence dans `balance.json`) ;
  - cotisations (5 € par militant) et frais des paliers militants (150 € à 10 000 €).
  Une charge impayée suspend la production.
- **Crédit collaborateurs** (`staffCreditCents` d’un mandat) :
  - il n’est pas cumulable et la part non utilisée dans le trimestre est perdue, jamais versée au budget ;
  - il réduit la réserve exigée pour recruter (deux trimestres de salaires non couverts) et l’alerte de paie ;
  - « Fixe ce trimestre » l’affiche, avec la part de salaires qui reste au budget ;
  - le relevé du trimestre note la part payée sur le crédit (`creditUsedCents`).

| Mandat (par trimestre) | Indemnité | Budget politique (frais de mandat) | Crédit collaborateurs |
| --- | --- | --- | --- |
| Conseil municipal | 300 € | 500 € | — |
| Mairie | 8 000 € | 6 000 € | — |
| Conseil régional | 4 000 € | 3 000 € | — |
| Assemblée nationale | 15 000 € | 16 000 € | 24 000 € |
| Sénat | 15 000 € | 18 000 € | 21 000 € |
| Secrétariat d’État / ministère / Matignon | 30 000 / 33 000 / 50 000 € | — | 24 000 / 30 000 / 45 000 € (cabinet) |

| Poste (par trimestre, compétence de référence 60 : × 1,3) | Montant |
| --- | --- |
| Salaires de référence : direction de cabinet / communication et conseil politique / trésorerie et juridique | 9 000 / 7 200 / 6 000 € |
| Recherche de candidats : simple / ciblée / chasseur de têtes ; vérification | 3 000 / 10 000 / 30 000 € ; 3 000 € |
| Fichier de donateurs | 500 €, puis + 1 000 € par trimestre |
| Permanence ; fédération | 10 000 € puis 2 500 € ; 60 000 € puis 12 000 € |
| Attaché de presse / community manager / assistant numérique | 6 000 / 5 000 / 1 500 € |
| Remboursement de campagne : législatives / régionales / municipales / sénatoriales | 27 000 / 20 000 / 15 000 / 0 € |
| Collecte modeste / soutenue / majeure (gain moyen, coût déduit) | 1 000 / 6 000 / 34 500 € |
| Tracts ; réunion en salle des fêtes / congrès / Zénith | 200 € ; 1 000 / 8 000 / 60 000 € |

## Audit B-09 (financement politique, 29 novembre 2026)

- **Recettes politiques actuelles** : frais de mandat (`career.json`), cotisations des militants (5 € par militant), collectes (actions), mission « Lever des fonds » de la trésorerie (12 000 €), remboursement forfaitaire de campagne au-delà de 5 % au premier tour, dons et avances personnels. **Aucune recette du parti**, aucun prêt.
- **Dons à son organisation** (`family.donation`, démarches) : 500 / 3 000 / 15 000 €, un format par trimestre, plafond annuel commun de **30 000 €** (`annualCap`, contrôlé par `previewPlan` sur l’historique de l’année civile). Ce plafond est quatre fois celui de la loi (7 500 € par an et par personne, 50 000 F de la loi du 19 janvier 1995).
- **Avance à sa campagne** (`family.campaign_advance`) : 5 000 / 20 000 / 60 000 € d’argent personnel versés au budget, une avance par campagne, rendue au joueur s’il obtient au moins 10 % (`advanceRepayMinPercent`), perdue sinon. Ce n’est pas un prêt bancaire : aucun intérêt, aucun échéancier.
- **Budget insuffisant** : `previewPlan` refuse toute étape qui rendrait une ressource négative (`insufficient_resource`) ; aucun complément sur l’argent personnel (PT-B02-004).
- **« Fixe ce trimestre »** (`app/view/shell.ts`) : train de vie, organisation, indemnités, crédit collaborateurs, salaires au-delà du crédit, base militante ; aucune ligne de dette.
- **Problèmes relevés** :
  - PT-B02-011 : trop peu de sources de financement politique (parti, banque) ;
  - PT-B02-004 : une action trop chère est impossible, le joueur veut payer de sa poche en prenant un risque judiciaire ;
  - simulation B-08 : la stratégie patrimoniale garde un attaché de presse (6 000 € par trimestre) impayé pendant 200 trimestres faute de recettes politiques.

## Plan B-09 validé par le créateur (29 novembre 2026)

Montants nets par trimestre ; estimations sauf mention d’une source.

- **Dotation du parti** selon sa taille (intentions de vote : petit < 8 %, moyen 8–18 %, grand ≥ 18 %) et la place du joueur :

| Place | Petit | Moyen | Grand |
| --- | --- | --- | --- |
| Adhérent | 0 € | 500 € | 1 000 € |
| Cadre | 1 500 € | 3 000 € | 5 000 € |
| Direction | 6 000 € | 12 000 € | 25 000 € |

  × 3 pendant une candidature investie par le parti ; rien pour un dissident ou un indépendant. Repère : aide publique de l’État aux partis de 80,3 M€ en 2002, en deux fractions, voix et parlementaires ([décret du 11 février 2002](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000000403104)).
- **Rallonge** (démarche) : une dotation trimestrielle (au moins 1 000 €), une fois tous les quatre trimestres, accordée si l’appui de l’appareil atteint 30 (refus motivé sinon), − 2 d’appui de l’appareil.
- **Reversement des indemnités au parti** : LTI 70 %, PCF 60 %, LVD 15 %, PS et FN 10 %, UDF, RPR et CPNA 5 %.
- **Prêt de campagne** (démarche) : candidature en cours remboursable (pas les sénatoriales), jusqu’au remboursement public de l’élection ; accordé si l’estimation donne au moins 5 % ou si le patrimoine net couvre le montant ; frais de dossier 2 %, intérêts 1,5 % par trimestre ; soldé d’abord par le remboursement public, le reste en dette personnelle payée en huit échéances.
- **Prêt personnel** (démarche) : 10 000, 30 000 ou 100 000 €, un seul à la fois ; accordé avec une indemnité ou un patrimoine au moins double ; environ 7 % par an sur huit trimestres.
- **Défaut de paiement** : pénalité de 10 % de l’échéance ajoutée à la dette, stress + 4, soutien des milieux d’affaires − 2 ; au troisième défaut, saisie et vente du bien le moins cher au prix de revente.
- **Dons légaux** : plafond annuel de 7 500 €, le plafond légal (50 000 F, loi du 19 janvier 1995 ; [vie-publique](https://www.vie-publique.fr/fiches/24004-comment-les-partis-politiques-sont-ils-finances)) ; formats 500 / 2 500 / 7 500 €. L’avance à sa campagne reste hors plafond (apport personnel).
- **Payer de sa poche** : complément exact sur l’argent personnel ; fait de financement occulte de gravité 1 sous 5 000 €, 2 jusqu’à 30 000 €, 3 au-delà, + 1 en campagne, + 1 après deux faits de ce type dans les huit derniers trimestres (plafond 3). La trésorerie retire un point de gravité (minimum 1), les affaires juridiques ajoutent 5 points de défense ; avertissement qualitatif, jamais de probabilité.
- **Stratégie patrimoniale du simulateur** : corrigée pour se séparer d’un collaborateur qu’elle ne peut pas payer, plutôt que de gonfler la dotation.
- **Sans parti** : un indépendant vit de prêts, de dons et de collectes.

## Décisions provisoires à confirmer

- Ordres de grandeur sourcés (décision 0003) ; les ajustements fins sont délégués et provisoires, à confirmer par B-17.
- Crédit de cabinet des membres du gouvernement : décision déléguée, provisoire. Il évite qu’une nomination mette l’équipe d’un ancien député au chômage.
- Jusqu’à B-09 (dotation du parti), payer une équipe sans mandat parlementaire est difficile : durcissement accepté avec le plan B-08. En simulation, la stratégie patrimoniale garde un attaché de presse qu’elle ne peut pas payer, faute de recettes politiques (production suspendue la plupart des trimestres).

## Limites connues

- Pas de dotation du parti, de prêt ni de plafond des dons légaux avant B-09.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-04 (payer de sa poche, plafond des dons) → B-09 ; D-11 (montants, financement politique) → B-08, B-09.
- [x] Audit des montants (B-08) : écarts non uniformes au réel, de × 1 (indemnités parlementaires) à × 20 (remboursements de campagne)
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [x] Plan B-09 validé par le créateur (29 novembre 2026)
- [x] Plan B-08 validé par le créateur (29 novembre 2026)
- [x] Mise en œuvre B-08, tests et fiche à jour ; B-09 à venir
