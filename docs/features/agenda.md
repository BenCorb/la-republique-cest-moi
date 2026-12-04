# Agenda et actions

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : B-05 fait (démarches sans temps, PR #55) ; B-11 fait (agenda en cartes, PR #56) ; B-12 fait (effets incertains et prévision par l’entourage, PR #60) ; B-16b en revue (cartes de rotation et opportunités).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Composer le plan du trimestre avec le temps disponible : cartes d’actions par thème (les classiques, toujours disponibles, et une main de trois cartes tirées, renouvelée chaque trimestre), formats (modeste, soutenu, majeur), activités ponctuelles ou épinglées, prévision des coûts et effets. À côté, les démarches sans temps signées depuis les fiches (B-05).

## Références

- GDD : §5.1 (actions manuelles)
- DESIGN : §4.3 (agenda et planification), §10.10
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §7.1 bis (actions, conditions, effets)
  - ARCHITECTURE §8.3 terdecies (agenda par thèmes)
  - ARCHITECTURE §8.4 decies, §8.4 duodecies (épinglage, activités ponctuelles, retrait automatique)
  - ARCHITECTURE §8.4 septdecies (plan permanent dans la coque)
  - ARCHITECTURE §8.4 quinvicies (montée en échelle des actions)

## Code

- Moteur (`src/lib/game/engine/`) : `plan.ts` (`previewPlan`, `executePlan`, `carryOverPlan`, `prunePlan`, `isProcedure`, `resolutionOrder`), `agenda.ts` (`agendaDraw`, `drawnThisQuarter`, `pinnableAction`), `forecast.ts` (`forecastReaders`, `forecastAction`, `drawForecast`, `forecastArrow`), `scale.ts`, `conditions.ts`, `effects.ts`
- Contenu (`src/lib/game/content/`) : `data/actions.json` (`themes`, `categories[].theme`, `card`, `icon`, `contextNote`), `icons.ts` (liste fermée), `data/balance.json` (`forecast`, B-12) ; fiche de commande [`docs/content/actions.md`](../content/actions.md)
- Projection (`src/lib/game/app/`, modules `view/agenda.ts` et `view/forecast.ts` : `forecastChip`, `forecastNote`, `lastTime`) : `AgendaView`, `AgendaThemeView`, `AgendaCardView`, `AgendaTargetView`, `PlanView`, `PlanStepView`, `CatalogItemView`, `ActionGroupView`, `ActionFormatView`
- Interface (`src/lib/components/`) : `agenda/Agenda.svelte` (thèmes, cartes, détail), `agenda/PlanPanel.svelte`, `agenda/TimeBar.svelte`, `agenda/plan-segments.ts` (`pinLabel`), `common/action-icons.ts`, `shell/PlanNotebook.svelte`, `shell/PlanSheet.svelte` ; démarches : `common/ProcedureButton.svelte`, `common/ProcedureList.svelte`
- Tests (`tests/`) : `unit/forecast.test.ts`, `unit/agenda-cards.test.ts`, `unit/plan.test.ts`, `unit/agenda.test.ts`, `unit/scale.test.ts`, `unit/procedures.test.ts`, `e2e/game.e2e.ts`

## État V1

- Actions regroupées par thème ; activités ponctuelles par défaut, épinglage explicite ; étapes devenues impossibles retirées avec notice.
- Carnet du trimestre visible dans la colonne droite de tous les onglets ; feuille « Modifier le plan » avec recherche.
- Formats modeste, soutenu et majeur selon l’échelle de la carrière.

## Règles en vigueur

Tirées du code après B-05 et B-11 (28 novembre 2026).

- **Actions et démarches** (D-02, B-05) : une action du catalogue marquée `"procedure": true` est une **démarche** ; le schéma impose 0 point de temps à une démarche et au moins 1 à une activité. Les autres coûts, conditions, motifs, limites par trimestre, familles et plafonds annuels s’appliquent comme aux activités.
- **Plan** : liste ordonnée d’étapes `{ kind: 'action', id, target?, pinned? }` ou `{ kind: 'purchase', id }` ; brouillon local du contrôleur, jamais sauvegardé (`GameState` ne le contient pas). Le contrôleur range les démarches en tête, dans l’ordre de signature. **Ordre de résolution** (`resolutionOrder`, décision du créateur) : démarches puis activités, à l’étape 2 du tour (ARCHITECTURE §5.1) ; la prévision suit le même ordre, de sorte qu’une adhésion, une vente ou un don signés financent ou débloquent une activité du même trimestre.
- **Validation unique** (`previewPlan`), reprise telle quelle par `commitTurn` : action connue, époque atteinte, cible valide selon `target` (parti, scrutin, campagne, candidat, collaborateur, recherche, promesse, engagement, réforme, média, mandat, élément, bien), `maxPerTurn`, un seul format par famille et par trimestre, plafond annuel de famille (dons : 30 000 € par année civile), condition `requires` (motif `unavailableReason`), temps disponible, ressources. Simulation sur un état de travail : coûts et gains certains appliqués dans l’ordre, effets aléatoires comptés à leur pire borne ; une étape fautive est signalée puis ignorée.
- **Temps** : 100 points par trimestre, moins le temps réservé par les mandats, plus le temps rendu par les collaborateurs (par multiples de 5, au moins 5 par mission qui en rend) ; non cumulable. Le temps laissé vide compte comme du repos (− 1 de stress par tranche de 5 points, [santé](sante-et-fin.md)) : la barre de remplissage le montre en segment « Repos (− n de stress) », pointillé vert, après les thèmes (`PlanView.rest`). Le temps du plan compte aussi dans la charge de travail (stress, santé).
- **Ajout** (`addStep`) : une étape déjà impossible est refusée avec son motif. **Annulation** (`removeStep`, `cancelStep`) : tant que le trimestre n’est pas joué ; le plan est ensuite nettoyé, car annuler une démarche peut rendre une activité impossible. **Nettoyage** (`prunePlan`) : la première étape fautive dans l’ordre de résolution est retirée et le plan revalidé, avec notice « Plan ajusté ».
- **Reconduction** (`carryOverPlan`) : seules les activités épinglées passent au trimestre suivant, puis sont nettoyées ; ni un achat, ni une démarche, ni une carte tirée (rotation, opportunité) ne s’épinglent : la validation les refuse et elles ne sont jamais reconduites.
- **Familles à l’échelle** : collecte, réunion publique, don à son organisation, avance de campagne ; trois formats (modeste, soutenu, majeur) sous une seule ligne.
- **Où l’on planifie** : l’agenda en cartes (onglet Trimestre, ci-dessous) ; la recherche de « Modifier le plan » ne couvre que les cartes sans cible du trimestre (pas de recherche de secours, décision du créateur). Interviews, déjeuners de rédaction, recherches de collaborateur, entretiens et vérifications sont des cartes dont la cible se choisit dans le détail ; ils restent aussi dans leur fiche (La France › Presse, Mon QG › Équipe). Les autres actions ciblées (réformes, promesses, ralliements…) se planifient depuis leur fiche. **Aucune démarche** n’apparaît dans l’agenda ni dans la recherche : elles se signent depuis leur fiche — La France › Partis (adhésion), fiche du scrutin, ouverte depuis l’onglet de son arène, le carnet ou la barre du bas (candidature, liste, investiture, promesse, avance ; B-30), Mandats de l’onglet d’arène (démissions), Mon parti (rendre sa carte, motions), Vie privée › Patrimoine (train de vie, vente), Mon QG › Équipe (offre, départ), Mon QG › Organisation et financement (don, départ d’un élément), barre du bas (retraite).
- **Affichage** : bouton de démarche, puis « Signé · Annuler » ; au carnet, bloc « Démarches signées · n » sous les activités, hors barre de temps (nom, pastilles, Annuler), avec « Sans temps. Elles s’appliquent à la résolution du trimestre, avant les activités. » ; même liste dans « Modifier le plan ». La barre du bas compte les démarches signées à part.
- **Retraite** (D-08) : démarche `personal.retire` (effet `retire`) signée par le bouton de la barre du bas, annulée par « Renoncer » ou depuis le carnet ; la résolution clôt la carrière à la fin du trimestre.

### Actions qui deviennent des démarches (D-02, D-08)

Inventaire validé par le créateur le 28 novembre 2026 ; vingt-sept actions du catalogue. Temps avant B-05 entre parenthèses (aujourd’hui 0) ; les autres coûts sont conservés.

| Démarche (D-02) | Action(s) | Fiche (avant B-05) |
| --- | --- | --- |
| Adhérer | `party.join` (10, 30 €) | La France › Partis |
| Quitter un parti | `party.leave` (5) | Mon parti, et agenda |
| Tribune dissidente, vote avec la direction | `party.motion_dissident` (15), `party.motion_loyal` (10) | agenda (Parti) ; les motions du congrès se signent dans sa décision (B-36) |
| Se déclarer candidat | `campaign.declare` (10, 50 €) | Fiche du scrutin (décision du créateur : démarche sans temps) |
| Rejoindre une liste | `campaign.join_list` (5) | Fiche du scrutin |
| Demander l’investiture | `campaign.request_investiture` (5) | Fiche du scrutin (aussi depuis Mon parti › Investitures) |
| Offre d’embauche | `staff.hire_low`, `staff.hire`, `staff.hire_generous` (10), `staff.hire_counter` (5) | Mon QG › Équipe |
| Licenciement | `staff.dismiss` (5) | Mon QG › Équipe |
| Train de vie | `lifestyle.adopt_frugal`, `_modest`, `_comfortable`, `_lavish` (5) | Vie privée › Patrimoine, et agenda |
| Vendre | `wealth.sell` (5) | Vie privée › Patrimoine |
| Donner | famille `family.donation` : `personal.donate`, `_sustained` (5), `_major` (10) | agenda (Finances politiques) |
| Démissionner | `mandate.resign` (5), `matignon.resign` (10) | Mandats de l’onglet d’arène (Matignon : Le Gouvernement) ; agenda (Mandats) |
| Annoncer une promesse | `campaign.pledge` (10) ; « Préparer une réforme » (`mandate.prepare_reform`) reste une action (D-06) | Fiche du scrutin |
| Retraite | `personal.retire` (5) | barre du bas (B-04) |

Aussi : `organization.release` (se séparer d’un élément de l’organisation, 2) et la famille `family.campaign_advance` (avancer des fonds à sa campagne, 5 à 10), cousins de « licenciement », « vente » et « don ». Restent des actions : recherches, entretiens et vérifications de candidats, briguer la direction du parti, solliciter des ralliements, interviews et déjeuners de presse, réformes. Emploi et prêt : démarches depuis Vie privée (B-10, B-09) ; les missions payées de « Métier et revenus » sont réservées à qui n’a pas d’emploi.

### Problèmes relevés à l’audit (corrigés par B-05)

- Une démarche coûtait du temps : un plan plein empêchait d’adhérer, de vendre ou d’annoncer sa retraite.
- Les démarches sans cible (quitter, motions, train de vie, dons, démission de Matignon) encombraient l’agenda et la recherche.
- Le carnet mélangeait démarches et activités ; une démarche y était épinglable.

### Agenda en cartes (B-11, D-02)

- **Thèmes** : sept thèmes déclarés au catalogue (`themes`), chaque catégorie rattachée à l’un d’eux (`categories[].theme`) ; un thème sans carte à portée n’apparaît pas.

| Thème | Catégories |
| --- | --- |
| Terrain | `activism`, `campaign` |
| Parti | `party` |
| Médias | `media` |
| Mandat | `mandate` |
| Réseau | `network`, `political_finance`, `wealth` |
| Vie perso | `personal`, `work`, `justice` |
| Équipe | `organisation` |

- **Cartes** : toute activité sans cible a une carte (`card`, `icon`) ; les cartes ciblées sont limitées aux cibles `media`, `search` et `candidate`. Types : « Toujours là » (`always`), « Contexte » (`context`, avec `contextNote`), « Rotation » (`rotation`), « Ce trimestre » (`opportunity`, rare, contenu B-16b). Une famille à l’échelle forme une seule carte à trois formats. Présentation (pistes UI 5 et 6, 30 novembre 2026) : la main en cartes à taille fixe (11 × 15 rem ; pastille sablier et temps, coût abrégé, grande icône sur la couleur du thème, titre sur deux lignes, trois icônes d’effet au plus avec leur sens) ; toutes les cartes du thème à la suite, sans rubriques : les cartes tirées d'abord (leur étiquette les signale), puis les classiques, rangées par mandat ou portefeuille au thème Mandat. Le « + » ajoute d’un clic une action sans choix ; une carte injouable (temps, budget, limite par trimestre, condition), qu’elle soit déjà au plan ou non, est grisée avec son motif en infobulle et un « + » inactif ; elle reste vive si un format ou une cible peut s’ajouter, ou si le budget peut se compléter de sa poche (`card-state.ts`) ; « n formats › » ou « Choisir › » ouvre la fiche. Un clic sur une carte ou une ligne ouvre la fiche en surimpression (formats en lignes, cibles, lecture de l’entourage, dernière fois, ajout et retrait). Icône propre de la liste fermée `ACTION_ICONS`.
- **Composition** (`agendaDraw`, moteur, sur l’état de la planification) : cartes « toujours là », puis de contexte, dont la condition est remplie (époque atteinte, `requires`) et, pour une carte ciblée, qui a au moins une cible (poste à pourvoir sans recherche en cours, candidat présélectionné ; playtest B-18), dans l’ordre du catalogue ; puis une **main garantie** d’au plus `balance.agenda.handSize` cartes (3, provisoire) : les opportunités à portée qui se présentent ce trimestre, puis la rotation à portée. **Décision du créateur du 30 novembre 2026, qui modifie D-02** : les classiques (« toujours là » et contexte) sont tous disponibles, sans limite, et ne prennent plus de place à la main ; la règle des cinq cartes par thème et les emplacements libres disparaissent. Si le vivier à portée compte moins de trois cartes, la main est plus petite.
- **Rotation seedée** (délégué) : ordre de priorité par carte `hashSeed("<graine>:agenda:<trimestre>:<carte>")` ; renouvelée à chaque trimestre, stable pendant le trimestre (le plan ne la change pas), reproductible, sans avancer `GameState.rng` ni rien écrire dans l’état. Une carte tirée non présente ce trimestre est refusée par la validation (`not_on_agenda`), y compris pour la simulation.
- **Opportunités** (B-16b, délégué, provisoire) : chaque opportunité à portée ne se présente qu’un trimestre sur quatre en moyenne (`balance.agenda.opportunityChancePercent` = 25), tirage `hashSeed("<graine>:opportunity:<trimestre>:<carte>") % 100`, indépendant de son rang ; présente, elle passe avant la rotation, dans l’ordre de son rang. Elle peut être plus généreuse ou plus risquée qu’une rotation (fiche de commande §6).
- **Épinglage** : seules les cartes « toujours là » et de contexte (et les actions ciblées de fiche) s’épinglent ; une carte de contexte épinglée est retirée à la fin de son contexte avec la notice « Plan ajusté » et son motif. Au carnet, une carte tirée affiche une épingle barrée ; l’épingle d’une carte de contexte dit « tant que le contexte dure ».
- **Panneau de détail** : icône, titre, type, mention de contexte et devenir de la carte, description, choix du format (modeste, soutenu, majeur), toutes les pastilles du format choisi (le bonus de terrain du palier militant s’additionne à la pastille de la même ressource), bonus de terrain, plafond annuel, motif d’indisponibilité, bouton « Ajouter au trimestre » ; pour une carte ciblée, la liste des cibles (possibles d’abord) avec leur motif.
- **Hors de portée** : les cartes « toujours là » et de contexte dont la condition manque, ou les cartes ciblées sans cible possible, sont listées à la demande sous les cartes, par thème, avec leur motif. La rotation hors de portée n’est pas montrée.

### Effets incertains et prévision par l’entourage (B-12, D-03)

- **Fourchettes** (créateur) : les coûts (temps, argent) restent exacts ; les effets chiffrés d’une **activité** deviennent des fourchettes. Règle déclarative `forecast` de `balance.json` (délégué, provisoire) : un effet fixe de valeur v devient [v − d, v + d], d = 50 % de |v| arrondi, au moins 1 point (ou 10 € pour l’argent), sans changer de signe (un gain peut être nul, jamais une perte) ; une fourchette déjà écrite au catalogue (`addResourceRandom`) reste telle quelle. Une fourchette réduite à une valeur reste exacte. Exemples : soutien + 1 → 0 à + 2 ; influence + 4 → + 2 à + 6 ; stress + 6 → + 3 à + 9.
- **Restent exacts** (délégué, provisoire) : démarches, pertes d’argent, indicateurs nationaux, effets qualitatifs (adhésion, mandat, promesse, média…), bonus de terrain, missions de l’entourage, événements.
- **Lecture par poste** (créateur) : conseil politique (influence, soutiens), communication (exposition), trésorerie (gains de budget et d’argent personnel), direction de cabinet (stress, santé), affaires juridiques (préparation de la défense). Militants, appareil et popularité n’ont pas d’effet direct d’activité : rien à lire pour l’instant. Avoir quelqu’un au poste suffit, quelle que soit sa mission, dès l’embauche effective (titulaires du début du trimestre).
- **Sans titulaire** : direction et intensité seulement, ↑ ou ↓, ↑↑ ou ↓↓ au-delà d’un seuil par grandeur (influence 3, soutien 2, stress, santé et défense 6, exposition 4, argent 3 000 € ; délégué, provisoire), ↕ si la fourchette change de signe. Les totaux du plan et la prévision des ressources dans l’en-tête ne chiffrent pas une ressource dont une part n’est pas lue.
- **Lecture par l’origine** (B-13, D-10) : chaque origine lit une grandeur sans collaborateur, comme un titulaire de compétence 40 (milieu populaire : argent ; classe moyenne : soutiens ; grande bourgeoisie : influence ; dynastie : exposition), affichée « lu par : votre instinct (origine) » ; un titulaire plus compétent prend le relais. Le bonus de + 25 % d’une origine sur un thème est compris dans les fourchettes et rappelé sur la carte (fiche [creation-et-profil](creation-et-profil.md)).
- **Compétence** (créateur : résultat et affichage, affichage honnête) : la borne défavorable se rapproche de la favorable de 75 % de l’écart × compétence / 100 (délégué, provisoire) ; pour l’exposition, ni bonne ni mauvaise, les deux bornes se rapprochent du centre. Le tirage se fait dans la fourchette resserrée, celle qui est affichée. Exemple : influence + 2 à + 6 → + 4 à + 6 avec un conseiller de compétence 60.
- **Tirage** : dérivé de la graine, du trimestre, de la place de l’étape et de l’effet (hachage, comme la rotation) ; il n’avance pas le générateur principal. La prévision compte la pire borne (stress au plus haut, le reste au plus bas) : comme toute fourchette, un gain d’argent incertain ne finance plus une autre activité du même trimestre (une démarche le peut toujours).
- **« La dernière fois »** (créateur) : le panneau de détail rappelle le dernier résultat réel de l’action (ou d’un format de sa famille) et son trimestre, tiré du journal ; aucun état supplémentaire sauvegardé.
- **Leviers et issues (B-24)** : avant la fourchette, les gains et pertes d’une activité sont multipliés par leur levier (palier militant, influence, rang, presse ; fiche [equilibrage](equilibrage.md)) : la fourchette affichée est celle du levier. Après le tirage, l’issue peut doubler les gains (heureux hasard) ou les annuler (raté) : le tirage reste honnête dans la fourchette pour l’issue normale, et la fiche de la carte prévient (« Issue incertaine : … »), sans probabilité. La prévision compte le raté. Pendant une candidature, les cartes Terrain annoncent leur point de préparation de campagne.
- **Affichage** : pastille chiffrée avec le dé quand la fourchette est lue, flèche avec le dé sinon ; la phrase complète (lecteurs d’écran, infobulle) nomme le poste qui lit ou celui à pourvoir. Le détail d’une carte ajoute une note : postes qui chiffrent, postes vacants.

### Classement des actions (B-11)

Validé par le créateur le 28 novembre 2026, puis ajusté à la mise en œuvre (ajustement confirmé par le créateur le même jour) : les actions militantes d’engagement passent « toujours là » et le free-lance en rotation, pour que les deux actions de son engagement restent toujours disponibles.

- **Terrain** — toujours là : tracts, réunion publique (3 formats) ; contexte : comice agricole (3ᵉ trimestre), porte-à-porte et meeting de campagne ; rotation : marché du dimanche, club de football, vidéo Piaf (2010), direct (2020), meeting holographique (2030) ; B-16b : tract à la gare, quartier à pied, stand de fête de quartier ; ce trimestre : commune inondée, départ du semi-marathon.
- **Parti** — toujours là : réunion de section, arbitrer les investitures, recadrer un frondeur ; contexte : les trois candidatures à la direction, solliciter des ralliements, négocier une meilleure place sur une liste ; rotation (B-16b, adhérent) : verre à la fédération, atelier de formation, bulletin des adhérents, rappel des adhérents, commission des résolutions ; ce trimestre : conseil national.
- **Médias** — toujours là (ciblées) : interview, déjeuner de rédaction ; rotation : livre-programme, émission de divertissement ; B-16b : radio locale, tribune, dossier de presse, débat sur une chaîne d’information, portrait de magazine ; B-18 (sans condition de notoriété, pour remplir les cinq cartes en début de carrière) : correspondant local, courrier des lecteurs, photo du journal ; ce trimestre : journal de 20 h, documentaire.
- **Mandat** — deux « toujours là » par mandat, le reste en rotation ; chaque mandat ou portefeuille, seul, a ses classiques et une main d’au plus trois cartes (playtest B-18, rotations propres à chaque rôle, choix du créateur ; `tests/unit/agenda-cards.test.ts`) : opposition municipale (question, tribune ; rotation : délibérations, pétition, contre-budget) ; majorité municipale (délégation, vote ; rotation : stand à la foire, conseil d’école, mariage) ; maire (budget, inauguration ; rotation : subvention, jumelage, vidéoprotection, marché) ; région (dossier ; rotation : transports, lycée, commission permanente, déplacement du président) ; député (question, circonscription ; rotation : amendement, réserve jusqu’en 2017, audition, séance de nuit) ; sénateur (maires ; rotation : rapport, buvette, amendement des élus locaux, visite de classe) ; Matignon (49.3, arbitrage ; contexte : discours de politique générale ; rotation : remaniement, partenaires sociaux, déjeuner de la majorité) ; secrétaire d’État (plateaux, inauguration ; rotation : déplacement, Conseil des ministres, rapport) ; ministres (leurs deux actions et trois rotations par portefeuille, quatre pour l’Agriculture ; contexte : Salon de l’agriculture) ; ce trimestre (B-16b) : arrivée d’une course cycliste (maire), mission d’information (parlementaire), délégation étrangère (tout mandat).
- **Réseau** — toujours là : rencontrer des élus, collecte (3 formats) ; rotation : gala, mécénat ; B-16b : petit-déjeuner de chefs d’entreprise, tournée des associations, relance des donateurs, vente aux enchères caritative, golf avec un banquier ; ce trimestre : grand donateur, garden-party de la préfecture.
- **Vie perso** — toujours là : dîner en famille (la carte « Prendre du repos » est retirée au playtest 0.3.0 : le temps vide repose), les deux actions de son engagement ; contexte : préparer sa défense ; rotation : vacances, free-lance ; B-16b : course du dimanche, cinéma en famille, bilan de santé, roman, dîner entre amis ; ce trimestre : témoin à un mariage, semaine de randonnée.
- **Équipe** — toujours là (ciblées) : recherches simple, ciblée et par chasseur de têtes, entretien, vérification ; rotation (B-16b, avec un collaborateur) : déjeuner d’équipe, séminaire, stagiaire, formation aux médias, rangement de la permanence ; B-18 (dès qu’un poste est accessible, sans collaborateur) : appel aux bonnes volontés, organigramme idéal ; ce trimestre : déjeuner avec un ancien directeur de cabinet.

## Décisions provisoires à confirmer

- **D-02 modifiée (décision du créateur, 30 novembre 2026)** : main garantie de cartes tirées par thème, classiques sans limite. Taille de la main (`handSize` = 3), décision déléguée, provisoire. Simulation de contrôle (80 carrières par politique, même graine, sans recalage) : durée médiane et fins inchangées pour les joueurs prudents et mixtes, carrière ambitieuse un peu plus longue (162 → 184 trimestres), accès à Matignon 5 → 7 sur 80 ; regroupement des habituelles par mandat au thème Mandat (délégué, provisoire).

- D-02, délégué : une démarche s’applique à la résolution du trimestre, dans l’ordre du tour, et s’annule tant que le trimestre n’est pas joué ; le carnet liste les « démarches signées » à part des activités. Précisé par le créateur (B-05) : avant les activités.
- B-05, délégué, provisoire : quatre classements tranchés par délégation (voir le plan validé ci-dessous) ; les dons, motions et la démission de Matignon sont présentés dans leur fiche par thème du catalogue (`procedureGroups`).
- D-08, délégué : retraite à gauche de la barre du bas, confirmée, effet à la fin du trimestre, annulable jusqu’au passage du tour ; elle devient une démarche sans temps avec B-05.
- D-02, délégué (B-11) : rotation renouvelée à chaque trimestre, stable pendant le trimestre, dérivée de la graine et du trimestre par hachage ; tirage sur l’état de la planification (le plan ne le change pas) ; une carte « toujours là » ou de contexte débloquée par une démarche signée ce trimestre (adhésion) apparaît aussitôt, avant la rotation, sans lui prendre de place.
- B-11, délégué, provisoire : couleur du thème Équipe (`--color-cat-justice`), noms d’icônes, mentions de contexte .
- B-16b, délégué, provisoire : rareté des opportunités (25 % par trimestre, priorité sur la rotation) ; référence du rapport pour une rotation (meilleure « toujours là » du thème, ou médiane des « toujours là » du catalogue si le thème n’en produit pas) ; recalage de neuf rotations V1 signalées par le rapport.
- B-12, délégué, provisoire : largeur ± 50 % et minimum d’un pas ; resserrement maximal de 75 % ; seuils d’intensité ; liste des effets qui restent exacts ; exposition resserrée vers le centre ; lecteurs = titulaires du début du trimestre ; tirage par hachage hors du générateur principal ; « la dernière fois » limité au dernier résultat (pas de moyenne).

## Limites connues

- Densité de texte et aide contextuelle à juger en playtest.
- Le temps libéré par les démarches allège la charge de travail et change l’équilibrage : à mesurer en B-17.
- Une démarche dont l’effet dépend du moment (offre d’embauche jugée sur l’attractivité, avance de campagne) est évaluée avant les activités du trimestre.
- B-12 : un titulaire compétent relève le rendement moyen des activités (gain d’équilibrage à mesurer en B-17) ; un gain de soutien + 1 sans titulaire ne rapporte rien une fois sur trois.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-02 (démarches, agenda en cartes, épingles) → B-05, B-11 ; D-03 (effets incertains) → B-12 ; référence visuelle : [maquette de la coque](../maquettes/2026-11-28-coque-beta-v2.html), onglet Trimestre.
- [x] Audit (B-05) : règles en vigueur condensées ci-dessus, décisions provisoires listées ; partie jouée : playtest B-02
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [x] Plan de consolidation validé par le créateur (28 novembre 2026, B-05) :
  - Créateur : la déclaration de candidature devient une démarche sans temps (ROADMAP §5).
  - Créateur : les démarches signées s’appliquent à l’étape 2 du tour, **avant les activités**, dans l’ordre de signature.
  - Créateur : champ déclaratif `procedure` du catalogue ; carnet « Démarches signées » ; bouton de démarche puis « Signé · Annuler » dans les fiches ; motions dans Mon parti, dons dans Mon QG › Organisation et financement, démission de Matignon dans Le Gouvernement › Mandats (B-30).
  - Délégué par le créateur, provisoire : « Soutenir la motion de la direction », « Remettre sa démission » (Matignon), « Se séparer d’un élément » et l’avance de campagne deviennent aussi des démarches (même nature que motion, démission, licenciement, vente et don).
- [x] Mise en œuvre, tests et fiche à jour (B-05, PR #55)
- [x] Audit B-11 (agenda en cartes) : écart avec D-02, correspondance des thèmes, classement par type (consignés ci-dessus en règles)
- Décisions du créateur, 28 novembre 2026 (B-11, ROADMAP §5) :
  - Opportunités : le type « Ce trimestre » est créé dès B-11 (schéma, badge, jamais épinglable), sans contenu ; B-16b écrit les opportunités.
  - Pas de recherche de secours : « Modifier le plan » ne couvre que les cartes du trimestre ; une action de rotation non tirée ce trimestre n’est pas planifiable.
  - Place : « toujours là » et « contexte » ne quittent jamais l’agenda. Remplacé le 30 novembre 2026 par la main garantie (voir Composition).
  - Actions ciblées (interview, déjeuner de rédaction, recherches, entretien, vérification) : des cartes, avec choix de la cible dans le panneau de détail ; elles restent aussi dans leur fiche.
- [x] Plan de consolidation B-11 validé par le créateur (28 novembre 2026)
- [x] Mise en œuvre, tests et fiche à jour (B-11, PR #56)
- [x] Audit B-12 (effets incertains) : 110 actions sur 126 n’avaient que des effets fixes (PT-B02-003) ; les fourchettes existantes (16 actions) n’étaient lues par personne ; le conseil d’événement (`adviceCategories`) est un autre système, inchangé
- [x] Plan B-12 annoncé au créateur le 29 novembre 2026 (règles ci-dessus ; détails délégués, provisoires)
- [x] Mise en œuvre, tests et fiche à jour (B-12, PR #60)
- [x] B-16b (contenu, vague 2) : 41 cartes (28 rotations, 13 opportunités), au moins cinq cartes tirées par thème ; rareté des opportunités ; rapport sans rotation au-delà de sa référence ; plan annoncé au créateur le 29 novembre 2026 (PR #63)
