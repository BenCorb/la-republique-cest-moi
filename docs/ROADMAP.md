# La République, c’est moi ! — Feuille de route beta

**Mise à jour : 1er décembre 2026.** Phases 0 à 3 terminées : V1 livrée (PR #45), publiée comme beta 1 (tag `v0.1.0`). **Beta v2 publiée en version `0.2.0`** le 30 novembre 2026 (tag `v0.2.0`, [notes de version](../CHANGELOG.md)) ; son playtest chronométré (B-18) reste à faire. Historique complet : [archive/v1/ROADMAP.md](archive/v1/ROADMAP.md).

Ce document est la **source de vérité de l’avancement**. Une case n’est cochée que lorsque son critère est vérifié.

## 1. Objectif de la beta

Consolider le jeu existant et retravailler l’UX/UI. Chaque chantier part d’une fiche ([features/](features/README.md)) : audit, plan validé par le créateur, mise en œuvre, playtest ciblé. Les nouveautés de « l’après V1 » (§4) n’entrent qu’après décision explicite.

**Beta v2** : le jalon qui applique les décisions du playtest de référence B-02 ([dépouillement](playtests/2026-11-28-b-02-reference.md#dépouillement-après-la-session), décisions D-01 à D-12). Il rend le jeu plus lisible (six onglets, démarches sans temps, agenda en cartes), plus incertain et plus rejouable (fourchettes lues par l’entourage, rotation, promesses tirées), plus réaliste (montants, emploi, financement, origines) et purement au tour par tour. Il se termine par un playtest chronométré (B-18). Référence visuelle approuvée par le créateur : [maquette de la coque](maquettes/2026-11-28-coque-beta-v2.html) (textes et chiffres d’exemple).

Contraintes : `AGENTS.md`. Sauvegardes : non conservées pendant la beta, sans migration ([décision 0002](decisions/0002-sauvegardes-beta.md)).

## 2. État

**Chantiers en cours :** B-22 à B-27, issus des retours du créateur du 1er décembre 2026 ([synthèse](https://claude.ai/artifact/1HhtK1uFdXZnJbnZ6hsqi5)), une pull request par chantier, fusionnée dès la CI verte ; le site n’est redéployé qu’à la fin de tous ces chantiers (décision du créateur du 1er décembre 2026). Le playtest chronométré B-18 est repoussé après B-22 à B-26 (un seul). La beta v2 est publiée en version `0.2.0` (30 novembre 2026, [notes de version](../CHANGELOG.md)) : B-00 à B-17 et B-19 à B-21 fusionnés (PR #46 à #78), puis la refonte des onglets et l’audit du design (PR #79 à #86) ; B-02 dépouillé (décisions D-01 à D-12).
**Prochaine étape :** mise en ligne du service B-27 sur le Pi (accord du créateur), puis déploiement du site ; B-18 (deux carrières chronométrées) maintenant que B-26 est fait ; ses retours fixeront l’ordre de consolidation des fiches restantes. Chantiers en parallèle seulement s’ils touchent des fichiers distincts.

| ID | Chantier | Fiche(s) | Décisions | Dépend de | Critère de fin | État |
| --- | --- | --- | --- | --- | --- | --- |
| B-00 | Réorganisation du dépôt pour la beta | — | — | — | Documents dans `docs/`, archive V1, fiches, `npm run verify` ; CI verte | fait (PR #46) |
| B-01 | Découpage de `app/view-model.ts` par système | interface-coque | — | — | Un module de projection par système, `projectView` inchangé ; tous les tests passent sans modification de comportement | fait (PR #47) |
| B-02 | Playtest de référence de la V1 | toutes | D-01 à D-12 | — | Retours triés par fiche, décisions consignées, plan de la beta v2 ; chronométrage reporté à B-18 | fait (dépouillé) |
| **Lot 1 — Fondations** | | | | | | |
| B-03 | Sauvegardes de beta | sauvegarde | 0002 | — | Une sauvegarde d’ancienne version est refusée avec message, export et nouvelle partie, sans écriture ; tests de persistance à jour | fait (PR #52) |
| B-04 | Coque à six onglets et tour par tour | interface-coque, tour-et-acceleration | D-02 (coque), D-07, D-08 (bouton) | B-03 | Six onglets ; carnet permanent ; « Fixe ce trimestre » ; résumé puis détail ; « Accélérer » et « Année suivante » retirés de l’interface (moteur conservé pour la simulation) ; bouton de retraite ; GDD §2 et §2.3 réécrits ; e2e à jour | fait (PR #54) |
| B-05 | Démarches sans temps | agenda, tour-et-acceleration | D-02 (démarches), D-08 | B-04 | Liste des démarches sortie de l’agenda ; application à la résolution dans l’ordre du tour ; annulation avant le tour ; « Démarches signées » au carnet ; retraite en démarche | fait (PR #55) |
| B-11 | Agenda en cartes | agenda | D-02 (cartes, épingles) | B-05 | Sept thèmes, cinq cartes au gabarit unique, panneau de détail, icône par action, types (toujours là, contexte, rotation, ce trimestre), rotation seedée, règles d’épinglage ; `docs/content/actions.md` | fait (PR #56) |
| B-06 | Guide commun de contenu et modèle de commande | evenements-et-contenu | D-12 | — | `docs/content/README.md` (ton, langue, interdits, longueurs, procédure, relecture par échantillon) ; `docs/content/BRIEF.md` révisé pour y renvoyer | fait (PR #51) |
| B-07 | Nom du personnage et diversité des noms | creation-et-profil, personnages-et-relations | D-09 | B-03 | Prénom, nom et accord à la création, tirage seedé ; catalogue élargi et diversifié ; exclusion des personnalités réelles validée ; textes à la 3ᵉ personne accordés | fait (PR #62) |
| **Lot 2 — Économie** | | | | | | |
| B-08 | Montants réalistes | economie-et-organisation, patrimoine, equilibrage | D-11 (montants, frais du député), D-12 (rapport), [0003](decisions/0003-bareme-realiste.md) | B-05 | Barème trimestriel sourcé ; coût de la vie ; salaires de l’équipe ; frais de mandat et crédit collaborateurs ; `npm run content:report` (rendement par point de temps, volumes par thème) | fait (PR #57) |
| B-09 | Financement politique | economie-et-organisation, partis-gouvernement-monde, justice | D-11 (parti, prêts), D-04 | B-08 | Dotation du parti et rallonge ; reversement des indemnités ; prêts de campagne et personnel ; plafond des dons légaux ; payer de sa poche avec fait de financement occulte | fait (PR #58) |
| B-10 | Emploi | patrimoine, creation-et-profil | D-05 | B-05, B-08 | Offres selon parcours ; mi-temps ou plein temps réservé comme un mandat ; préavis d’un trimestre ; emplois de complaisance ; fin à la nomination au gouvernement | fait (PR #59) |
| **Lot 3 — Effets et profils** | | | | | | |
| B-12 | Effets incertains et prévision par l’entourage | agenda, entourage-et-recrutement | D-03 | B-08, B-11 | Fourchettes ; lecture par poste (direction et intensité sans titulaire) ; compétence qui resserre la fourchette et améliore le résultat ; « la dernière fois » | fait (PR #60) |
| B-13 | Origines | creation-et-profil | D-10 | B-08, B-10, B-12 | Revenu de famille, biens, train de vie naturel et déclassement, bonus de famille d’actions, lecture d’une ressource, plafonds et événements propres, affaires héritées | fait (PR #64) |
| **Lot 4 — Campagnes** | | | | | | |
| B-14 | Promesses tirées | promesses | D-06 | B-05 | Déclinaisons par thème, scrutin et couleur politique ; quatre thèmes tirés à la déclaration ; annonce en démarche ; `docs/content/promesses.md` | fait (PR #66) |
| B-15 | Fusions de listes | elections-et-mandats | D-01 | B-05 | Choix du partenaire ; acceptation ou refus ; une tentative ; veto du parti ; coût d’une fusion contre-nature | fait (PR #67) |
| B-19 | Onglets en tableau de bord | interface-coque | D-02 (résumé puis détail), [maquette](maquettes/2026-11-28-coque-beta-v2.html) | B-14, B-15 | Politique, Vie privée, Mon réseau et La France au gabarit de la maquette : cartes résumées ouvertes sur deux colonnes, détail en second niveau, plus de longs panneaux V1 empilés ni de titres en double ; équipe en postes, relations, campagne (sondage, engagements), emploi en cartes ; pastilles d’alerte sur les onglets ; présentation seulement (ni état ni règles) ; e2e et `@layout` à jour, vérifiés à 1 100, 1 280 et 1 440 px | fait (PR #69) |
| B-20 | Ajustements UI/UX en direct | interface-coque, agenda | Décision du créateur du 30 novembre 2026 (main garantie, modifie D-02) | B-19 | Barre du bas sur une ligne, prévision d’en-tête courte, fenêtre de décision (typographie, guillemets, icônes de ce que touche chaque choix), Premiers pas compacts ; agenda en cartes à taille fixe et fiche en surimpression, main garantie de trois cartes tirées, classiques sans limite, plus d’actions hors de portée ; carnet du plan en mini-cartes ; variations animées après le tour ; note de cabinet qui raconte ; présentation seulement, sauf la main garantie (règle) | fait (PR #73) |
| B-21 | Redesign Claude Design | interface-coque, agenda | Demande du créateur du 30 novembre 2026 ; [maquettes et dossier de passation](maquettes/2026-11-30-redesign/LISEZMOI.txt) | B-20 | Design system (tokens, classes `rc-*`) puis écrans au gabarit des maquettes, une PR par étape : coque et Trimestre ; fenêtres (fiche, plan, note, décision, retraite) ; Politique, Vie privée, Mon réseau, La France, Journal ; accueil, création, fin de carrière ; présentation seulement (ni état ni règles) ; site non redéployé avant la fin | fait (PR #74 à #78) |
| **Contenu (en vagues, au fil des chantiers) et validation** | | | | | | |
| B-16a | Contenu, vague 1 : événements et presse | evenements-et-contenu, medias-et-presse | D-12 | B-06 | Événements, brèves et titres de presse dans les formats V1 ; ton du rush relu ; relecture par échantillon faite. Pendant B-04, B-05 et B-11 : ne pas toucher aux fichiers qu’ils modifient | fait (PR #61) |
| B-16b | Contenu, vague 2 : actions de rotation et opportunités | agenda | D-02, D-12 | B-08, B-11 | Au moins cinq cartes par thème hors classiques, opportunités, calibrage par `content:report` ; converties en fourchettes par B-12 | fait (PR #63) |
| B-16c | Contenu, vague 3 : emplois, origines, promesses | creation-et-profil, promesses | D-05, D-06, D-10, D-12 | B-10, B-13, B-14 | Offres d’emploi par parcours, événements d’origine, déclinaisons de promesses ; fiches par type livrées | fait (PR #68) |
| B-17 | Équilibrage de la beta v2 | equilibrage | — | B-08 à B-15, B-16c | Simulation sur les nouvelles règles ; écart entre origines jouable ; accès à Matignon tranché ; durée simulée dans 60–90 min | fait (PR #70) |
| B-18 | Playtest de la beta v2 | toutes | — | B-17, B-26 | Deux carrières chronométrées (milieu populaire, grande bourgeoisie) ; retours triés par fiche ; repoussé après B-22 à B-26 (décision du créateur du 1er décembre 2026) | à faire |
| **Lot 5 — Retours du 1er décembre 2026** ([synthèse](https://claude.ai/artifact/1HhtK1uFdXZnJbnZ6hsqi5)) | | | | | | |
| B-22 | Création et départ | creation-et-profil | Décisions du créateur du 1er décembre 2026 (départ à 30 ans, emploi de départ, fin choisie) | — | Départ à 30 ans et argent de départ revu ; situation professionnelle choisie à la création (sans emploi, mi-temps, plein temps ; poste tiré selon l’origine et le terrain, complaisance exclue) ; objectif de carrière déclaré, « Objectif atteint en N trimestres » au bilan, carrière continuable ; graine facultative | fait (PR #90) |
| B-23 | Partis vivants | partis-gouvernement-monde | Idée 7 (départ PS ou RPR tiré, joueur acteur du monde, un troisième parti peut gagner, vagues inspirées du réel) | — | Départ PS ou RPR selon la graine ; tendances de fond qui dérivent (usure, vagues, événements, joueur locomotive, thèmes imposés) ; courbe des intentions de vote dans La France | fait (PR à venir) |
| B-24 | Leviers de progression | equilibrage, agenda | Idées 1 à 3 (Médias et Parti selon l’influence ; pertes avec le même levier ; issues contrastées multipliées) | B-22 | Multiplicateur par statistique gagnée, garde-fous ; campagne par les cartes Terrain ; aléa à issues contrastées ; équilibrage simulé | fait (PR #92) |
| B-25 | Grandes crises | partis-gouvernement-monde | Idée 8 (pas avant 2007, zéro, une ou plusieurs par partie) | B-23 | Risque cumulatif, catalogue, arc en trois actes, indice de colère, effet cliquet, cordon sanitaire | fait (PR à venir) |
| B-26 | Juice | interface-coque | Idée 4 | B-24 | Fin de trimestre animée, puis paliers, soirs d’élection et cartes ; animations passables et réduites sur demande du système | fait (PR à venir) |
| B-27 | Défis et classement | sauvegarde, bilan-et-carnet | Idées 5 bis et 6 ; exception « backend » du classement à consigner dans `docs/decisions/` (numéro 0004, le 0003 étant pris) dans sa pull request | B-22, règles stabilisées | Deux suites de tirages (monde, joueur) ; code ou lien de défi ; classement en ligne sur le Raspberry Pi du créateur, rejeu anti-triche | code fait (PR à venir) ; mise en ligne sur le Pi à faire avec l’accord du créateur |

**Ordre et dépendances (validé par le créateur le 29 novembre 2026).** D’abord ce qui change la forme de tout le reste : sauvegardes, coque, démarches, puis l’agenda en cartes, avancé dans le lot 1 pour livrer d’un bloc la refonte visuelle (décision déléguée au 28 novembre 2026 : les cartes lisent les montants du catalogue, que B-08 recalera sans les refaire). Puis l’économie, parce que ses barèmes conditionnent l’emploi, les origines, les fourchettes et le rapport d’équilibrage. Puis les effets incertains et les origines, les campagnes, et enfin l’équilibrage et le playtest. Le contenu se produit en trois vagues (B-16a, b, c) dès que le guide commun (B-06) et le format de chaque système existent : les montants ne bloquent pas, B-08 recale tout le catalogue d’un coup ; deux modifications simultanées d’un même fichier restent interdites. Chaque chantier commence par l’audit de sa fiche (§3) : les fiches qu’il touche en sortent consolidées.

**Hors beta v2.** Les fiches peu touchées par B-02 (justice hors D-04, institutions, médias et presse, santé et fin, bilan et carnet, soutiens et militants, sauvegarde hors B-03) seront consolidées après la beta v2, dans un ordre fixé après B-18.

## 3. Méthode d’un chantier

1. Branche `<type>/b-NN-<sujet>` depuis `main` à jour.
2. **Audit** de la fiche (premier commit, documentaire) : règles en vigueur, décisions provisoires, problèmes d’UX/UI, décisions B-02 qui la concernent.
3. **Plan** soumis au créateur ; décisions consignées dans la fiche.
4. Mise en œuvre par petits commits (`Refs: B-NN`), tests, fiche et documents à jour dans la même pull request.
5. `npm run verify` puis `npm run test:e2e` si l’interface ou la sauvegarde change ; CI verte ; fusion « squash ».
6. Playtest ciblé (`docs/playtests/`) ; la fiche passe à « consolidé ».

## 4. Après la V1 (hors beta sauf décision)

Présidentielle et ses mécaniques ; scission et création de parti ; activités parallèles autres que l’emploi (consultant, auteur, chroniqueur ; l’emploi entre dans la beta, D-05) ; déménagement, parachutage, grandes villes et départementales ; outre-mer ; plusieurs médias par région ; trafic d’influence ; délégation complète des tâches de l’organisation ; débauchage par un rival et réputation d’employeur.

Ajouts du dépouillement B-02 : montages financiers élaborés (association écran, prête-noms ; D-04) ; plusieurs tentatives de fusion (D-01) ; générateur de squelettes de contenu (D-12).

**Hors périmètre :** version mobile dédiée, multijoueur, comptes, stockage serveur, IA générative en cours de partie, méta-progression, prestige, gestion exhaustive d’un pays ou d’entreprises.

## 5. Décisions attendues du créateur

Tranchées le 29 novembre 2026 : l’ordre des chantiers (§2) est validé ; la beta v2 est publiée en version `0.2.0` (fait le 30 novembre 2026, avant le playtest B-18).

- Accès à Matignon : réglé en B-17 (décision déléguée, provisoire, à valider par le créateur ; [partis-gouvernement-monde](features/partis-gouvernement-monde.md)).
- Déplacement du dépôt local hors de `~/Documents` (iCloud) : des copies « nom 2.ext » apparaissent encore dans `build/`.
