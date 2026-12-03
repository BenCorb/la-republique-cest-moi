# La République, c’est moi ! — Direction artistique et interface

**Version 0.1 — 24 novembre 2026**  
**Statut :** cadrage avant prototype ; wireframes et valeurs visuelles indicatifs.  
**Références :** [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md).

> **Beta (28 novembre 2026).** Ce document est désormais dans `docs/`. Les renvois à `ARCHITECTURE.md` (sections « bis », « ter »… et §8.4 x), à `ROADMAP.md` §5 et à `PLAYTEST.md` visent l’archive figée [archive/v1/](archive/v1/README.md) ; l’état de chaque système est dans [features/](features/README.md).

## 1. Intention

Un outil de gestion politique à l’apparence institutionnelle, dont le sérieux contraste avec l’absurdité des événements. Le joueur doit avoir l’impression de consulter les dossiers de son propre cabinet, pas de jouer à un clicker coloré. **Révisé le 26 novembre 2026 (demande du créateur) :** le jeu devient un dossier de cabinet *mis en scène*, plus ludique et moins textuel, par les icônes, les jauges et les pastilles, sans illustrations dessinées (§10). L’interface sert d’abord à prendre des décisions, à comprendre les conséquences du trimestre et à lire des histoires.

- Desktop-first, navigateur, clavier et souris ; aucun objectif mobile pour la V1.
- Priorité à la lisibilité et au rythme : les actions courantes doivent être rapides, les décisions importantes mises en scène.
- Pas de carte géographique, de 3D, de personnages animés ni de dépendance à des illustrations sur mesure pour le prototype.
- Univers fictif : ne pas utiliser les logos réels des partis, médias ou administrations. Créer une identité propre, évocatrice sans être une reproduction officielle.
- Interface et contenu en français ; le titre reste « La République, c’est moi ! », sans sous-titre.

## 2. Identité visuelle

Palette proposée, modifiable après essais de contraste. Définir les couleurs sous forme de tokens CSS, réutilisés dans Tailwind et les composants.

| Token | Couleur | Usage |
|---|---|---|
| `canvas` | `#F3F0E9` | Fond général, papier crème |
| `surface` | `#FFFDFA` | Cartes et panneaux |
| `sidebar` | `#EAE6DE` | Navigation et zones secondaires |
| `primary` | `#203957` | Bleu institutionnel, actions principales |
| `ink` | `#202A35` | Texte principal |
| `muted` | `#565E68` | Informations secondaires |
| `line` | `#D5D0C5` | Séparateurs et contours non interactifs |
| `danger` | `#A32938` | Alertes, pertes, dossiers critiques |
| `positive` | `#286044` | Gains et effets favorables |
| `warning` | `#80520D` | Risque et attention |

Typographie : titres en Georgia ou serif système, corps en system-ui sans serif. Pas de téléchargement de police nécessaire. Chiffres tabulaires pour les ressources. Corps de 14–16 px ; légendes 12–13 px ; titres de section 18–24 px ; éviter la microtypographie. Espacement sur grille de 4/8 px ; rayons modérés de 4–8 px ; bordures plutôt qu’ombres lourdes. Icônes Lucide simples et cohérentes, accompagnées de libellés pour les actions importantes.

Les portraits éventuels pourront être de petites caricatures stylisées, produites ultérieurement à partir d’un ensemble cohérent. Au prototype, initiales, silhouettes et couleurs neutres suffisent ; aucun portrait ne doit être indispensable à la compréhension. Pas de portraits de personnalités réelles. Les animations se limitent à de légères transitions facultatives ; respecter `prefers-reduced-motion`.

## 3. Coque de jeu desktop

Cible de travail indicative : 1440 × 900, test à 1280 × 720 et à un zoom de 125 %. Préserver l’accès aux commandes si la hauteur diminue. En dessous d’environ 1100 px, réduire ou replier le panneau de droite plutôt que créer une seconde interface mobile. Éviter le défilement horizontal pour les écrans cibles.

```text
┌───────────────────────────────────────────────────────────────────────┐
│ LA RÉPUBLIQUE, C’EST MOI !  Fonction · Étiquette · Territoire · Presse  │
│ T2 2004 · 29 ans │ Influence  Budget  Argent  Popularité  Santé  Stress│
├──────────────┬──────────────────────────────────┬─────────────────────┤
│ Trimestre    │ AGENDA (actions du trimestre)    │ PLAN DU TRIMESTRE   │
│ Vos arènes   │ ▸ Fixe ce trimestre   résumé     │ Temps 55/100        │
│  Ma commune  │ ▸ Situation           résumé     │ 1. Tracts      15   │
│  Mon parti…  │ ▸ Soutiens et tendances résumé   │ 2. Élus        20   │
│ Vie privée   │                                  │ Scrutins à venir    │
│ Mon réseau   │                                  │ Modifier le plan    │
│ La France    │                                  │                     │
│ Journal      │                                  │                     │
├──────────────┴──────────────────────────────────┴─────────────────────┤
│ [Se retirer…]  Temps 55/100 · Sauvegardé   [Accueil] [Exporter]       │
│                                                  [Trimestre suivant]  │
└───────────────────────────────────────────────────────────────────────┘
```

Depuis B-04 (D-02, 28 novembre 2026) : six onglets ; chaque section s’ouvre sur un titre et une ligne de résumé, le détail se déplie à la demande et reste déplié d’un onglet à l’autre pendant la session ; « Fixe ce trimestre » est déplié d’office. Référence visuelle : [maquette de la coque](maquettes/2026-11-28-coque-beta-v2.html).

Dimensions indicatives : navigation 190–220 px, panneau d’informations 280–320 px, centre flexible. En-tête et barre de commandes visibles pendant le défilement du contenu. La navigation ne remet pas le plan en cours à zéro. Les modules non implémentés sont absents du prototype (pas d’onglets morts). Le contenu central défile sans masquer le bouton d’avance.

### Hiérarchie de l’information

1. Date, âge, fonction principale, temps et ressources dépensables.
2. Décisions obligatoires, alertes critiques et échéances proches.
3. Actions et planification du trimestre ; conséquences certaines et production attendue.
4. Statistiques détaillées, relations, historique et articles de presse.

Les informations cachées restent cachées dans les données de vue : aucune jauge de moralité, aucun trait secret, aucune probabilité de mort précise ni issue future certaine. Le design ne doit pas contourner `PlayerView`.

## 4. Écrans et interactions

| Écran | Contenu principal | Phase |
|---|---|---|
| Accueil | Nouvelle carrière, reprendre, importer/exporter si disponible, réglages simples | Prototype |
| Création | Profil fixe de 25 ans ; puis origine, terrain d’engagement (remplace la profession en V1), territoire, famille et aperçu du bagage ; âge fixe (30 ans depuis B-22), situation professionnelle, objectif de carrière et graine en cartes | Prototype puis alpha/V1 |
| Trimestre (B-04) | Agenda, « Fixe ce trimestre » (revenus et charges certains), situation (ressources, dernier trimestre, profil), soutiens et tendances | Beta |
| Arènes (B-30) | Ma commune (panneau de la commune, scrutins, promesses, mandats), Mon parti (place dans le parti, investitures), Ma région, Le Parlement, Le Gouvernement : chacune ouverte avec la carrière ; remplacent l’onglet Politique (B-04) | Beta |
| Vie privée (B-04) | Santé et stress, exposition et justice, patrimoine (emploi avec B-10) | Beta |
| Mon réseau (B-04) | Équipe (attractivité, postes, candidats), organisation et financement (base militante, producteurs, achats), relations, médias (B-30) | Beta |
| La France (B-04) | Contexte national, partis et intentions de vote, institutions, presse | Beta |
| Journal | Trimestres résolus et décisions | Prototype |
| Justice / institutions | Dossiers, échéances, réformes possibles selon le mandat | V1 |
| Bilan final | Nécrologie, motif de fin, parcours, fortune, promesses, distinction | Prototype puis V1 |

### 4.1 Accueil et création

Affichage minimal, titre et commandes principales. Si une sauvegarde existe, mettre « Reprendre » en évidence, avec date du jeu et date de sauvegarde. Demander confirmation avant d’écraser une carrière. Le prototype n’affiche pas de création fictivement personnalisable ; à terme, présenter chaque profil avec ses compromis sans attribuer de note morale. Afficher la seed dans les détails ou les réglages de test, pas comme donnée principale obligatoire.

### 4.2 Tableau de bord

Une valeur courante et un flux estimé par trimestre par ressource. Séparer clairement budget politique et patrimoine personnel ; ne pas mélanger stock de liquidités et valeur d’actifs. Présenter la fortune avec son détail quand le système existe. Les groupes électoraux et d’influence sont consultables dans une vue détaillée ; ne pas les assimiler tous à des intentions de vote.

Les jauges (santé, stress, exposition, risque judiciaire, popularité) utilisent texte et repères en plus de la couleur. Si une jauge n’est pas encore implémentée, l’omettre. Un historique court des derniers trimestres est préférable aux graphiques décoratifs ; un graphique simple pourra être ajouté lorsque les données sont réellement utiles.

**Depuis P3-08 :** une carte « Tendances » trace une courbe simple par ressource et par jauge (influence, budget politique, argent personnel, popularité, santé, stress) sur les douze derniers trimestres, avec la valeur actuelle et la variation en texte ; un écran « Actualités » présente le fil de presse des vingt derniers trimestres par trimestre, filtrable sur les articles vous concernant, et reste accessible sous 1 100 px où la colonne de presse est masquée. Une fois la carrière terminée, les alertes laissent place au bilan.

### 4.3 Agenda et planification

Chaque action affiche un nom, une description courte, le coût en temps, les coûts financiers éventuels, les prérequis et les effets certains. Les actions indisponibles indiquent la raison. Le joueur ajoute ou retire une action du plan avant engagement ; la liste présente l’ordre d’exécution et le budget restant. Respecter les coûts et répétitions du catalogue, sans créer de règles de gameplay dans le composant.

**Depuis le playtest de l’alpha (26 novembre 2026) :** les actions sont regroupées par thème (militantisme, parti, campagne, réseau, finances politiques, métier, vie personnelle…), en lignes compactes (nom, temps, coûts et effets principaux ; description et détail dépliables) avec un compteur « − n + ». Une action hors de portée (condition non remplie) est masquée et s’affiche à la demande avec son motif ; une action bloquée ce trimestre seulement (temps, argent, limite) reste visible, grisée, avec ce qui manque.

**Depuis P3-11 (26 novembre 2026, remplace la règle de P3-08) :** toute activité ajoutée au plan est ponctuelle : elle vaut pour le trimestre en cours puis disparaît, d’où qu’elle soit ajoutée (agenda, carrière, entourage, monde politique…). Chaque action du plan porte une épingle discrète ; l’activer (« Épingler : répéter chaque trimestre ») la reconduit d’un trimestre à l’autre, à sa place parmi les autres épinglées ; la désactiver la rend ponctuelle après le trimestre en cours. Un achat ne s’épingle jamais. La règle est la même pour un trimestre manuel et pour l’accélération ; la barre d’avance l’annonce avant de partir (« 2 activités ce trimestre, dont 1 répétée ensuite »).

**Plan toujours valide (P3-11) :** une activité déjà impossible n’est pas ajoutée ; le jeu indique pourquoi. Une activité devenue impossible (condition, temps, limite, ressources, cible disparue), épinglée ou non, est retirée d’elle-même : la première fautive dans l’ordre d’exécution, puis le plan est recalculé, de sorte que seules les occurrences en trop partent. Les retraits sont signalés par une notice groupée et non bloquante (« Plan ajusté : Meeting retiré — budget politique insuffisant ») dans le plan et en bandeau, et par une ligne « Agenda » du journal de la session. Une activité retirée perd son épingle et ne revient pas d’elle-même. L’accélération ne s’arrête plus pour un plan à corriger ; elle s’arrête si le plan, non vide au départ, devient entièrement vide.

**Plan permanent (P3-13, 26 novembre 2026, PT-P3-09-012) :** le plan n’est plus une carte de l’agenda, de l’organisation ou du patrimoine. La colonne droite de la coque (300 px, à partir de 1 100 px) commence par le **carnet du trimestre**, présent dans tous les onglets : temps restant annoncé, barre de temps segmentée, une ligne par activité (ordre, nom, temps, épingle, retrait, erreur sur la ligne), notice « Plan ajusté », premier avertissement, bouton « Modifier le plan » ; état vide avec « Ajouter une activité ». La colonne est réservée au plan (retour du créateur au test : alertes et presse y perdaient leur visibilité). Les **alertes** passent dans un bandeau sur toute la largeur, sous l’en-tête et au-dessus de tous les onglets : urgences écrites en entier en aplat, une alerte « à traiter » écrite en entier si elle est seule (sinon pastille à compteur), informations en pastille à compteur ; les pastilles ouvrent la liste en surimpression (Échap la referme). La **presse** devient un fil tournant dans la bande d’identité de l’en-tête, à droite (demande du créateur, 26 novembre 2026) : les titres du dernier trimestre publié, l’article critique vous concernant d’abord, puis les autres articles vous concernant, puis l’ambiance. Un titre court reste environ 6 s ; un titre long glisse jusqu’à sa fin, marque une pause et cède la place au suivant, qui entre par un léger glissement. Pause au survol et au focus ; compteur « 2/3 » pour passer au suivant à la main ; un clic sur le titre ouvre Actualités. Sous `prefers-reduced-motion`, rien ne bouge seul : titre coupé, compteur seul. **Niveaux des échéances** (retour du créateur, 26 novembre 2026) : « à traiter » quand il faut agir ce trimestre — dernier trimestre pour déposer une candidature, ou scrutin en fin de trimestre où vous êtes candidat ; le reste du calendrier électoral reste une information. « Modifier le plan » ouvre une feuille latérale modale (`<dialog>`, 34 rem) superposée à l’onglet courant, qui garde son onglet et son défilement : plan détaillé (ordre, épingles, prévisions) et ajout d’une activité générique par recherche sans accents dans le catalogue groupé ; candidatures, promesses, recrues et biens s’ajoutent depuis leur écran. Échap ou « Fermer » rend le contexte (depuis B-11, la recherche ne couvre que les cartes du trimestre). Sous 1 100 px, un bouton persistant « Plan · n activités · x/y » au-dessus de la barre d’avance ouvre la même feuille et signale un plan à corriger. Carnet et feuille sont en lecture seule pendant l’accélération ou une décision bloquante. Depuis B-11, l’agenda présente les cartes du trimestre, non plus le catalogue complet.

**Démarches (B-05, D-02, 28 novembre 2026) :** les démarches (adhérer, quitter, motions, candidature, liste, investiture, offre d’embauche, départ, train de vie, vente, don, avance de campagne, démission, promesse, retraite) ne coûtent pas de temps et ne figurent ni dans l’agenda ni dans la recherche. Chaque fiche montre un bouton de démarche, puis « Signé · Annuler » (tampon, lien d’annulation ; motif d’indisponibilité à côté du bouton). Le carnet ajoute sous les activités un bloc « Démarches signées · n » (nom, pastilles, Annuler), hors barre de temps, avec « Sans temps. Elles s’appliquent à la résolution du trimestre, avant les activités. » ; ni épingle ni déplacement. « Modifier le plan » reprend cette liste ; la barre du bas compte les démarches à part. Référence visuelle : [maquette de la coque](maquettes/2026-11-28-coque-beta-v2.html).

**Agenda en cartes (B-11, D-02, 28 novembre 2026 ; remplace les lignes par thème de l’alpha) :** l’agenda de l’onglet Trimestre montre une rangée de thèmes (sept au plus : Terrain, Parti, Médias, Mandat, Réseau et argent, Vie perso, Équipe ; un thème sans carte est masqué ; « n au plan » sous le thème), puis **cinq cartes** du thème choisi, au gabarit unique de 196 px de haut : bandeau de la couleur du thème, type (« Toujours là » gris, « Contexte » ambre avec triangle, « Rotation » bleu avec flèches, « Ce trimestre » rouge avec horloge), icône propre à l’action sur fond de la couleur du thème, nombre de formats, titre sur deux lignes, lignes Temps / Coût / Effet (deux effets, « +n »). Une carte au plan prend un fond crème et une coche. Les emplacements vides restent visibles en pointillés (« Emplacement libre »). Au-delà de cinq cartes « toujours là » et de contexte, une deuxième rangée. La grille suit la largeur de la colonne (requêtes de conteneur) : cinq colonnes à partir de 42 rem (≈ 1 280 px de fenêtre), trois en dessous, deux en très étroit. Sous les cartes, le **panneau de détail** (bordure gauche de la couleur du thème) : icône, titre, type et devenir de la carte (« reviendra plus tard », « tant que son contexte dure »), description, formats en boutons (modeste, soutenu, majeur), toutes les pastilles du format choisi, bonus de terrain, plafond annuel, motif d’indisponibilité, « Ajouter au trimestre » ; pour une carte ciblée, la liste des cibles avec « Ajouter ». Les cartes hors de portée restent listées à la demande, par thème, avec temps, coût et motif. Au carnet, l’épingle d’une carte de contexte dit « tant que le contexte dure » ; une carte tirée montre une épingle barrée, inactive. « Modifier le plan » ne cherche que dans les cartes du trimestre. Référence visuelle : [maquette de la coque](maquettes/2026-11-28-coque-beta-v2.html), onglet Trimestre.

Les erreurs sont localisées et expliquées. Le bouton de validation est désactivé si le plan est invalide ou une décision bloquante attend. Un plan vide est possible si les règles le permettent. Aucun passage du temps lors de la simple sélection. Les prévisions ne révèlent que les données autorisées et ne tirent pas de hasard. Préciser « actif à partir du trimestre prochain » pour un nouvel investissement ou recrutement.

### 4.4 Événements et conseils

Les événements bloquants interrompent la progression. Carte centrale ou panneau de décision modal accessible, avec titre, contexte, acteurs, choix, coûts certains et tendances prévues. Les événements informatifs alimentent le journal sans fenêtre obligatoire. Un choix indisponible explique son prérequis ; toujours prévoir une issue valide côté moteur.

Exemple indicatif :

> **Un poste pour la famille**  
> Un proche vient de découvrir une vocation pour le service public, précisément au moment où ton cabinet recrute.
>
> **Le recruter** — Soutien relationnel en hausse ; vigilance médiatique possible.  
> **Refuser** — Tensions familiales possibles.  
> **Organiser une sélection ouverte** — Coût en temps ; réaction incertaine.

Avec un conseiller qualifié, une note signale des tendances plus fiables, éventuellement une fourchette si le moteur l’autorise. Avec un mauvais conseiller, la note peut être vague ou imparfaite, sans falsifier les coûts certains. L’interface ne révèle jamais directement les variables cachées. Après le choix, présenter ses conséquences observables et les nouvelles informations découvertes, sans révéler les suites secrètes.

**Depuis P3-14 (26 novembre 2026, PT-P3-09-015) :** la fenêtre reste ouverte et le résultat remplace les choix : en-tête « Résultat » avec tampon « Décidé », titre de l’événement, choix entre guillemets, puis le récit (trois phrases au plus, deuxième personne) et les variations réellement appliquées, aléas compris, en pastilles — cinq au plus avant « Détail », qui déplie le reste et les autres conséquences (mandats, partis, personnes). Le récit vient du champ `outcome` du choix au catalogue ; à défaut, une phrase de repli sobre tirée de l’effet le plus visible. « Décision suivante » enchaîne sur la décision en attente, sinon « Continuer » ; le focus va à ce bouton. Le résultat n’est présenté qu’une fois : une reprise ne le rejoue pas (le journal le garde).

### 4.5 Organisation et entourage

Distinguer effectifs génériques et personnages clés. Pour les premiers : nombre, coût, flux, disponibilité. Pour les seconds : portrait facultatif, nom, rôle, compétences et réseau connus, traits révélés, relation observable, mission, coût et disponibilité. Les traits inconnus restent explicitement inconnus ; aucune estimation cachée par simple infobulle.

Le recrutement montre les profils côte à côte, sans score global de « meilleur candidat ». Les missions persistantes peuvent être changées ou arrêtées. Les alertes importantes signalent les postes vacants, départs et conséquences de délégation. Les relations avec adversaires et proches sont accessibles depuis la fiche d’un personnage.

### 4.6 Carrière, médias, justice et patrimoine

Calendrier électoral : date, type d’élection, temps restant, éligibilité, état de candidature, préparation et sondages disponibles. Déclaration anticipée ou tardive : afficher les compromis connus sans imposer un parcours. Mandats : fonction, durée, revenus, charges et incompatibilités. Les promesses et réformes sont des cartes de décision, pas une interface de gestion macroéconomique.

Le fil d’actualité mêle brèves nationales et événements personnels, avec média fictif, date et titre. Distinguer une allégation de presse d’un fait confirmé ou d’une condamnation. Une affaire judiciaire possède une fiche, un statut, une échéance et des actions disponibles. Les institutions modifiables n’apparaissent que lorsque le joueur dispose d’un pouvoir pertinent.

Patrimoine : actifs possédés et opportunités d’achat, coût, revenu et entretien, avantages et risques visibles. Afficher clairement la trésorerie utilisée. Les actifs ne nécessitent pas un sous-jeu de gestion d’entreprise.

## 5. Rythme et passage du temps

Depuis B-04 (D-07, D-08), la barre du bas contient un seul bouton d’avance, « Trimestre suivant », et à gauche, loin de lui, « Se retirer de la vie politique » (confirmation, effet à la fin du trimestre, « Renoncer » jusqu’au passage du tour). Depuis B-05, la retraite est une démarche sans temps, listée parmi les « Démarches signées » du carnet. Si l’avance est bloquée, expliquer pourquoi : décision, plan invalide, sauvegarde manquante ou fin. Aucun gain hors ligne ; quitter l’onglet ne fait pas vieillir le personnage.

Après un tour, un bilan court indique les variations principales et les actions effectuées. Pas de pop-up pour chaque revenu.

**Note de cabinet (P3-14, 26 novembre 2026 ; refondue après deux retours du créateur : trop de texte, puis besoin de suivre la partie) :** après chaque trimestre manuel, une fenêtre centrale présente d’office la nouvelle date en feuillet de calendrier, puis deux blocs. « Vos statistiques » : six tuiles (influence, budget, argent, popularité, santé, stress) avec la variation en gros, colorée selon son sens, et la valeur atteinte en petit ; au tout premier trimestre, « Votre point de départ » (valeurs seules). « Ce qui s’est passé » : cinq faits marquants au plus, classés par importance, chacun avec icône, titre et une phrase — résultat de vos candidatures (victoire ou défaite, phrase selon l’écart, anneau de vos voix face à l’adversaire principal, bilan électoral de la carrière en victoires et défaites), autres scrutins (parts des partis en barres, votre parti mis en avant, alternance signalée), fins de mandat, changements de dirigeants de parti, étapes judiciaires, entourage et famille, réformes, événements — chaque événement suivi de ses pastilles d’effets réellement appliqués (`EffectChip`, quatre au plus, le reste sous « Détail » repliable ; PT-B1-003). Une ligne renvoie au journal pour le reste ; les retraits du plan reconduit tiennent en une ligne. Les actions jouées et les décisions déjà présentées n’y reviennent pas. « Préparer ce trimestre » la ferme et ouvre l’agenda (« Voir la décision » si une décision attend, qui s’affiche ensuite) ; Échap la ferme aussi. Après une accélération, la même fenêtre devient la note de période (résumé groupé existant), avant la décision qui a arrêté le temps. La note se rouvre par le lien « Note du T… » sous la date de l’en-tête ; elle n’est jamais rejouée à la reprise. Seule transition : la feuille se pose (coupée sous `prefers-reduced-motion`). Mettre en évidence les alertes prioritaires sans multiplier les notifications. Si aucun choix significatif n’est requis, permettre au joueur de continuer rapidement.

## 6. Bilan de fin de carrière

Une une de journal ou nécrologie satirique synthétise la trajectoire. Afficher le motif réel de fin (décès, condamnation terminale, etc.) et l’âge, les fonctions principales, la fortune, les fonds détournés cumulés, les promesses et les événements marquants lorsque disponibles. La distinction finale reflète les actes et non une jauge morale. Prévoir « Nouvelle carrière » ; aucune récompense ne modifie les statistiques initiales des parties suivantes.

**Depuis P3-08 (26 novembre 2026) :** une de journal du quotidien de la région d’origine (« Nécrologie », ou « Chronique judiciaire » pour une prison ferme) : titre et chapeau choisis selon la cause et le parcours, dates, distinctions en pastilles (survol : leur motif), frise d’au plus dix moments marquants, parcours en quatre rubriques. Le joueur n’est jamais nommé ni genré.

## 7. Composants et accessibilité

Composants réutilisables : `GameShell`, `ResourceStrip`, `StatGauge`, `AlertList`, `NewsFeed`, `ActionCard`, `TurnPlan`, `TurnControls`, `EventCard`, `ChoiceButton`, `CharacterCard`, `CareerSummary`. Noms indicatifs, pas une exigence de tous les créer dès le bootstrap.

- Focus clavier visible, ordre de tabulation logique, labels accessibles pour les icônes, boutons natifs ; gestion du focus lors d’une décision modale.
- Viser WCAG AA pour contrastes : 4,5:1 pour texte courant et 3:1 pour grands textes et éléments graphiques interactifs pertinents. Vérifier les états hover/focus/disabled.
- Formatage `fr-FR` des euros et nombres ; dates comme « T2 2004 » ; signes +/− et mots pour les variations.
- Les informations nécessaires ne dépendent pas d’une couleur, d’un survol, d’une animation ou d’un portrait.
- Afficher les erreurs de sauvegarde avec possibilité de réessayer ou exporter ; ne pas masquer un état non sauvegardé.
- Aucun écran ne modifie directement le moteur ; les commandes passent par le contrôleur, les données par les projections publiques.

## 8. Ton rédactionnel et contenu évolutif

L’humour repose sur le contraste entre langage administratif et situations absurdes. Préférer les formulations courtes, les clins d’œil indirects, les doubles sens et les contradictions. Éviter les insultes gratuites et les références qui nécessitent de connaître une personnalité réelle. Les textes de choix exposent des décisions, pas une réponse morale correcte. Les médias possèdent des styles distincts, définis par leur identité fictive. L’ancrage à partir de 2000 permet l’évolution des technologies et du vocabulaire. Pas de génération de texte en temps réel.

## 9. Validation de l’interface

Prototype : une carrière de bout en bout sans onglet factice, plan compréhensible, budgets distincts, passage de tour toujours accessible, décision bloquante traitable, reprise fidèle et bilan. Tester les écrans à 1440 × 900 et 1280 × 720, les longues chaînes de texte, valeurs élevées, listes vides, erreurs et navigation clavier.

Alpha : candidature et échéances lisibles, comparaison de candidats sans fuite d’informations cachées, délégation et accélération compréhensibles. V1 : dossier judiciaire, patrimoine, promesses et institutions intégrés sans surcharge. Vérifier le rythme avec de vrais joueurs ; simplifier tout écran dont l’usage nécessite trop de clics récurrents.

## 10. Direction visuelle V1 — étude (26 novembre 2026)

**Statut :** étude préparatoire de la tâche P3-26 (`ROADMAP.md` §5.2). **Maquette de l’agenda et du tableau de bord validée par le créateur le 26 novembre 2026** ; identité, police et palette retenues au §10.10. Contrat technique : `ARCHITECTURE.md` §8.4 sexdecies.

**Demande du créateur (26 novembre 2026) :** rendre le jeu plus ludique et moins « tableur », avec davantage d’indications visuelles, en restant dans les icônes, les barres, les pastilles et la mise en page. Pas d’illustrations dessinées ni d’éléments très interactifs en V1.

### 10.1 Diagnostic de l’interface actuelle

Observé sur une carrière neuve à 1440 × 900 (agenda et tableau de bord) :

- **Tout a le même poids.** Chaque bloc est une carte à bordure fine, titre serif et texte gris : l’œil ne trouve ni point d’entrée ni hiérarchie entre l’urgent, l’utile et l’ambiance.
- **Les ressources sont du texte.** L’en-tête aligne « Influence 2 · Budget politique 100 € · Argent personnel 3 000 € » sans icône ni couleur propre ; seules trois barres très fines (popularité, santé, stress) donnent une forme.
- **Les coûts et effets sont des phrases.** Une ligne d’agenda comme « 15 pts · Budget politique − 20 € · Influence + 1 à 3 · Soutien : Classes populaires + 1 » se lit mot à mot : rien ne distingue d’un coup d’œil un coût d’un gain.
- **Les tableaux dominent.** « Ressource / Actuel / Prévu ce trimestre » et les prévisions du plan ressemblent à une feuille de calcul ; les paragraphes d’explication restent affichés en permanence.
- **Le temps ne se voit pas.** La date est un petit texte de l’en-tête ; rien ne marque le passage d’un trimestre (traité aussi par P3-14).
- **Les personnes n’ont pas de visage.** Personnages, collaborateurs et adversaires sont des noms en texte, sans repère visuel stable.
- **Les alertes se ressemblent toutes.** Même encadré bleu « Information » pour une échéance lointaine et une urgence.

La base est saine : tokens de couleur, Lucide, contraste correct, structure en trois colonnes. Le problème tient à l’absence d’un **langage visuel du jeu**, pas à la technique.

### 10.2 Références étudiées

Jeux de gestion, de politique ou de bureaucratie dont l’interface reste surtout typographique et iconographique, sans dépendre d’illustrations. Il s’agit de leçons de conception, pas d’éléments à reproduire.

| Référence | Ce qui fonctionne | Leçon pour le jeu |
|---|---|---|
| *Reigns* | Quatre ressources réduites à quatre icônes à jauge ; avant de choisir, un point plus ou moins gros signale quelles jauges vont bouger, sans dire dans quel sens | Montrer **quelles** ressources un choix touche (pastilles d’icônes) plutôt qu’une phrase ; compatible avec les tendances sans révéler l’issue |
| *Papers, Please* | Bureaucratie mise en scène par des objets : documents, tampons, guichet ; l’absurde naît du sérieux administratif | Les décisions et rapports deviennent des **pièces de dossier** (note, tampon, en-tête de service) plutôt que des cartes génériques |
| *Suzerain* | Jeu politique très textuel rendu lisible par une forte typographie, des dossiers par personnage et des pastilles de relation | Le texte peut rester central s’il est **mis en page** : titres forts, citations, fiches de personnage avec repère visuel |
| *Democracy* (série) | Chaque politique et chaque groupe a une icône ronde colorée ; les liens d’effet sont visibles par couleur | Une **icône et une couleur par ressource et par groupe**, réutilisées partout (en-tête, agenda, choix, résultats) |
| *Frostpunk* | Deux grandes jauges émotionnelles toujours visibles ; les changements se lisent par flèches et couleurs | Mettre en avant 3 ou 4 jauges vitales avec flèches de tendance, plutôt qu’une dizaine de chiffres égaux |
| *Football Manager* | Interface dense, mais attributs colorés par seuil, pastilles d’état et comparaison côte à côte | Les **valeurs qualitatives par paliers colorés** (compétence, relation, implantation) se comparent mieux qu’un nombre |
| *Game Dev Tycoon* | Les gains apparaissent en petites bulles qui montent ; le jeu est simple mais le progrès se sent | Un **retour bref sur les variations** (+3 qui apparaît puis se fixe) donne la sensation de jeu à peu de frais |
| *Crusader Kings III* | Icônes partout, infobulles imbriquées pour le détail | Le détail vit dans des **infobulles et dépliants**, la surface reste iconique (déjà amorcé par l’agenda) |

### 10.3 Intention révisée

L’intention du §1 évolue : le jeu garde l’**allure institutionnelle** qui fait contraste avec l’absurde, mais devient un **dossier de cabinet mis en scène** plutôt qu’un outil de gestion. Le sérieux vient des matières (papier, tampons, en-têtes administratifs, une de journal, affiche électorale) ; le côté jeu vient des icônes, des jauges, des couleurs de ressource, des pastilles et des retours de variation. Ni clicker bariolé, ni tableur.

### 10.4 Principes

1. **Une ressource = une icône + une couleur**, partout. Influence, budget politique, argent personnel, temps, popularité, santé, stress, exposition, risque judiciaire, préparation, et chaque groupe de soutien. Le texte accompagne l’icône aux endroits clés (accessibilité), l’icône seule suffit dans les listes denses avec libellé accessible.
2. **Des pastilles plutôt que des phrases.** Coûts et effets s’affichent en pastilles : icône, signe et valeur, couleur selon le sens (coût, gain, incertain). Une fourchette devient « +1–3 » ; un effet aléatoire porte un symbole dédié.
3. **Des barres plutôt que des nombres seuls.** Toute valeur bornée (0–100) a sa barre avec repères de seuil et mot de palier ; les ressources non bornées ont un chiffre fort et une flèche de tendance.
4. **Hiérarchie en trois niveaux.** (a) Ce qui exige une action (décision, plan, alerte critique) : couleur pleine, gros corps. (b) L’état du personnage : jauges et chiffres forts. (c) L’ambiance et le détail : petit corps, repliable ou en infobulle. Aucun paragraphe d’aide permanent : aide derrière une icône « ? ».
5. **Le temps a du poids.** La date devient un élément de calendrier (trimestre et année en grand) ; chaque passage de trimestre la met en scène brièvement (P3-14).
6. **Les personnes ont un repère.** Médaillon généré : initiales, couleur stable dérivée de l’identifiant, forme ou liseré selon le rôle (famille, parti, rival, collaborateur, média), petite icône d’humeur ou de relation. Pas de visage dessiné.
7. **Objets de dossier pour les moments forts.** Décision = note de service avec en-tête et tampon de catégorie ; résultat = même note tamponnée ; note de trimestre = feuille datée ; scrutin = résultats en barres façon soirée électorale ; presse = coupures de journal ; bilan = une (déjà en place).
8. **Retours brefs et sobres.** Variations qui apparaissent un instant à côté de la valeur, barre qui glisse, tampon qui se pose. Pas de son, pas de particules, aucune animation nécessaire à la compréhension ; tout est désactivé sous `prefers-reduced-motion`.
9. **Couleurs de sens stables.** Gain, perte, risque, neutre, et une couleur d’accent par famille d’écran au plus. Les couleurs de partis fictifs servent seulement à les reconnaître (pastille, liseré), jamais à juger.

### 10.5 Système de composants à créer

| Composant | Rôle | Remplace |
|---|---|---|
| `ResourceIcon` + table d’identité | Icône, couleur, libellé et format de chaque ressource, groupe et jauge, en un seul catalogue | Libellés textuels dispersés |
| `EffectChip` / `CostChip` | Pastille d’effet ou de coût avec signe, fourchette, aléa | Phrases d’effets de l’agenda, des choix et des actifs |
| `StatBar` | Barre bornée avec seuils, palier nommé, variation prévue en fantôme | `Gauge` actuel, enrichi |
| `ResourceTile` | Chiffre fort, icône, flèche de tendance, flux prévu | Tableau « Situation » |
| `Avatar` | Médaillon d’initiales coloré par identifiant, liseré de rôle | Noms seuls |
| `Stamp` / `FileHeader` | Tampon de catégorie (URGENT, CONFIDENTIEL, CAMPAGNE…) et en-tête de note | Titres de modale |
| `TierBadge` | Palier qualitatif coloré (compétence, implantation, attractivité, militants) | Nombres bruts ou mots isolés |
| `CalendarDate` | Date mise en forme de calendrier, transition de trimestre | Texte « T1 2000 » |
| `DeltaFlash` | Variation affichée brièvement près d’une valeur | Rien |
| `ScoreBars` | Barres de sondage et de résultat de scrutin | Texte de fourchette |

Ces composants lisent uniquement `PlayerView` : aucune information cachée ne devient visible parce qu’elle est dessinée (pas de jauge morale, pas de trait caché, pas de probabilité).

### 10.6 Application par écran (première passe)

- **En-tête :** date-calendrier, ressources en tuiles icône + chiffre + flèche, jauges vitales en barres épaisses avec palier ; fonction principale en badge.
- **Agenda :** lignes avec icône de catégorie, pastilles de temps, coût et effets ; groupes avec icône et couleur de thème ; plan du trimestre en barre de temps segmentée par activité (couleur de catégorie), au lieu d’un compteur « 0/100 ».
- **Tableau de bord :** tuiles de ressources, jauges, courbes de tendance conservées ; explications en « ? ».
- **Décisions :** note de service tamponnée, acteurs en médaillons, choix avec pastilles des ressources touchées (à la *Reigns*), résultat sur la même note (P3-14).
- **Carrière et scrutins :** échéances en frise, sondage et résultat en barres comparées, mandats en badges.
- **Entourage et relations :** fiches à médaillon, paliers colorés, traits connus en pastilles, traits inconnus en pastilles grisées « ? ».
- **Alertes :** trois niveaux visuels (critique, à traiter, information) avec icône propre.
- **Presse :** coupures avec nom du média typographié, ton en pastille.

### 10.7 Typographie et palette

- Conserver la base crème et bleu institutionnel, mais **élargir la palette** : une couleur par ressource (au moins 8 teintes distinctes, AA sur fond crème), un accent tricolore discret (bleu, blanc, rouge) pour la marque et les grands moments, pas pour les sens gain/perte.
- **Une police de titrage affirmée**, de type affiche ou presse (serif condensée ou slab), auto-hébergée sous licence libre (OFL) et en un seul fichier, pour titres, date et une de journal ; corps en system-ui inchangé, chiffres tabulaires. Dépendance justifiée par la demande : à confirmer dans la maquette.
- Rayons, ombres légères pour les objets « posés » (notes, coupures), bordures pour le reste.
- Aucun logo réel, pas de bloc Marianne ni d’emblème officiel ; un monogramme ou une cocarde propre au jeu.

### 10.8 Hors périmètre V1

Illustrations dessinées, portraits caricaturaux, carte de France interactive, glisser-déposer, animations longues ou décoratives, son, thème sombre. Les portraits restent une piste après la V1 (§2).

### 10.9 Critères de validation

- Sur l’agenda et le tableau de bord, un joueur identifie en moins de cinq secondes son temps restant, ses ressources et ce qui lui coûtera le plus ce trimestre.
- Une ligne d’action se lit sans lire de phrase : catégorie, temps, coût et effet principal sont repérables aux icônes et aux couleurs.
- Aucune information nécessaire ne dépend de la seule couleur ou d’une animation ; contrastes AA ; navigation clavier inchangée.
- Le texte permanent visible sur l’agenda et le tableau de bord diminue nettement (objectif indicatif : moitié moins de mots).
- Les playtests B1 et B2 jugent l’interface « plus jeu » sans perte de lisibilité.

### 10.10 Identité retenue (décision du créateur, 26 novembre 2026)

Validée sur maquette : police de titrage **Zilla Slab** (700, OFL, auto-hébergée, repli Georgia), couleurs ci-dessous, **mégaphone pour l’influence** (au lieu de la couronne proposée), deux couleurs de famille pour les groupes de soutien, filet tricolore en haut de l’en-tête comme seul accent de marque. Pastilles : l’icône porte la couleur de la ressource, le fond et le chiffre portent le sens (vert gain, rouge coût, ocre risque) ; une baisse de stress est un gain ; un dé signale une fourchette. Plan : barre de temps segmentée par thème, temps des mandats hachuré, prévision de stress et de santé en barre « fantôme » hachurée. Source unique dans le code : `src/lib/components/common/identity.ts` et les tokens de `src/routes/layout.css`.

| Élément | Icône Lucide | Couleur | Contraste (crème / carte) |
|---|---|---|---|
| Influence | `megaphone` | `#6D3FA6` violet | 6,3 / 7,1 |
| Budget politique | `piggy-bank` | `#1D5C96` bleu | 6,1 / 6,8 |
| Argent personnel | `wallet` | `#7A5B00` ocre | 5,6 / 6,2 |
| Temps | `hourglass` | `#3D4F63` ardoise | 7,4 / 8,3 |
| Popularité | `thumbs-up` | `#A3326E` framboise | 5,7 / 6,4 |
| Santé | `heart-pulse` | `#0F6E66` sarcelle | 5,4 / 6,0 |
| Stress | `zap` | `#B0450C` orange brûlé | 5,0 / 5,6 |
| Exposition médiatique | `eye` | `#0B6A85` pétrole | 5,4 / 6,1 |
| Risque judiciaire | `gavel` | `#6B4A33` brun robe | 7,0 / 7,8 |
| Défense | `shield` | `#4B5E8A` bleu acier | 5,7 / 6,3 |
| Préparation de campagne | `clipboard-check` | `#5F6516` olive | 5,5 / 6,2 |
| Classes populaires, moyennes, électeurs aisés | `hard-hat`, `house`, `gem` | `#33557A` bleu électoral | 6,8 / 7,6 |
| Militants, appareil du parti, milieux d’affaires | `flag`, `building`, `briefcase-business` | `#6D3FA6` (famille influence) | 6,3 / 7,1 |
| Gain / coût / risque (sens) | — | `positive` / `danger` / `warning` (inchangés) | ≥ 5,8 sur leurs fonds teintés |

Thèmes de l’agenda, en six familles de couleur (icône blanche dessus ≥ 4,9:1) : terrain (`footprints` militantisme, `clipboard-check` campagne) ; parti et réseau (`vote`, `handshake`) ; médias (`newspaper`) ; argent (`piggy-bank` finances politiques, `briefcase` métier, `coins` patrimoine) ; vie personnelle (`coffee`) ; institutions (`users` organisation, `landmark` mandats) et justice (`scale`). Le militantisme prend `footprints` pour laisser le mégaphone à l’influence. Les institutions (Mandat) sont en aubergine `#6a2c55` (blanc dessus 10:1), distincte du bleu primaire réservé aux boutons d’action (choix délégué, provisoire, 30 novembre 2026).

Appliqué par P3-26 : en-tête aligné sur la grille de la page (retour du créateur, 26 novembre 2026 : supprimer l’impression de blocs dispersés) — une bande d’identité (marque dans la colonne de la navigation, puis fonction, étiquette, origine) et une rangée de cellules de même gabarit (trimestre et âge dans la colonne de la navigation, puis influence, budget, argent, popularité, santé, stress ; chaque cellule : libellé à icône, valeur forte, variation prévue ou barre à paliers), agenda (thèmes à icône, lignes en pastilles, plan à barre segmentée), tableau de bord (tuiles avec courbe, jauges à paliers, soutiens, aide derrière « ? ») et alertes (trois niveaux : urgent en aplat, à traiter encadré, information discrète). Les autres écrans suivent en P3-27 ; les écrans de P3-13 et P3-14 utilisent d’emblée ces composants.

## 11. Redesign Claude Design (B-21, 30 novembre 2026)

Le créateur a fait refaire l’interface par Claude Design à partir de l’état après B-20. Le dossier de passation est archivé dans [`maquettes/2026-11-30-redesign/`](maquettes/2026-11-30-redesign/LISEZMOI.txt) : tokens, une page par composant, 18 maquettes d’écran (1 440 × 900, Trimestre aussi en 1 100 × 800 et 1 920 × 1 080) et leurs captures. Il prime sur les maquettes antérieures pour la présentation ; les règles et les informations cachées restent celles du GDD.

- **Palette et identité** : inchangées (§10.10). S’ajoutent le papier des pièces de dossier (`paper-note`), le rail des jauges, un filet fort (`line-strong`), le survol du primaire, le fond doré de « À faire ici » (`drawn-soft`) et le voile des fenêtres (`scrim`).
- **Rayons et ombres** : 4, 8, 12, 16 px et pilule ; les cartes ont une ombre et se soulèvent de 4 px au survol, les fenêtres flottent (`shadow-window`). Ces rayons remplacent ceux de Tailwind (`rounded-md` passe à 8 px, `rounded-lg` à 12 px).
- **Gabarits** : carte 176 × 240 (bandeau 104), carte de choix 232 × 196, mini-carte 84 × 112, navigation 200 px, carnet 300 px, barre du bas 60 px.
- **Mouvement** : durées et courbes en variables (`--dur-*`, `--ease-*`), coupées sous `prefers-reduced-motion`.
- **Code** : tokens dans `src/routes/layout.css`, composants en classes `rc-*` dans `src/lib/styles/redesign.css` (traduction de `css/components.css` de l’export, variables renommées `--color-*` et `--size-*`). Les composants Svelte posent ces classes ; `js/rcm.js` de l’export n’est qu’une référence de balisage.

## 12. Juice (B-26, 1er décembre 2026)

Chaque geste du joueur reçoit une réponse immédiate, proportionnée et un peu exagérée, dans l’identité « dossier et presse ». Réglages communs dans `components/common/motion.ts`, styles dans `styles/juice.css`.

- **Règles** : 150 à 400 ms par geste (tokens `--dur-*`) ; toute animation part d’un état caché et arrive au style naturel, si bien que la couper laisse l’état final lisible ; un clic ou une touche pendant une séquence la termine (`rc-juice-skip`) ; rien ne bouge sous `prefers-reduced-motion` ; aucune dépendance, aucun son.
- **Fin du trimestre** (le moment fort) : la note de cabinet s’ouvre sur « Vos activités », les cartes jouées retournées une à une (dos de chemise bleu, 320 ms, distribution tenue en moins d’une seconde) avec leurs variations réelles ; une issue contrastée fait rouler le dé puis pose son tampon « Heureux hasard » ou « Raté » ; « Le coup du trimestre » est marqué. Puis les compteurs de variation montent (gain) ou chutent (perte). Mise en scène jouée une seule fois : rouverte depuis l’en-tête, la note s’affiche d’emblée.
- **Palier franchi** : grand tampon vert en travers de la note (base militante qui monte d’un palier, cadre ou chef du parti), légère secousse, puis il se retire et reste en petit à la place de « Confidentiel ».
- **Soir d’élection** : bandeau de plateau télé au-dessus du procès-verbal, barres du tour décisif qui montent l’une après l’autre (la vôtre en rouge), puis le tampon « Victoire » ou « Défaite ».
- **Cartes** : soulevées au survol (B-21) ; une activité ajoutée au plan glisse dans le carnet avec un léger rebond.
- **Mauvaise nouvelle** : la coupure de presse critique arrive froissée ; les pertes chutent dans les compteurs.

