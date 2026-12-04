# Notes de version

Le jeu suit des versions `0.x` pendant la beta. Les sauvegardes ne sont pas conservées d’une version de la beta à l’autre ([décision 0002](docs/decisions/0002-sauvegardes-beta.md)) : une partie d’une version précédente est refusée avec un message, jamais effacée. L’avancement détaillé fait foi dans [docs/ROADMAP.md](docs/ROADMAP.md).

## 0.3.1 — Retours du playtest de la beta v3 (4 décembre 2026)

Retours de la partie du créateur en 0.3.0, en trois chantiers. Règles `0.75.0`, sauvegarde format 24 : les parties de la 0.3.0 ne se chargent plus.

**À faire :** relire en jeu les nouveaux textes (cartes, phrases d’issue, événements, titres).

- **Règles et équilibrage** (B-38, #121) : coups bas contre les rivaux payés sur l’argent personnel, coût en influence qui grandit avec le poids du rival ; salaires à mi-temps relevés ; stress des trains de vie revu (modeste −4, confortable −6, fastueux −9) ; temps libre en multiples de 5, compté comme repos (la carte Repos disparaît) ; promesse d’un élu d’opposition convertie en combat d’opposition.
- **Interface** (B-39, #122) : en-tête sur deux lignes, sans initiales, fil de presse qui défile ; barre du bas sans chevauchement à 1 000 px ; pastilles de coût qui nomment la ressource ; ligne « Soutiens » dans la note de cabinet ; segment « Repos » dans la barre de temps ; recrutement en tableau comparatif avec une offre à trois crans ; « Mon QG » et thème « Réseau » ; « Élu d’opposition » ou « de la majorité » au conseil municipal ; textes explicatifs de Ma commune ; accords du maire corrigés.
- **Contenu** (B-40, #123) : 12 phrases d’issue par thème et par issue ; 54 cartes pour les petits thèmes (26 à 27 cartes chacun) ; 22 cartes de mandats ; 50 événements de milieu et de fin de carrière ; 95 titres de presse.

## 0.3.0 — Beta v3 (3 décembre 2026)

La beta v3 ajoute des systèmes (décision du créateur du 3 décembre 2026) : des rivaux incarnés et des arènes où les affronter, la commune, le parti, le Parlement et Matignon. Règles `0.74.0`, sauvegarde format 22 : les parties de la 0.2.3 ne se chargent plus. Le classement et les défis repartent à zéro pour la version 0.3.

**À faire :** le playtest du créateur ; les choix provisoires de chaque chantier restent à valider en jeu.

- **Onglets par arène** (B-30, #112) : l’onglet Politique devient Ma commune, Mon parti, Ma région, Le Parlement et Le Gouvernement, ouverts au fil de la carrière ; médias dans Mon réseau ; scrutins à venir au carnet et dans la barre du bas.
- **Nettoyage** (B-31, #113) : institution « Mode de scrutin » retirée, un seul chiffre net sur les cartes, déclassement réservé aux origines aisées, campagne du colistier qui compte davantage.
- **Mairie et couleur de la commune** (B-32, #114) : tête de liste selon le poids du parti, une seule porte (« Conduire sa liste »), maire sortant et dernières municipales visibles, succession du maire en cours de mandat ; place sur la liste au choix (#110), conseil municipal ouvert aux colistiers des petits partis (#109) et liste divers sans étiquette (#111).
- **Rivaux** (B-33, #115) : jusqu’à trois rivaux incarnés (local, national, parti), avec leurs manœuvres, alliances et sorties ; cartes pour enquêter, négocier, humilier ou rallier.
- **Scandales offensifs** (B-34, #116) : fuiter un vrai dossier ou inventer un scandale, au risque du démenti et de la dénonciation calomnieuse.
- **Déménagement** (B-35, #117) : viser une autre ville aux municipales, jusqu’à Paris par les arrondissements, avec un dauphin pour la commune quittée.
- **Vie du parti** (B-36, #118) : congrès joué en décisions, courants et rival interne.
- **Parlement et Matignon** (B-37, #119) : votes à enjeu, motion de censure et dissolution ; Premier ministre qui engage sa responsabilité, passe un texte au 49.3 et remanie ; fin de carrière sans présidentielle.

## 0.2.3 — Équilibrage et correctifs (1er décembre 2026)

Retours de la partie du créateur en 0.2.2. Règles `0.65.0`, sauvegarde format 14 : les parties de la 0.2.2 ne se chargent plus.

- **Agenda** : toute carte injouable est grisée, même déjà au plan (#99) ; deux préparations au porte-à-porte ne se cumulent plus (#100) ; la pastille de la carte additionne le bonus de palier militant (#105).
- **Interface** : le « Fixe ce trimestre » détaille chaque montant, frais d’accueil compris (#101) ; une décision ne présélectionne plus le premier choix à l’ouverture (#102).
- **Campagne** : l’issue suit la préparation de campagne (#103).
- **Soutiens électoraux** : rendements décroissants, chaque palier plus long à franchir que le précédent (#104).
- **Listes** : rang de départ d’un colistier borné par les sièges que la liste peut espérer, et nouvelle carte « Négocier une meilleure place » (#106).
- **Équilibrage global** (#107) : train de vie incompressible (nouveau train de vie spartiate, « fins de mois impossibles » sans argent), appareil du parti à l’adhésion, stature exigée pour Matignon, dotation du parti revues.

## 0.2.2 — Retours du créateur (1er décembre 2026)

Les chantiers B-22 à B-27, issus des retours du 1er décembre 2026. Règles `0.62.0`, sauvegarde format 12 : les parties de la 0.2.1 ne se chargent plus.

- **Création et départ** (B-22, #90) : départ à 30 ans, situation professionnelle choisie à la création, objectif de carrière déclaré (« Objectif atteint en N trimestres » au bilan, carrière continuable), graine facultative.
- **Partis vivants** (B-23, #91) : départ PS ou RPR tiré, tendances de fond qui dérivent (usure, vagues, événements, joueur locomotive), courbe des intentions de vote dans La France.
- **Leviers de progression** (B-24, #92) : gains de Médias et de Parti selon l’influence, campagne par les cartes Terrain, aléas à issues contrastées.
- **Grandes crises** (B-25, #93) : à partir de 2007, aucune, une ou plusieurs par partie, en trois actes, avec indice de colère et effet cliquet.
- **Juice** (B-26, #95) : fin de trimestre animée, paliers franchis, soirs d’élection et cartes ; animations passables et réduites si le système le demande.
- **Défis et classement** (B-27, #97) : défis entre amis par code ou lien, classement en ligne rejoué contre la triche ([décision 0004](docs/decisions/0004-classement-en-ligne.md)). Le jeu reste entièrement jouable si le classement est injoignable.
- **Interface** : audit visuel global (couleurs de partis uniques, marque des cartes, accords) (#94) ; la barre du bas reste entière après une décision (#96).

## 0.2.1 — Correctifs (30 novembre 2026)

- La prévision de l’argent personnel compte le salaire de l’emploi (#86).
- Les jauges des partis ont toutes la même largeur ; l’étiquette « Votre parti » passe sous le nom (#86).
- L’agenda affiche cinq cartes côte à côte sur un écran de MacBook (1 512 px).

## 0.2.0 — Beta v2 (30 novembre 2026)

La beta v2 applique les décisions du playtest de référence B-02 (D-01 à D-12) : un jeu plus lisible, plus incertain, plus réaliste et purement au tour par tour, dans une interface entièrement redessinée. Règles `0.59.0`, sauvegarde format 8 : les parties de la 0.1.0 ne se chargent plus.

**À faire avant de clore la beta v2 :** B-18, le playtest chronométré (deux carrières, milieu populaire et grande bourgeoisie), par le créateur. L’accès à Matignon (B-17) et les textes des nouvelles cartes de l’agenda (#71, #72) restent à valider en jeu.

### Interface

- Coque à six onglets, tour par tour : carnet permanent, « Fixe ce trimestre », résumé puis détail, retraite dans la barre du bas ; « Accélérer » et « Année suivante » retirés (B-04, #54).
- Agenda en cartes par thème : sept thèmes, cartes à gabarit unique, rotation seedée, épingles, main garantie de trois cartes tirées (B-11, #56 ; B-20, #73).
- Onglets Politique, Vie privée, Mon réseau et La France en tableau de bord, avec pastilles d’alerte (B-19, #69).
- Ajustements en direct : barre du bas sur une ligne, fenêtre de décision, variations animées après le tour, note de cabinet qui raconte (B-20, #73).
- Redesign Claude Design : design system (`rc-*`), coque et Trimestre, fenêtres, onglets, accueil, création et fin de carrière (B-21, #74 à #78).
- Refonte des onglets en cartes et fiches, puis audit du design en quatre lots : listes et tableaux là où on consulte et compare, cartes compactes, « À faire ici » par onglet, plus d’infobulles natives (#79 à #86).
- Numéro de version affiché à l’accueil.

### Règles

- Démarches sans temps, appliquées à la résolution du tour, annulables avant (B-05, #55).
- Montants réalistes : barème trimestriel sourcé, coût de la vie, salaires de l’équipe, frais de mandat (B-08, #57).
- Financement politique : dotation du parti, reversement des indemnités, prêts, dons plafonnés, financement occulte (B-09, #58).
- Emploi à mi-temps ou à plein temps, avec préavis et emplois de complaisance (B-10, #59).
- Effets incertains en fourchettes, lus par l’entourage selon sa compétence (B-12, #60).
- Origines qui agissent dans la durée : revenu de famille, biens, train de vie, affaires héritées (B-13, #64).
- Promesses tirées à chaque campagne (B-14, #66) ; fusions de listes d’entre-deux-tours (B-15, #67).
- Nom du personnage, accords et noms diversifiés (B-07, #62).
- Équilibrage : accès à Matignon réglé provisoirement, écart entre origines, durée simulée (B-17, #70).

### Contenu

- Événements, brèves et titres de presse (B-16a, #61) ; cartes de rotation et opportunités (B-16b, #63) ; emplois, contenu d’origine et promesses (B-16c, #68) ; cinq cartes par thème et par rôle (#71, #72).

### Technique et sauvegarde

- Sauvegardes de beta : une version précédente est refusée avec un message, sans écriture (B-03, #52).
- Réorganisation du dépôt et des documents pour la beta, projection de l’interface découpée par système (B-00, #46 ; B-01, #47).

## 0.1.0 — Beta 1 (28 novembre 2026)

La V1 jouable de bout en bout (fin de la phase 3, #45), publiée comme première beta.
