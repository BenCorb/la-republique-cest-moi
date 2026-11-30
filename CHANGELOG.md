# Notes de version

Le jeu suit des versions `0.x` pendant la beta. Les sauvegardes ne sont pas conservées d’une version de la beta à l’autre ([décision 0002](docs/decisions/0002-sauvegardes-beta.md)) : une partie d’une version précédente est refusée avec un message, jamais effacée. L’avancement détaillé fait foi dans [docs/ROADMAP.md](docs/ROADMAP.md).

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
