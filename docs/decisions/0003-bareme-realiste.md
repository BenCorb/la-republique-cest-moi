# 0003 — Barème trimestriel réaliste (début des années 2000)

- **Date :** 2026-11-29
- **Statut :** acceptée (chantier B-08, décision D-11 du playtest B-02)
- **Décidée par :** le créateur, qui a validé le plan B-08 (ordres de grandeur, méthode, forme du rapport). Les ajustements fins sont délégués et provisoires, à confirmer par l’équilibrage B-17.

## Contexte

Les montants de la V1 étaient des hypothèses du rush, sans source, éloignés du réel pour un trimestre de trois mois (PT-B02-011). Les écarts n’étaient pas uniformes : les indemnités des parlementaires étaient proches du réel, les salaires de l’équipe environ six fois trop bas, et les dépenses et recettes politiques cinq à vingt fois trop basses. L’audit poste par poste est consigné dans les fiches [economie-et-organisation](../features/economie-et-organisation.md) et [patrimoine](../features/patrimoine.md).

## Décision

- **Unité :** montants **nets** (ce qui entre dans la poche ou dans la caisse), **par trimestre**, calés sur le début des années 2000. Ils restent **fixes toute la partie**, sans inflation. Le budget politique et l’argent personnel ne sont jamais fusionnés.
- **Méthode :** recalage poste par poste, par familles :
  - argent personnel : de × 1 à × 3 ;
  - équipe : × 6 ;
  - dépenses et recettes politiques : de × 8 à × 10 ;
  - puis ajustements guidés par la simulation et par `npm run content:report`.
- **Les ordres de grandeur suffisent** : la précision au centime n’est pas recherchée. Une valeur sans source officielle est marquée « estimation ».
- **Frais de mandat et crédit collaborateurs** des parlementaires :
  - Les frais de mandat sont versés au budget politique.
  - Le crédit collaborateurs paie d’abord les salaires de l’équipe. Il n’est pas cumulable : la part non utilisée dans le trimestre est perdue et ne va jamais au budget.
- **Hors périmètre :**
  - dotation du parti, rallonge, reversement des indemnités, prêts et plafond des dons légaux : B-09 ;
  - revenus de famille et refonte des origines : B-13. D’ici là, l’argent de départ et les héritages ne suivent que le prix des biens.
- Points tranchés avec le plan :
  - les sénatoriales ne sont pas remboursées, comme en réalité ;
  - jusqu’à B-09, payer une équipe sans mandat parlementaire est difficile, et ce durcissement du début de partie est accepté ;
  - les montants affichés sont nets.

## Barème (par trimestre)

| Poste | Montant | Source ou base |
| --- | --- | --- |
| Député : indemnité | 15 000 € | Environ 5 200 € net par mois ([AN, fiche 7](https://www.assemblee-nationale.fr/dyn/contenu/telechargement/631144/file/Fiche%207%20-%20Situation%20mat%C3%A9rielle%20du%20d%C3%A9put%C3%A9.pdf)), ramené au début des années 2000 |
| Député : frais de mandat (budget politique) | 16 000 € | IRFM : 5 770 € puis 5 840 € brut par mois selon les années ([franceinfo](https://www.franceinfo.fr/politique/cinq-questions-sur-l-irfm-l-indemnite-des-deputes-qui-fait-polemique_805195.html)) ; environ 5 300 € vers 2002 (estimation) |
| Député : crédit collaborateurs | 24 000 € | 9 138 € puis 10 581 € par mois en 2018, « calculé pour trois collaborateurs » ([AN, fiche 11](https://www.assemblee-nationale.fr/dyn/contenu/telechargement/627130/file/Fiche%2011%20-%20Les%20collaborateurs%20de%20d%C3%A9put%C3%A9s.pdf)) ; environ 8 000 € vers 2002 (estimation) |
| Sénateur : indemnité, frais de mandat, crédit | 15 000 / 18 000 / 21 000 € | Même base que le député |
| Maire (ville de 20 000 à 50 000 habitants) : indemnité / budget | 8 000 / 6 000 € | CGCT L2123-23 : 90 % de l’indice brut 1015 ([préfecture de la Dordogne](https://www.dordogne.gouv.fr/index.php/contenu/telechargement/12131/80514/file/fiche%20indemnit%C3%A9s%20de%20fonction%20des%20%C3%A9lus.pdf)) ; budget : estimation (cabinet, réceptions) |
| Conseiller régional : indemnité / budget | 4 000 / 3 000 € | Pourcentage de l’indice 1015 selon la population de la région |
| Conseiller municipal : indemnité / budget | 300 / 500 € | Souvent sans indemnité hors délégation |
| Secrétaire d’État / ministre / Matignon | 30 000 / 33 000 / 50 000 € | Ministres : de 7 800 € à 13 300 € brut par mois au décret du 6 août 2002 ([*Libération*, 14 octobre 2002](http://piketty.pse.ens.fr/files/presse/Liberation141002.htm)) ; Matignon : traitement du ministre majoré de 60 % ([LFR 2002](https://www.senat.fr/leg/tas01-111.html)) |
| Salaires de l’équipe, avant la courbe de compétence (× 1,3 à la compétence de référence 60) | 6 000 à 9 000 € | Coût employeur d’un collaborateur : environ 2 700 € par mois, soit un crédit de 8 000 € pour trois |
| Train de vie spartiate / modeste / confortable / fastueux | 1 200 / 2 700 / 9 000 / 30 000 € | Même le plus sobre se paie (décision du créateur du 1er décembre 2026, qui remplace « le modeste est gratuit » de D-11) : environ 400 € et 900 € par mois (colocation ; deux-pièces, nourriture, transports), puis 3 000 € et 10 000 € par mois ; estimations |
| Enfant à charge | 1 500 € | Estimation, environ 500 € par mois |
| Remboursement de campagne : législatives / municipales / régionales / sénatoriales | 27 000 / 15 000 / 20 000 / 0 € | Code électoral L52-11 : plafond de 38 000 € + 0,15 € par habitant, remboursement à 50 % au-delà de 5 % des voix ([question AN](https://www.assemblee-nationale.fr/dyn/13/questions/QANR5L13QE81571.pdf)) ; sénatoriales non remboursées |
| Meeting : salle des fêtes / congrès / Zénith | 1 000 / 8 000 / 60 000 € | Estimation (location, sonorisation, transport, affiches) |
| Collecte modeste / soutenue / majeure (gain) | 500–1 500 / 4 000–10 000 / 25 000–60 000 € | Estimation, sous le plafond des dons de la loi du 19 janvier 1995 |
| Tracts (un tirage) | 200 € | Estimation |
| Appartement / maison / vignoble / média local / média national | 150 000 / 200 000 / 600 000 / 1 000 000 / 15 000 000 € | Estimation des prix de 2000 |
| Budget politique de départ | 1 000 € | — |

Les valeurs exactes du catalogue sont dans les fiches et dans `content/data/*.json` ; `npm run content:report` signale tout montant hors des bornes déclarées dans `balance.json` (`moneyBands`).

## Conséquences

- Tout le catalogue est recalé d’un coup (B-08) : `career.json`, `entourage.json`, `balance.json`, `wealth.json`, `upgrades.json`, `actions.json`, les événements et l’argent de départ des origines.
- Le contenu suivant (B-16b et au-delà) écrit au nouveau barème : [guide de contenu §6](../content/README.md#6-effets-et-équilibrage).
- Le crédit collaborateurs ajoute une ligne aux relevés du trimestre : `SAVE_VERSION` est incrémentée, sans migration ([décision 0002](0002-sauvegardes-beta.md)).
