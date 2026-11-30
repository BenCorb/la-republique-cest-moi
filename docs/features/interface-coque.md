# Coque d’interface et système visuel

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : en chantier (B-19, en revue).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Ce qui est commun à tous les écrans : en-tête, onglets, alertes, carnet du plan, bandeau de sauvegarde, composants partagés et identité visuelle. Point d’entrée de tout chantier UX/UI transversal.

## Références

- GDD : §13 (interface et direction artistique)
- DESIGN : tout le document, en particulier §3, §7 et §10.10 (identité retenue)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §9.1 (interface jouable)
  - ARCHITECTURE §8.4 sexdecies (direction visuelle et composants)
  - ARCHITECTURE §8.4 septdecies (plan permanent)
  - ARCHITECTURE §8.4 terquadragesies (cohérence visuelle finale)
  - PLAYTEST (archive) : playtest B1 et B2
  - AUDIT_V1 (archive)

## Code

- Moteur (`src/lib/game/engine/`) : —
- Contenu (`src/lib/game/content/data/`) : —
- Projection (`src/lib/game/app/`, modules `view/shared.ts`, `view/shell.ts`, `view/dashboard.ts`, `view-model.ts`) : `PlayerView` (`fixed`, `fixedBalance`, `sections`), `Alert`, `ChipView`, `TrendView` ; `app/format.ts`
- Interface (`src/lib/components/`) : `shell/*` (GameLayout, GameShell, HeaderStat, AlertBar, SaveBanner, TurnControls, tabs.ts), `tabs/*` (QuarterTab, PoliticsTab, PrivateTab, NetworkTab, FranceTab, Section, Tile, Meter, FixedCard, sections.svelte.ts), `common/*` (identity.ts, EffectChip, StatBar, ScoreBars, Sparkline…), `dashboard/*`, `routes/+page.svelte`, `routes/layout.css`
- Tests (`tests/`) : `unit/interface.test.ts`, `unit/shell-view.test.ts`, `unit/visual-identity.test.ts`, `unit/controller.test.ts`, `e2e/game.e2e.ts`

## État V1

- Dix onglets, aucune page factice ; vérifiés à 1 100, 1 280 et 1 440 px.
- Pastilles de coûts et d’effets, barres à paliers, tuiles de ressources, alertes à trois niveaux.

## Règles en vigueur

- **Coque** (`shell/GameLayout.svelte`, gabarit du redesign B-21) : hauteur de la fenêtre, seules les colonnes défilent. En-tête sur deux bandes : marque, médaillon à initiales, nom, « fonction · étiquette », territoire ; puis date et âge (lien « Note du … »), six indicateurs (médaillon de la ressource, valeur, prévision ou palier et jauge ; libellé pour le lecteur d’écran seulement ; cellule au rouge si la santé ou le stress l’est). Au-delà de 100 000 €, l’en-tête abrège les montants et leur prévision (« 153 k€ », « 1,34 M€ », `formatMoneyShort`, B-08) ; le montant exact reste en infobulle et pour le lecteur d’écran. Chaque onglet s’ouvre sur un en-tête d’écran : titre et « À faire ici » (`shell/screen-todo.ts`, audit B-21, décision déléguée, provisoire), deux ou trois actions de l’onglet dont chacune mène à sa section : points encore libres ou plan à corriger (Trimestre), campagnes à mener et promesses à préparer (Politique), affaire en justice, santé, stress, offres d’emploi quand on n’en a pas (Vie privée), CV à examiner ou postes à pourvoir (Mon réseau), article critique (La France). Les alertes sont dans la barre du bas (`AlertBar`) : première urgence écrite, « à traiter » et informations en compteurs qui ouvrent la liste vers le haut. Sous 1 300 px, la coque passe en compact (indicateurs et thèmes resserrés).
- **Trimestre** (B-21) : Premiers pas en une ligne à segments, sélecteur de thèmes (nombre de cartes ou « n au plan »), toutes les cartes du thème à la suite en `rc-card`, sans rubriques (cartes tirées d'abord, reconnaissables à leur étiquette) (tampon « +n » au plan), « Fixe ce trimestre » en livre de comptes. Carnet : sablier des points libres, mini-cartes (épingle et retrait au survol), temps réservé en mini-cartes hachurées, place libre (ouvre la recherche), démarches tamponnées « Signé », fin de trimestre prévue (stress, santé) en jauges à prévision hachurée.
- **Journal** (B-21) : une entrée par trimestre (calendrier, « Le coup du trimestre : … » et ses pastilles, tampon « Classé », lignes à icône de rubrique), filtres Tout, Décisions, Argent, Presse et Élections (historique électoral : résultats et procès-verbal en fiche, campagnes et mandats passés, promesses closes) ; une année à la fois, la plus récente par défaut, sélecteur à côté des filtres (précédente, suivante, toutes) ; filtre et année sont un état d’interface.
- **Six onglets** (D-02, `tabs.ts`), dans une colonne gauche de 200 px ; Trimestre par défaut et après chaque tour :
  - **Trimestre** : agenda, puis sections « Fixe ce trimestre », « Situation » (ressources, dernier trimestre, profil, organisation), « Soutiens et tendances » ;
  - **Politique** : « Élections et campagnes » (calendrier, candidatures, campagnes, résultats, promesses), « Mandats », « Parti » (étiquette, adhésion ou départ, carrière dans le parti), « Médias » ;
  - **Vie privée** : « Santé et stress », « Exposition et justice », « Patrimoine » ;
  - **Mon réseau** : « Équipe », « Organisation et financement », « Relations » ;
  - **La France** : « Contexte national », « Partis et intentions de vote », « Institutions », « Presse » ;
  - **Journal**.
- **Sections de Trimestre** (`tabs/QuarterTab.svelte`) : titre et une ligne de résumé calculée par la projection (`PlayerView.sections`, `app/view/shell.ts`), à plat, sans dépliant (audit B-21) ; `tabs/sections.svelte.ts` ne garde que les demandes d’ouverture posées par la coque (le fil de presse de l’en-tête ouvre les actualités), état d’interface hors sauvegarde.
- **Onglets en tableau de bord** (B-19, gabarit B-21) : Politique, Vie privée, Mon réseau et La France rangent leurs sections (`tabs/Tile.svelte`) sur deux colonnes (une seule sous 672 px de contenu, soit vers 1 100 px de fenêtre), les principales en pleine largeur. Chaque section porte un titre `rc-section` et sa ligne de résumé (sur plusieurs lignes, jamais tronquée), puis l’essentiel en panneau (`rc-panel`) ou en rangée de cartes `rc-card` (`tabs/InfoCard.svelte`). Aucun dépliant : le détail et les actions d’une carte s’ouvrent dans une fiche, d’un clic n’importe où sur la carte ou la ligne ; le curseur reste la flèche (choix du créateur, 30 novembre 2026), seul le survol signale la carte. Fiche : `common/Sheet.svelte`, gabarit de la fiche de carte de l’agenda. Règles de carte : titre sur trois lignes au plus et surtitre sur plusieurs lignes, sans « … » ; chiffre clé dans la pastille du bandeau, échéance dans la marque ; complément en bulle du design, jamais l’infobulle native. Le bouton d’ouverture d’une carte se réduit à un chevron (la carte entière s’ouvre au clic) ; seules les vraies actions gardent un mot (Signer, Préparer, Réformer, Changer). Hors Trimestre, les cartes d’onglet sont compactes (`rc-card--compact`, audit B-21) : bandeau d’une ligne (icône ou médaillon, sablier, prix, marque) au lieu de 104 px, hauteur au contenu, cartes d’une rangée alignées sur la plus haute ; la grande face reste aux cartes de l’agenda. Surtitres, pastilles et marques à 11 px au moins ; les démarches ne répètent pas leur description sur la carte (elle est dans la fiche). Les emprunts prennent la couleur de l’argent, le rouge restant réservé aux pertes et aux alertes. Règle de l’audit B-21 : une carte pour ce qu’on joue ou prépare (agenda, scrutins, promesses, offres, équipe, améliorations, démarches), une ligne pour ce qu’on consulte, un tableau ou des barres pour ce qu’on compare. Registres en lignes cliquables (`rc-rows`, la ligne entière ouvre la fiche) : mandats, médias (triés, ceux qui vous suivent d’abord), relations (sur deux colonnes) ; partis en course aux intentions de vote triée (`rc-race`, adhésion dans la fiche) ; tableaux (`rc-table`) : institutions (régime en vigueur, « Réformer ») et placements d’Investir (prix, rendement, possédés) ; base militante et budget politique en chiffres forts en tête d’« Organisation et financement ». Les démarches sans temps sont des cartes (`common/ProcedureCards.svelte`) ; une démarche indisponible garde son bouton grisé suivi d’un ⓘ qui donne le motif (`ProcedureButton`).
  - **Politique** : scrutins et campagnes en cartes (sondage en fourchette dans la pastille, préparation, « Gérer » ouvre la fiche du scrutin : candidature, engagements annoncés ; « Historique › » mène au filtre Élections du Journal) ; promesses en cours en cartes (avancement, échéance, « Préparer ») ; mandats en cartes (terme, cumul et incompatibilités en ⓘ, démission dans la fiche) ; parti (carte du parti et ses démarches) ; médias (une carte par titre, interview et déjeuner dans la fiche).
  - **Vie privée** : Emploi en pleine largeur (emploi actuel, offres en cartes ; horaires et signature dans la fiche de l’offre) ; Patrimoine en pleine largeur (valeur nette, train de vie, biens, emprunts regroupés en une carte, démarches de prêt ; rangée « Investir » ; une fiche par élément) ; Santé et famille ; Exposition et justice.
  - **Mon réseau** : l’équipe en cartes (titulaire en médaillon, salaire en pastille, compétence ; poste ouvert en emplacement « Recruter › » ; fiche du poste : mission, candidats, recherche, séparation) ; postes fermés en une pile dont « Conditions › » ouvre la fiche de recrutement (attractivité, masse salariale, prérequis des postes fermés, anciens collaborateurs) ; Organisation et financement (base militante, budget, groupes et démarches en cartes ; rangée « Développer l’organisation » des améliorations, achat dans la fiche) ; Relations (toutes les personnes en cartes, les actives d’abord, fiche de la personne).
  - **La France** : partis en cartes (sigle en médaillon, intentions de vote en pastille, « Votre parti » ou « Au gouvernement » en marque, adhésion sur la carte ; programme dans la fiche) ; Contexte national à plat (exécutif, époque, indicateurs en barres) ; la presse du trimestre en coupures `rc-press`, « Toutes les actualités › » (et la coupure de l’en-tête) ouvre la fiche des actualités ; Institutions en cartes (niveau en vigueur ; échelle et propositions de réforme dans la fiche).
- **Pastilles d’onglet** (`PlayerView.tabBadges`, B-19) : un mot court à droite de l’onglet, rouge ou ocre, lu comme description du bouton ; aucune quand rien ne presse ni en fin de carrière.
- **« Fixe ce trimestre »** (`PlayerView.fixed`) : revenus et charges certains du trimestre en préparation, hors actions du plan, dans l’ordre du tour : train de vie, organisation (production nette par amélioration active), indemnités de mandat, salaires de l’équipe, base militante (cotisations et accueil). Vide une fois la carrière terminée. Présenté en livre de comptes (B-21, retour du créateur) : une ligne par poste (précision entre parenthèses en petite ligne grise), une colonne par ressource dans l’ordre de l’en-tête, montants alignés à droite en vert ou rouge, colonne « Autres » pour les effets sans montant, et « Solde du trimestre » en pied (`PlayerView.fixedBalance`, somme des montants certains par ressource).
- **Carnet du plan** permanent en colonne droite de 300 px dès 1 100 px (`PlanNotebook`) ; en dessous, bouton compact qui ouvre le panneau `PlanSheet`.
- **Barre du bas** (`TurnControls`) : une seule ligne à 1 100, 1 280 et 1 440 px. À gauche « Se retirer de la vie politique » (ou « Retraite annoncée… Renoncer ») ; puis motif de blocage (à la ligne si besoin), rappel des épinglages, état de sauvegarde ; à droite Accueil, Exporter, « Trimestre suivant », jamais renvoyés à la ligne. « Temps utilisé » n’y figure que sous 1 100 px, quand le carnet est masqué.
- **Prévision d’en-tête** (`HeaderStat`) : une ligne, sans débordement. Une prévision non chiffrée (part lue par personne de l’équipe) s’écrit par le seul mot de direction, sans seconde flèche ni « prévu » (« ↑ en hausse », `ResourceView.forecastUnread`) ; le détail « en hausse, non chiffré (poste à pourvoir) » reste en infobulle et pour le lecteur d’écran.
- **Fenêtres** (B-21, gabarit `rc-window`) : en-tête commun (date en calendrier `CalendarDate`, surtitre, titre en Zilla Slab, tampon `Stamp`), corps sur papier, pied à boutons ; fond assombri.
  - **Fiche de carte** : panneau d’illustration du thème (temps, prix, marque), texte, formats et cibles en petites cartes avec leur bouton d’ajout.
  - **Modifier le plan** (`PlanSheet`) : jauge de temps, ordre d’exécution en cartes numérotées (épingle, retrait, déplacement ← →), erreurs et notes, démarches tamponnées, prévision ; recherche « Ajouter une activité » ; pied « Tout retirer » et « Terminer ».
  - **Décision** (`DecisionDialog`) : tampon de catégorie, choix en cartes `rc-choice` (titre, tendances en italique, coûts, ce que le choix touche en icônes), touches 1 à 9 ; le résultat remplace les choix dans la même fenêtre (titre du choix entre guillemets sans double paire, `quoteLabel`, encadré « Ce qui s’est passé », pastilles précédées de « Conséquences : »).
  - **Retraite** : « Lettre de démission » rappelant fonction et ressources, « Rester en politique » par défaut, « Annoncer ma retraite » en danger.
- **Accueil, création, fin de carrière** (B-21) : la coque hors partie (`GameShell`) porte le filet tricolore et la marque en petites capitales. L’accueil s’ouvre sur le grand titre et un éventail décoratif de cartes ; reprendre, nouvelle carrière, importer ; carnet des carrières en coupures de presse avec distinctions. La barre du bas de l’accueil affiche la version du jeu (« Beta 0.2.1 »), lue dans `package.json` et injectée par Vite (`__APP_VERSION__`). La création range nom, accord, région puis origine et terrain en cartes à choisir ; « Votre point de départ » (colonne droite) détaille le choix courant : texte, effets, effets durables, premières cartes. Le bilan est une une de journal (`rc-une`) : rubrique, gros titre, médaillon et tampon, puis moments marquants, distinctions et parcours en trois colonnes.
- **Premiers pas** (`FirstSteps`) : à l’onglet Trimestre, une ligne (« Premiers pas · n/6 », étape en cours, « Voir les étapes », « Aller à : … », fermeture) ; consigne et liste des six étapes dépliables, repliées par défaut. À 1 440 × 900, les cinq cartes de l’agenda restent visibles sans défiler au premier trimestre. Ailleurs, bulle inchangée sur l’onglet où agir.
- La main de l’agenda tient cinq cartes côte à côte dès 1 496 px de fenêtre (écran de MacBook à 1 512 px, souhait du créateur, 30 novembre 2026) : marge du contenu de 24 px, 10 px entre les cartes ; quatre en dessous.
- Les tuiles de thème de l’agenda réservent la ligne « n au plan » même vide : ajouter une activité ne décale pas la page.
- **Carnet du plan** (`PlanNotebook`, B-20) : jauge de temps au sablier (« utilisé / disponible », restants à côté) puis barre par couleur de thème, visible même vide ; chaque activité en mini-carte (carré d’icône du thème, mention de mandat, titre, pastille sablier, épingle, retrait) ; démarches signées sous un tampon « Signé » ; état vide sur une ligne.
- **Variations après le tour** (B-20) : tant que la note de cabinet est ouverte, les jauges de l’en-tête gardent leur valeur d’avant le tour ; à sa fermeture, elles glissent vers la nouvelle et chaque cellule affiche sa variation environ 2,5 s (`DeltaFlash`, sans animation sous prefers-reduced-motion).
- **Note de cabinet** (B-20, gabarit B-21) : tampon « Confidentiel » ; à gauche l’activité qui a le plus rapporté, en carte d’agenda en lecture seule (`CardFace`), puis trois faits marquants au plus ; à droite l’article de presse du trimestre en coupure (titre du média) ; dessous, point de départ ou variations en pastilles ; pied « Préparer », « Ouvrir le journal » et « + n lignes au journal ».
- **Fenêtre de décision** : chaque choix montre les icônes de ce qu’il touche (ressources, jauges, soutiens, préparation), jamais le sens ni le montant (`ChoiceView.touched`).
- Identité visuelle : DESIGN §10.10 (tokens de `routes/layout.css`, pastilles `EffectChip`, barres `StatBar`, `TierBadge`). Vérifiée à 1 100, 1 280 et 1 440 px (tests `@layout`).

## Décisions provisoires à confirmer

- Répartition des sections entre onglets (B-04, déléguée, provisoire) : exposition et justice dans Vie privée ; médias dans Politique ; soutiens dans Trimestre ; étiquette du joueur dans Politique, liste des partis dans La France ; historique électoral dans le Journal (filtre Élections, refonte B-21, validée par le créateur le 30 novembre 2026).
- Plus aucune section repliable (audit B-21) : Trimestre range « Fixe ce trimestre », « Situation » et « Soutiens et tendances » à plat sous l’agenda, comme les autres onglets ; résumés à la ligne, jamais tronqués.
- « Fixe ce trimestre » ne compte pas les missions de l’équipe ni les effets d’événements, incertains (B-04, délégué).
- Carnet du plan conservé en colonne droite (D-02, délégué).
- Pastilles d’onglet (B-19, décision déléguée, provisoire) : Politique « Campagne » (candidature en cours) ; Vie privée « Justice » (dossier ouvert), « Inéligible », « Santé » (santé au rouge) ou « Stress » (stress au rouge), la plus grave seule ; Mon réseau « N CV » (candidats à examiner) ; La France « Presse » (article critique vous concernant au dernier trimestre). Trimestre et Journal n’en portent pas.
- Sondage de la carte de campagne (B-19, décision déléguée, provisoire) : la maquette montre toutes les listes ; le jeu ne publie que la fourchette du joueur face à l’adversaire principal, seule donnée de sondage de la projection. Un sondage par liste demanderait une règle nouvelle, hors B-19.
- Ajustements de lisibilité de la coque (B-20, décision déléguée, provisoire, 30 novembre 2026) : choix des faits ajoutés à la note (activité la plus rentable : influence, soutiens et argent par tranche de 100 €) ; durée des variations de l’en-tête ; priorité du motif de blocage sur les autres statuts de la barre du bas ; « en nette hausse » / « incertain » comme mots courts de prévision non chiffrée ; libellé « Conséquences : » ; Premiers pas repliés par défaut.
- **Infobulles** (B-21, retour du créateur, 30 novembre 2026) : une info complémentaire reste au survol mais est toujours signalée (`common/Tip.svelte`) : soulignement pointillé sur un texte, petit « i » sur une icône ou une pastille, bulle au style du design ouverte au survol, au clic et au clavier, fermée par Échap. Une raison de blocage d'un bouton désactivé passe par un « i » à côté du bouton. Dans une carte déjà cliquable, la bulle s'ouvre au survol seul (sans repère ajouté, curseur de la carte) : sablier, coût, marque, icônes d'effet, pastilles d'effet. Plus aucune infobulle native : un texte long passe à la ligne, et le libellé complet d’une mini-carte du carnet passe par la bulle du design (`use:tip`), qui ne se superpose plus à une bulle du navigateur. Appliqué au territoire de l'en-tête, aux traits des personnes, aux distinctions, aux ambitions de la création, aux raisons de blocage (vérification, entretien, retraite) et à l'avertissement de paiement sur fonds personnels.
- Redesign B-21 (décision déléguée, provisoire, 30 novembre 2026) : « À faire ici » = plan à corriger (Trimestre) ou pastille de l’onglet ; alertes déplacées dans la barre du bas ; fil de presse tournant gardé à droite de la bande d’identité, rhabillé en coupure de journal (papier, nom du titre en capitales, manchette en caractères de titre ; rétabli à la demande du créateur) ; rappel des épinglages réservé au lecteur d’écran (l’épingle est sur la mini-carte) ; « Situation » et « Soutiens et tendances » gardés repliés sous Trimestre, absents de la maquette.
- Contenu des cartes résumées (B-19, délégué, provisoire) : quatre relations, quatre médias, trois scrutins, trois coupures de presse au plus ; la carte Relations ne montre que les personnes actives, les autres restent dans le détail.

## Limites connues

- Les fiches reprennent en partie les panneaux V1 (blocs bordés dans la fiche) ; leurs titres internes en double sont masqués visuellement mais gardés pour les lecteurs d’écran.
- L’onglet Trimestre garde ses sections repliables (B-04) ; les quatre autres onglets n’ont plus de dépliant (B-21).
- Pas d’audit automatisé d’accessibilité ; zoom à 125 % non testé.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-02 (six onglets, carnet, résumé puis détail) → B-04 ; référence visuelle : [maquette de la coque](../maquettes/2026-11-28-coque-beta-v2.html).
- [x] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées (B-04)
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [x] Plan de consolidation validé par le créateur (28 novembre 2026, B-04) :
  - Trimestre (onglet par défaut et après chaque tour) : agenda, « Fixe ce trimestre », situation, soutiens et tendances ;
  - Politique : élections et campagnes, mandats, parti, médias ;
  - Vie privée : emploi (B-10), santé et stress, exposition et justice, patrimoine ;
  - Mon réseau : équipe, organisation et financement, relations ;
  - La France : contexte, partis et intentions de vote, institutions, presse ;
  - Journal ;
  - chaque section s’ouvre sur une ligne de résumé calculée par la projection, le détail à la demande ; carnet inchangé à droite.
- [x] Mise en œuvre, tests et fiche à jour (B-04)
- [x] Onglets en tableau de bord au gabarit de la maquette, pastilles d’onglet (B-19)
- [x] Redesign Claude Design (B-21, [DESIGN.md §11](../DESIGN.md#11-redesign-claude-design-b-21-30-novembre-2026)) :
  - [x] Design system : tokens, classes `rc-*`, maquettes archivées
  - [x] Coque et Trimestre
  - [x] Fenêtres : fiche de carte, Modifier le plan, note de cabinet, décision, retraite
  - [x] Politique, Vie privée, Mon réseau, La France, Journal
  - [x] Accueil, création, fin de carrière
