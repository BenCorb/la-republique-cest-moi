# Agenda et actions

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : B-05 fait (démarches sans temps, PR #55) ; B-11 en cours (agenda en cartes) : audit fait, plan à valider.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Composer le plan du trimestre avec le temps disponible : actions thématiques, formats (modeste, soutenu, majeur), activités ponctuelles ou épinglées, prévision des coûts et effets. À côté, les démarches sans temps signées depuis les fiches (B-05).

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

- Moteur (`src/lib/game/engine/`) : `plan.ts` (`previewPlan`, `executePlan`, `carryOverPlan`, `prunePlan`, `isProcedure`, `resolutionOrder`), `scale.ts`, `conditions.ts`, `effects.ts`
- Contenu (`src/lib/game/content/data/`) : `actions.json`, `balance.json`
- Projection (`src/lib/game/app/`, module `view/agenda.ts`) : `PlanView`, `PlanStepView`, `CatalogItemView`, `ActionGroupView`, `ActionFormatView`
- Interface (`src/lib/components/`) : `agenda/Agenda.svelte`, `agenda/PlanPanel.svelte`, `agenda/TimeBar.svelte`, `shell/PlanNotebook.svelte`, `shell/PlanSheet.svelte` ; démarches : `common/ProcedureButton.svelte`, `common/ProcedureList.svelte`
- Tests (`tests/`) : `unit/plan.test.ts`, `unit/agenda.test.ts`, `unit/scale.test.ts`, `unit/procedures.test.ts`

## État V1

- Actions regroupées par thème ; activités ponctuelles par défaut, épinglage explicite ; étapes devenues impossibles retirées avec notice.
- Carnet du trimestre visible dans la colonne droite de tous les onglets ; feuille « Modifier le plan » avec recherche.
- Formats modeste, soutenu et majeur selon l’échelle de la carrière.

## Règles en vigueur

Audit B-05 (28 novembre 2026), tiré du code (`engine/plan.ts`, `app/view-model.ts`, `app/controller.ts`, `content/data/actions.json`), puis mis à jour par la mise en œuvre de B-05.

- **Actions et démarches** (D-02, B-05) : une action du catalogue marquée `"procedure": true` est une **démarche** ; le schéma impose 0 point de temps à une démarche et au moins 1 à une activité. Les autres coûts, conditions, motifs, limites par trimestre, familles et plafonds annuels s’appliquent comme aux activités.
- **Plan** : liste ordonnée d’étapes `{ kind: 'action', id, target?, pinned? }` ou `{ kind: 'purchase', id }` ; brouillon local du contrôleur, jamais sauvegardé (`GameState` ne le contient pas). Le contrôleur range les démarches en tête, dans l’ordre de signature. **Ordre de résolution** (`resolutionOrder`, décision du créateur) : démarches puis activités, à l’étape 2 du tour (ARCHITECTURE §5.1) ; la prévision suit le même ordre, de sorte qu’une adhésion, une vente ou un don signés financent ou débloquent une activité du même trimestre.
- **Validation unique** (`previewPlan`), reprise telle quelle par `commitTurn` : action connue, époque atteinte, cible valide selon `target` (parti, scrutin, campagne, candidat, collaborateur, recherche, promesse, engagement, réforme, média, mandat, élément, bien), `maxPerTurn`, un seul format par famille et par trimestre, plafond annuel de famille (dons : 30 000 € par année civile), condition `requires` (motif `unavailableReason`), temps disponible, ressources. Simulation sur un état de travail : coûts et gains certains appliqués dans l’ordre, effets aléatoires comptés à leur pire borne ; une étape fautive est signalée puis ignorée.
- **Temps** : 100 points par trimestre, moins le temps réservé par les mandats, plus le temps rendu par les collaborateurs ; non cumulable. Le temps du plan compte aussi dans la charge de travail (stress, santé).
- **Ajout** (`addStep`) : une étape déjà impossible est refusée avec son motif. **Annulation** (`removeStep`, `cancelStep`) : tant que le trimestre n’est pas joué ; le plan est ensuite nettoyé, car annuler une démarche peut rendre une activité impossible. **Nettoyage** (`prunePlan`) : la première étape fautive dans l’ordre de résolution est retirée et le plan revalidé, avec notice « Plan ajusté ».
- **Reconduction** (`carryOverPlan`) : seules les activités épinglées passent au trimestre suivant, puis sont nettoyées ; ni un achat ni une démarche ne s’épinglent (une démarche épinglée est refusée par la validation et jamais reconduite).
- **Familles à l’échelle** : collecte, réunion publique, don à son organisation, avance de campagne ; trois formats (modeste, soutenu, majeur) sous une seule ligne.
- **Où l’on planifie** : l’agenda (onglet Trimestre) et la recherche de « Modifier le plan » listent les activités sans cible ; les activités ciblées (interview, recherche, réforme…) se planifient depuis leur fiche. **Aucune démarche** n’apparaît dans l’agenda ni dans la recherche : elles se signent depuis leur fiche — La France › Partis (adhésion), Politique › Élections (candidature, liste, investiture, promesse, avance), Politique › Mandats (démissions), Politique › Parti (rendre sa carte, motions), Vie privée › Patrimoine (train de vie, vente), Mon réseau › Équipe (offre, départ), Mon réseau › Organisation et financement (don, départ d’un élément), barre du bas (retraite).
- **Affichage** : bouton de démarche, puis « Signé · Annuler » ; au carnet, bloc « Démarches signées · n » sous les activités, hors barre de temps (nom, pastilles, Annuler), avec « Sans temps. Elles s’appliquent à la résolution du trimestre, avant les activités. » ; même liste dans « Modifier le plan ». La barre du bas compte les démarches signées à part.
- **Retraite** (D-08) : démarche `personal.retire` (effet `retire`) signée par le bouton de la barre du bas, annulée par « Renoncer » ou depuis le carnet ; la résolution clôt la carrière à la fin du trimestre.

### Actions qui deviennent des démarches (D-02, D-08)

Inventaire validé par le créateur le 28 novembre 2026 ; vingt-sept actions du catalogue. Temps avant B-05 entre parenthèses (aujourd’hui 0) ; les autres coûts sont conservés.

| Démarche (D-02) | Action(s) | Fiche (avant B-05) |
| --- | --- | --- |
| Adhérer | `party.join` (10, 30 €) | La France › Partis |
| Quitter un parti | `party.leave` (5) | Politique › Parti, et agenda |
| Déposer une motion | `party.motion_dissident` (15), `party.motion_loyal` (10) | agenda (Parti) |
| Se déclarer candidat | `campaign.declare` (10, 50 €) | Politique › Élections (décision du créateur : démarche sans temps) |
| Rejoindre une liste | `campaign.join_list` (5) | Politique › Élections |
| Demander l’investiture | `campaign.request_investiture` (5) | Politique › Élections |
| Offre d’embauche | `staff.hire_low`, `staff.hire`, `staff.hire_generous` (10), `staff.hire_counter` (5) | Mon réseau › Équipe |
| Licenciement | `staff.dismiss` (5) | Mon réseau › Équipe |
| Train de vie | `lifestyle.adopt_modest`, `_comfortable`, `_lavish` (5) | Vie privée › Patrimoine, et agenda |
| Vendre | `wealth.sell` (5) | Vie privée › Patrimoine |
| Donner | famille `family.donation` : `personal.donate`, `_sustained` (5), `_major` (10) | agenda (Finances politiques) |
| Démissionner | `mandate.resign` (5), `matignon.resign` (10) | Politique › Mandats ; agenda (Mandats) |
| Annoncer une promesse | `campaign.pledge` (10) ; « Préparer une réforme » (`mandate.prepare_reform`) reste une action (D-06) | Politique › Élections |
| Retraite | `personal.retire` (5) | barre du bas (B-04) |

Aussi : `organization.release` (se séparer d’un élément de l’organisation, 2) et la famille `family.campaign_advance` (avancer des fonds à sa campagne, 5 à 10), cousins de « licenciement », « vente » et « don ». Restent des actions : recherches, entretiens et vérifications de candidats, briguer la direction du parti, solliciter des ralliements, interviews et déjeuners de presse, réformes. Emploi et prêt : avec B-10 et B-09.

### Problèmes relevés à l’audit (corrigés par B-05)

- Une démarche coûtait du temps : un plan plein empêchait d’adhérer, de vendre ou d’annoncer sa retraite.
- Les démarches sans cible (quitter, motions, train de vie, dons, démission de Matignon) encombraient l’agenda et la recherche.
- Le carnet mélangeait démarches et activités ; une démarche y était épinglable.

## Audit B-11 : agenda en cartes (28 novembre 2026)

Écart entre l’agenda actuel (fin de B-05) et D-02, tiré du code et de la [maquette](../maquettes/2026-11-28-coque-beta-v2.html), onglet Trimestre. **Proposition, à valider par le créateur avant mise en œuvre.**

### Écart avec D-02

| D-02 | Aujourd’hui |
| --- | --- |
| Sept thèmes, thème vide masqué | Douze catégories du catalogue (`groupActions`), groupe vide masqué |
| Cinq cartes par thème, gabarit unique, emplacements vides visibles | Liste de lignes par catégorie, sans limite ; actions hors de portée dans un repli commun |
| Bandeau de famille, type, icône propre, nombre de formats, Temps / Coût / Effet | Icône et couleur par catégorie (`CATEGORY_IDENTITY`), pas d’icône par action ni de type |
| Panneau de détail (description, format, pastilles, ajout) | Description et formats dans la ligne ; ajout par format |
| Classiques, contexte prioritaire, rotation seedée | Toutes les actions à portée, dans l’ordre du catalogue |
| Épingler « toujours là » et contexte seulement | Toute activité s’épingle (sauf démarche) ; retrait automatique déjà assuré par `carryOverPlan` → `prunePlan` quand la condition tombe |

### Correspondance proposée : catégories → thèmes

| Thème | Catégories | Actions de l’agenda (sans cible, hors démarches), époque 2000 |
| --- | --- | --- |
| Terrain | `activism`, `campaign` | 7 (+ 3 aux époques suivantes) |
| Parti | `party` | 6 |
| Médias | `media` | 2 (+ 2 ciblées : interview, déjeuner) |
| Mandat | `mandate` | 35 (selon le mandat : 2 à 5 à la fois) |
| Réseau et argent | `network`, `political_finance`, `wealth` | 4 (dont la famille collecte) |
| Vie perso | `personal`, `work`, `justice` | 16 (4 à 6 à la fois : un seul terrain d’engagement) |
| Équipe | `organisation` | 0 (5 ciblées : recherches, entretien, vérification) |

À trancher : `work` (métier et revenus d’engagement) et `justice` (préparer sa défense) en vie perso ; `wealth` (mécénat) en réseau et argent. Sans les actions ciblées, Équipe est toujours vide (donc masqué) et Médias vide en début de partie (deux actions exigent 20 et 30 d’influence).

### Classement proposé par type

« Toujours là » : présente tant que sa condition durable (mandat, adhésion, engagement, rang) est remplie. « Contexte » : liée à une situation temporaire (campagne, saison, congrès, affaire, nomination). « Rotation » : remplit les emplacements restants, tirée chaque trimestre.

- **Terrain** — toujours là : tracts, réunion publique (3 formats) ; contexte : comice agricole (3ᵉ trimestre), porte-à-porte et meeting de campagne (campagne) ; rotation : marché du dimanche, club de football, vidéo Piaf (2010), direct (2020), meeting holographique (2030).
- **Parti** — toujours là : réunion de section (adhérent), arbitrer les investitures, recadrer un frondeur (direction) ; contexte : les trois candidatures à la direction (congrès ouvert), solliciter des ralliements (candidature en cours) ; rotation : aucune (B-16b).
- **Médias** — rotation : livre-programme, émission de divertissement ; toujours là si les actions ciblées entrent dans les cartes : interview, déjeuner de rédaction.
- **Mandat** — deux « toujours là » par mandat, le reste en rotation pour tenir dans cinq cartes en cas de cumul : conseiller d’opposition (question, tribune) ; maire (budget, inauguration ; rotation : subvention, jumelage) ; région (dossier ; rotation : commission des transports) ; député (question au gouvernement, circonscription ; rotation : amendement, réserve parlementaire) ; sénateur (maires du département ; rotation : rapport) ; Matignon (49.3, arbitrage ; contexte : discours de politique générale ; rotation : remaniement, partenaires sociaux) ; secrétaire d’État et ministres (leurs deux actions ; contexte : Salon de l’agriculture, 1ᵉʳ trimestre).
- **Réseau et argent** — toujours là : rencontrer des élus, collecte (3 formats) ; rotation : gala, mécénat culturel.
- **Vie perso** — toujours là : repos, dîner en famille, free-lance, action de revenu de l’engagement (atelier, coordination, petits boulots, service, clients, piges) ; contexte : préparer sa défense (affaire ouverte) ; rotation : vacances, action militante de l’engagement (permanence, collecte solidaire, AG, défense d’un service, club, tribune).
- **Équipe** — toujours là, si les actions ciblées entrent dans les cartes : chercher un collaborateur (3 formats : simple, ciblée, chasseur de têtes), entretien, vérification.
- Opportunités (« Ce trimestre ») : aucune au catalogue ; B-16b les écrira.

### Problèmes UX relevés

- L’agenda est une longue liste par catégorie : on ne voit pas d’un coup d’œil ce qui est possible ce trimestre ; douze catégories pour sept familles visuelles.
- Les actions sans condition sont toutes visibles chaque trimestre : aucune surprise, aucune rotation (D-02).
- Une seule icône par catégorie : les cartes se ressemblent ; pas de type pour dire ce qui reste et ce qui passe.
- Hors de portée : un repli commun en bas de l’agenda, loin du thème concerné.
- Épingler une action liée à un contexte n’est pas signalé comme temporaire.

## Décisions provisoires à confirmer

- D-02, délégué : une démarche s’applique à la résolution du trimestre, dans l’ordre du tour, et s’annule tant que le trimestre n’est pas joué ; le carnet liste les « démarches signées » à part des activités. Précisé par le créateur (B-05) : avant les activités.
- B-05, délégué, provisoire : quatre classements tranchés par délégation (voir le plan validé ci-dessous) ; les dons, motions et la démission de Matignon sont présentés dans leur fiche par thème du catalogue (`procedureGroups`).
- D-08, délégué : retraite à gauche de la barre du bas, confirmée, effet à la fin du trimestre, annulable jusqu’au passage du tour ; elle devient une démarche sans temps avec B-05.

## Limites connues

- Densité de texte et aide contextuelle à juger en playtest.
- Le temps libéré par les démarches allège la charge de travail et change l’équilibrage : à mesurer en B-17.
- Une démarche dont l’effet dépend du moment (offre d’embauche jugée sur l’attractivité, avance de campagne) est évaluée avant les activités du trimestre.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-02 (démarches, agenda en cartes, épingles) → B-05, B-11 ; D-03 (effets incertains) → B-12 ; référence visuelle : [maquette de la coque](../maquettes/2026-11-28-coque-beta-v2.html), onglet Trimestre.
- [x] Audit (B-05) : règles en vigueur condensées ci-dessus, décisions provisoires listées ; partie jouée : playtest B-02
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [x] Plan de consolidation validé par le créateur (28 novembre 2026, B-05) :
  - Créateur : la déclaration de candidature devient une démarche sans temps (ROADMAP §5).
  - Créateur : les démarches signées s’appliquent à l’étape 2 du tour, **avant les activités**, dans l’ordre de signature.
  - Créateur : champ déclaratif `procedure` du catalogue ; carnet « Démarches signées » ; bouton de démarche puis « Signé · Annuler » dans les fiches ; motions dans Politique › Parti, dons dans Mon réseau › Organisation et financement, démission de Matignon dans Politique › Mandats.
  - Délégué par le créateur, provisoire : « Soutenir la motion de la direction », « Remettre sa démission » (Matignon), « Se séparer d’un élément » et l’avance de campagne deviennent aussi des démarches (même nature que motion, démission, licenciement, vente et don).
- [x] Mise en œuvre, tests et fiche à jour (B-05, PR #55)
- [x] Audit B-11 (agenda en cartes) : écart avec D-02, correspondance des thèmes, classement par type (ci-dessus)
- Décisions du créateur, 28 novembre 2026 (B-11, ROADMAP §5) :
  - Opportunités : le type « Ce trimestre » est créé dès B-11 (schéma, badge, jamais épinglable), sans contenu ; B-16b écrit les opportunités.
  - Pas de recherche de secours : « Modifier le plan » ne couvre que les cartes du trimestre ; une action de rotation non tirée ce trimestre n’est pas planifiable.
  - Place : « toujours là » et « contexte » ne quittent jamais l’agenda ; la rotation ne remplit que les emplacements libres ; au-delà de cinq cartes, une deuxième rangée.
  - Actions ciblées (interview, déjeuner de rédaction, recherches, entretien, vérification) : des cartes, avec choix de la cible dans le panneau de détail ; elles restent aussi dans leur fiche.
- [ ] Plan de consolidation B-11 validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour (B-11)
