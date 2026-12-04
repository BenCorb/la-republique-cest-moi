# Élections, campagnes et mandats

> Fiche de fonctionnalité — état au 3 décembre 2026 (B-35). **Statut beta : en chantier (fusions de listes faites en B-15, carte de campagne en B-19).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Le calendrier électoral, les candidatures libres, l’investiture, la campagne, les scrutins à deux tours ou de liste et l’exercice des mandats avec le cumul.

## Références

- GDD : §7.1 à §7.4
- DESIGN : §4.6 (carrière)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.3 quater (calendrier et mandats)
  - ARCHITECTURE §8.3 sexies (candidatures, campagne, scrutin)
  - ARCHITECTURE §8.3 undecies (mairie et cumul)
  - ARCHITECTURE §8.4 novovicies (scrutins réalistes, procès-verbal)
  - ARCHITECTURE §8.4 trigesies (investiture nationale)
  - ARCHITECTURE §8.4 untrigesies (contre-proposition d’un candidat)

## Code

- Moteur (`src/lib/game/engine/`) : `career.ts` (`negotiableCampaigns`, `listHeadIssue`, `resolveSuccession`), `commune.ts` (`createCommune`, `localShares`, `bigPartyIds`, `afterMunicipal`, `mayorDeparture`), `ballots.ts` (`anchoredContest`, (`colistierRank`, `listStanding`, `negotiatedRank`), `merges.ts` (`mergeOffers`, `mergeProximity`, `drawMerge`)
- Contenu (`src/lib/game/content/data/`) : `career.json`, `profiles.json` (`territory.commune`, `leanings` des traits), `balance.json` (`elections.contests.local`)
- Projection (`src/lib/game/app/`, modules `view/career.ts`, `view/merges.ts`) : `CareerView`, `BallotView`, `CampaignView`, `MandateView`, `BallotReportView`, `ballotReportView`, `MergeChoiceView`, `MergePartnerView`, `CommuneView` (`view/commune.ts`), `BallotView.headNote`
- Interface (`src/lib/components/`) : `tabs/CommunePanel.svelte` (Ma commune), `career/ElectionsBoard.svelte`, `career/MandatesBoard.svelte`, `career/BallotReport.svelte`, `events/DecisionDialog.svelte` (choix de la liste partenaire)
- Tests (`tests/`) : `unit/career.test.ts`, `unit/campaigns.test.ts`, `unit/ballots.test.ts`, `unit/merges.test.ts`, `unit/investiture.test.ts`, `unit/list-negotiation.test.ts`, `unit/list-placement.test.ts`, `unit/commune.test.ts`, `scenarios/alpha.test.ts` ; banc `npm run municipal:odds` (taux d’accès par profil)

## État V1

- Plusieurs candidatures et deux tours ; entre-deux-tours (maintien, fusion, désistement) ; scrutins de liste et sénatoriales par grands électeurs.
- Procès-verbal commun à tous les scrutins.

## Règles en vigueur

_Les règles des scrutins hors fusion restent à condenser (calendrier, forces, seuils : voir l’en-tête de `ballots.ts` et l’archive)._

**Place sur une liste (colistier, 1er décembre 2026).** « Demander une place sur une liste » (démarche) place le joueur sur la liste de son parti, sinon du premier parti, jamais en tête. L’**appui** (0 à 100) vaut appareil × 0,5 + influence (plafonnée à 100) × 0,3 + popularité × 0,2, moins 20 sans la carte du parti de la liste (`listStanding`). Le **pire rang** est la plus petite de deux bornes : 2 + 40 % des sièges au-delà du 2e (`rankSpreadPercent`), et 80 % des sièges que la liste peut espérer d’après la part nationale de son parti (`rankReachPercent`) ; le rang va de ce pire rang (appui nul) à la 2e place (appui 100). Exemple : un inconnu sur 33 sièges est 7e au pire pour un parti à 25 %, 3e pour un parti à 8 % (14e avant ce correctif). Demande de Ben : un petit parti doit rester jouable.

**Poids du colistier et fusions (1er décembre 2026, règles 0.66.0).** Le colistier renforce sa liste de sa préparation (plafonnée, × 50 % × 50 %, `colistierPreparationPercent`) et de **5 % de sa popularité** (`colistierPopularityPercent`) : un candidat populaire porte enfin sa liste. Quand sa liste **fusionne** au second tour avec une liste alliée (fusion décidée par les listes, pas par le joueur), il est **repris sur la liste d’accueil** au rang 2 + part de la liste d’accueil ÷ part de sa liste au premier tour, jamais mieux que son rang d’origine (`runSecondRound`) ; avant, il perdait tout. Mesure (petite ville, 27 sièges, 300 mondes de départ, préparation 15, appareil 20, influence 15) : élu colistier d’un parti de 3 à 9 % ≈ 5 à 12 % → ≈ 42 à 81 % selon la popularité (20 à 80) ; PS/RPR ≈ 47 à 89 % → ≈ 52 à 95 % ; FN (cordon, jamais fusionné) ≈ 32 % → ≈ 41 à 57 %. Décision du créateur (options A et B), réglages provisoires.

**Campagne du colistier (B-31, N7, décision du créateur du 3 décembre 2026, règles 0.68.0).** La préparation du colistier compte désormais autant que celle d’une tête de liste : préparation plafonnée × 50 % × 100 % (`colistierPreparationPercent`, 50 % avant, soit un quart), et toujours 5 % de sa popularité. Les cartes qui préparent la campagne le disent pendant une candidature de colistier (« Colistier : effet plein… », `colistierNote`). Mesure grossière (300 mondes de départ, municipales, préparation 15, appareil 20, influence 15, fusions approchées) : élu colistier d’un petit parti ≈ 68 à 79 % → ≈ 87 à 94 % selon la popularité (20 à 60) ; premier parti ≈ 96 à 98 % → ≈ 99 à 100 %. Les taux cibles de l’accès au conseil (siège ≈ 1 chance sur 2 pour un débutant colistier d’un grand parti) sont l’affaire de B-32, qui revoit les places.

**Liste divers sans étiquette (1er décembre 2026, règles 0.67.0).** Demande du créateur : sans parti, on rejoint une liste sans parti ; en se présentant, on la conduit face à une autre. Aux municipales (`independentList`), une liste divers d’un notable local s’ajoute aux listes des partis, de force 4 au bourg, 3 en petite ville, 2 en ville moyenne (`independentListWeight` de la taille de commune), avant aléa. **Sans parti, « Demander une place sur une liste » y mène** (plus sur celle du premier parti) : appui = influence × 0,5 + popularité × 0,5 (`listStanding`), rang de la 2e place à 15 % des sièges (`independentRank`, `independentReachPercent`), adversaire nommé encarté. **Sans parti, « Se déclarer candidat » fait conduire sa propre liste** face à cette liste divers, menée par l’adversaire nommé, un notable sans étiquette (`assignOpponent`). Mesure (300 mondes de départ, préparation 15, influence 15) : colistier sans parti élu ≈ 98 % → ≈ 51 à 77 % selon la popularité (20 à 80) et la commune, comparable à un petit parti ; tête de liste sans étiquette inchangée (≈ 60 % de siège à popularité 20, ≈ 99 % dès 40 ; mairie ≈ 13 % à 60). Choix du créateur : le notable est l’adversaire nommé ; forces et rangs provisoires.

**Négocier une meilleure place.** Carte de contexte du thème Parti (`party.negotiate_list_rank`), 15 points de temps et 100 € de budget politique (le déjeuner), une fois par trimestre, tant qu’une liste en campagne place le joueur au-delà de la 2e place et que les candidatures ne sont pas closes (la liste déposée, l’ordre ne bouge plus ; stat `player.listNegotiable`). Effet `negotiateListRank` sur la liste négociable dont le dépôt est le plus proche : le joueur regagne 25 % + appui × 50 % de l’écart à la 2e place (au moins une place, arrondi au supérieur ; `listNegotiation`). Issue contrastée de l’étape (B-24) : un heureux hasard multiplie les places gagnées par 2, un raté n’en fait gagner aucune ; le coût est payé dans tous les cas. Phrases d’issue propres à la carte (`outcomes` de l’action). Le journal note `listRank` (rang avant, après) ; la fiche de la candidature (fiche du scrutin) rappelle la date de dépôt et la carte.

**Investiture et place sur la liste (1er décembre 2026, demande de Ben).** Le joueur choisit toujours ce qu’il fait quand son parti ne le suit pas, au lieu d’une dissidence automatique :

- **Conduire sa liste sans l’appui du parti.** Encarté avec moins de 15 d’appui de l’appareil (`investitureMinApparatus`), « Conduire sa liste ou se présenter » ne crée plus de candidature : c’est une demande au parti (`InvestitureRequest`), tranchée en fin de trimestre sans tirage (appui suffisant à ce moment-là ou non ; aux législatives et sénatoriales, l’investiture nationale reste tirée). Refusée, l’événement « L’investiture vous échappe » propose au début du trimestre suivant : **se rattacher à la liste du parti** (colistier investi, au rang qu’une place demandée aurait donné, `partyListOffer` ; indisponible à un scrutin uninominal), **partir en dissidence** (tête de sa propre liste, sans étiquette ni moyens, appareil − 10) ou **s’incliner** (appareil + 4). Une seconde candidature en tête au même scrutin est ensuite refusée.
- **Place demandée sur la liste de son parti.** Une seule porte vers la tête : « Conduire sa liste ». Une place demandée est prise telle quelle, sans décision (l’événement « Votre place sur la liste » est retiré, B-32).
- **Bulletin de candidature.** La note de cabinet ouvre sur « Votre candidature » : rang en gros chiffre sur le bandeau à la couleur du parti (« Tête », « 7e sur 33 sièges »), tampon Investi / Dissident / Sans étiquette / Sans carte / À trancher / Non investi / Retiré, et une phrase. Le même bulletin figure dans la décision (place proposée, motifs du refus) et dans son résultat (`view/candidacy.ts`, `ListTicket.svelte`).

**Accès à la mairie et couleur de la commune (B-32, paquet N1 du 3 décembre 2026, règles 0.69.0).**

- **Couleur de la commune.** À la création, la commune tire sa couleur (`territory.commune.colours`) : bastion (PS, RPR ou PCF, 40 à 50 % localement, tenu depuis 20 à 34 ans), ville tenue (PS, RPR ou UDF, 30 à 38 %, 6 à 17 ans), percée du Front du Non (22 à 30 %, le maire est d’un autre parti) ou commune disputée. Le poids local de chaque parti (`leanings`, en % de sa part nationale) combine les penchants des traits de la commune (ouvrière, bourgeoise, rurale…) et un écart aléatoire de ± 30 % ; il suit ensuite les vagues nationales. Le maire sortant est un personnage nommé, de 48 à 64 ans ; les dernières municipales (1995) sont reconstituées, liste du maire en tête.
- **Municipales ancrées** (`localAnchor`) : les listes pèsent selon les parts locales (exposant 2), la liste du maire sortant reçoit son bonus de sortant, et la tête de liste du joueur pèse popularité × 10 % + préparation plafonnée × 8 % (au lieu du score de campagne national), aléa ± 3. Un colistier compte sa préparation au même taux.
- **Grand parti** : 16 % arrondis au national ou plus (soit plus de 15 %), statut figé à l’ouverture de la campagne (`Ballot.bigParties`, quatre trimestres avant le scrutin) et écrit sur la fiche du scrutin (« PS : grand parti (26 % au national) »). Un grand parti ne confie pas sa liste à un inconnu : la tête exige de siéger au conseil municipal ; sinon la demande est refusée et l’on se rattache à la liste (colistier, rang tiré sur toute la liste) ou l’on part en dissidence. Le maire sortant de son propre parti garde la tête, sauf s’il raccroche (d’office à 70 ans, sinon une chance sur 4, tiré à l’ouverture de la campagne et annoncé dans Ma commune). Petit parti : tête accessible avec l’appareil (15), place selon la part locale. Sans étiquette : sa propre liste, à ses frais, sans militants.
- **Succession en cours de mandat.** Hors des quatre trimestres qui entourent une municipale, le maire part avec 2,5 % de chances par trimestre (retraite, Sénat, décès). Le conseil élit le membre de la majorité le mieux placé : score du joueur = 30 × place sur la liste (de la tête au dernier élu) + appareil × 30 % + attitude du maire × 20 % + prétention affichée ; contre celui du premier adjoint, tiré entre 25 et 50. Gagnant, le joueur devient maire ; sinon un adjoint du parti du maire lui succède. La carte « Se poser en successeur » (thème Mandat, 10 de temps, 200 €, majorité municipale sous un maire en place) ajoute 8 de prétention, jusqu’à 24.
- **Siège au conseil municipal** : affiché « Élu(e) d’opposition au conseil municipal » ou « Élu(e) de la majorité municipale » selon le camp (en-tête, mandats, journal ; playtest 0.3.0). La phrase de couleur accorde le maire (« en patriarche » ou « en matriarche »).
- **Ma commune** montre la couleur en une phrase, le maire (nom, parti, depuis quand, âge, se représente ou non ; la phrase de couleur date la mairie du parti, `CommuneState.partySince`, conservée quand un maire cède la place à un successeur du même parti), la bande du dernier premier tour, le rapport de forces local face à la part nationale (chacun avec une phrase d’explication : la municipale creuse l’écart, le rapport de forces est une estimation, pas un scrutin ; playtest 0.3.0) et, pour un élu de la majorité, la prétention à la succession.
- **Taux mesurés** (`npm run municipal:odds`, 300 mondes de départ, municipales de 2001) : débutant colistier d’un grand parti, siège 48 % ; colistier d’un petit parti 30 % ; débutant tête de liste d’un petit parti 34 % (mairie 0 %) ; sans étiquette 25 % ; conseiller sortant bien préparé d’un grand parti, mairie 27 % (petit parti 9 %). Cibles du paquet N1 : ≈ 1/2, ≈ 1/3, mairie presque jamais, ≈ 1/3. Avant : 69 %, 75 %, 100 % (mairie 47 %), 100 % de mairie au sortant.

**Déménagement (B-35, paquet M9 du 3 décembre 2026, règles 0.72.0).**

- **Échelle.** Commune de départ (bourg, petite ville, ville moyenne) → grande ville de la région → arrondissement de Paris → Hôtel de Ville de Paris. Un échelon à la fois, et il faut être maire : « on ne brûle pas les étapes ». Les tailles de l’échelle (`town_size.city`, `town_size.paris_district`, `town_size.paris`) ne sont jamais tirées au départ (poids 0).
- **Quand.** Seulement aux municipales, de l’ouverture de la campagne (quatre trimestres avant) à la clôture des candidatures, une fois par scrutin. Ma commune montre alors, sous le rapport de forces, deux ou trois villes (une seule à l’échelon de l’Hôtel de Ville) ; hors fenêtre, une ligne dit quand elle s’ouvre.
- **Villes proposées** (`relocationOffers`, tirage seedé, le même pour la fiche et le moteur) : grandes villes de la région (jamais rurales) au nom tiré des fragments régionaux, ou arrondissements de Paris (« Paris 11e »). Chacune a sa couleur, son maire sortant nommé (se représente ou non) et le poids local du parti du joueur, comparé au national. Une carte prévient quand le maire, du parti du joueur, se représente : il garde la tête.
- **Carte « Viser une autre ville »** (thème Mandat, 20 de temps, 3 000 € personnels, carte ciblée) : le joueur vit dès lors dans la nouvelle ville ; territoire, commune, maire sortant et rival local changent aussitôt, et la municipale à venir s’y joue. Une candidature déjà déposée le suit, avec ses promesses ; l’adversaire est désigné de nouveau. Les mandats municipaux d’ici courent jusqu’au scrutin, puis prennent fin : perdre là-bas, c’est n’avoir plus aucun mandat local. Chaque mandat local garde le nom de sa ville (`MandateInstance.town`).
- **Prix du parachuté** (toute ville sauf l’Hôtel de Ville, où l’on vient de son arrondissement) : la moitié des militants reste sur place ; au premier scrutin de la nouvelle ville, pas de prime de sortant, popularité comptée à 80 % et « il ne connaît pas la ville » (− 4 à la tête de liste). La préparation d’une candidature qui suit est réduite de moitié. Notoriété nationale, parti et réseau suivent. Le même prix vaut aux scrutins nationaux qui suivent un changement de département (aux régionales, de région) ; les mandats nationaux vont à leur terme.
- **Dauphin.** Le premier adjoint de l’ancienne ville, du parti du joueur, est créé au déménagement. La carte « Adouber un dauphin » (10 de temps, 300 € de budget) lui donne la bénédiction du joueur (+ 10 de relation) ; au scrutin, il brigue l’ancienne mairie : chance de base 20 % + poids local du parti + 30 % de la popularité du joueur, bornée entre 10 et 85 %, donnée en mots seulement. Élu : + 15 de relation et 3 d’influence ; battu : − 10.
- **Ce que rapporte la mairie** (`territory.sizes`) : indemnités et budget × 2 (grande ville, arrondissement) ou × 4 (Paris) sur les mandats locaux, crédit de cabinet de 15 000 € par trimestre (45 000 € à Paris), stature nationale + 8, + 10 ou + 25, position de pouvoir pour les crises ; plus de concurrence (+ 4, + 8 à Paris) et plus de sièges (55, 40, 163).
- **Simulation** : les stratégies ambitieuse et mixte visent la ville où leur parti pèse le plus, puis adoubent leur dauphin. Sur 30 carrières mixtes, 25 déménagements, dont 9 gagnés, et un Hôtel de Ville ; sur 30 ambitieuses, 18 déménagements, dont 10 gagnés.

**Entre les deux tours.** Le joueur qualifié (10 % des suffrages au scrutin de liste, 12,5 % des inscrits à l’uninominal) ou fusionnable (5 % au scrutin de liste) décide dans l’événement bloquant « Entre les deux tours » : se maintenir, proposer une fusion, se désister. Les listes de l’ordinateur suivent leurs affinités (écart de positions ≤ 55) : un troisième se retire ou fusionne avec un allié mieux placé, une liste fusionnable rejoint l’allié qualifié le plus proche.

**Fusion proposée par le joueur (B-15, D-01).**

1. **Choix du partenaire** parmi les listes qualifiées, la plus forte d’abord. Chacune affiche sa **proximité** et ses **chances d’accepter** en mots (très probable, probable, incertaine, peu probable, très improbable, exclue), les facteurs observables et, avant le choix, l’**interdiction du parti**. Le pourcentage reste interne.
2. **Proximité** : écart moyen de positions entre l’étiquette du joueur et celle de la liste (0 à 200) ; alliée naturelle jusqu’à 25, compatible jusqu’à 55, contre-nature jusqu’à 90, impensable au-delà. Le **cordon** rend l’alliance impensable dans les deux sens ; une alliance impensable ne peut pas être proposée.
3. **Chance d’accepter** : 85 % (naturelle), 60 % (compatible) ou 25 % (contre-nature) ; ± 15 points selon le rapport des scores du premier tour (une liste qui apporte plus de voix est plus courtisée) ; ± 15 points selon l’attitude de la tête de la liste partenaire (adversaire nommé, sinon chef du parti) si le joueur la connaît ; − 15 points si le parti du joueur interdit l’alliance ; bornée entre 5 et 95 %. Réponse tirée une fois sur le PRNG de la partie.
4. **Une seule tentative.** Refusé, le joueur repart seul comme au premier tour : maintenu s’il est qualifié, sinon éliminé. Acceptée, la plus forte des deux listes mène, comme en V1.
5. **Veto du parti** : le parti du joueur adhérent interdit les alliances contre-nature. Passer outre coûte 15 points d’appui de l’appareil, que la liste accepte ou non.
6. **Fusion contre-nature acceptée** : 60 % des voix de la liste absorbée suivent au second tour (90 % sinon) et les militants perdent 10 points de soutien.

Côté moteur, la commande `chooseEvent` porte la liste sollicitée (`target`) ; le journal garde la tentative (`runoff.merge` : partenaire, proximité, interdiction, réponse). Chiffres dans `balance.json` (`elections.contests.merge`).

## Décisions provisoires à confirmer

- Tête de liste locale au même seuil d’appareil (15) que « Conduire sa liste » ; rattachement sans effet sur l’appareil. Décision déléguée, provisoire.
- B-32 : seuil de grand parti à 16 % arrondis, couleurs et leurs poids, maire qui raccroche (70 ans, 1 sur 4), départ en cours de mandat (2,5 % par trimestre), barème de succession et carte « Se poser en successeur » (8, plafond 24) ; maire sortant d’un petit parti trop rarement battu par son conseiller (9 %). Décision déléguée, provisoire, à valider au playtest.

- B-35 : seuls les maires déménagent, un échelon à la fois ; coût de la carte (20 de temps, 3 000 €) ; prix du parachuté (militants 50 %, popularité 80 %, − 4, préparation 50 %, pas de prime de sortant) ; chances du dauphin ; tailles, indemnités, cabinets et stature des grandes villes et de Paris ; une candidature déposée suit le joueur. Le dauphin ingrat qui deviendrait rival n’est pas encore incarné ; le rival national n’est pas remplacé au changement de département. Décision déléguée, provisoire, à valider au playtest.

- Seuils de proximité (25 / 55 / 90) et chances de base (85 / 60 / 25 %) : décision déléguée, provisoire, à équilibrer en B-17.
- « Position du parti » lue comme l’interdiction du parti du joueur (− 15 points), pas comme une stratégie nationale du parti partenaire. Décision déléguée, provisoire.
- Le veto porte sur les seules alliances contre-nature ; la sanction (appareil − 15) frappe la proposition même refusée. Décision déléguée, provisoire.
- Coût d’une fusion contre-nature : rétention 60 % et militants − 10 ; pas encore d’effet sur la presse ni sur la relation avec le parti partenaire. Décision déléguée, provisoire.
- Choix du partenaire dans la fenêtre de décision ; la carte de campagne de l’onglet Politique (« Listes adverses et règles du second tour ») viendra avec B-19.

- Place sur une liste : pire rang à 80 % des sièges espérés, négociation à 25 % + appui × 50 % de l’écart, 15 de temps et 100 € (pas d’influence : on en a trop peu en début de carrière, quand la place compte le plus) ; la carte renégocie une seule liste à la fois (la plus proche du dépôt) ; pas encore de monnaie d’échange (soutien, promesse) : l’influence pèse par l’appui pour l’instant. Décision déléguée, provisoire, à valider au B-18.

## Limites connues

- Pas de présidentielle jouable, ni de départementales, ni d’outre-mer (après la V1).
- Une seule tentative de fusion (D-01) ; plusieurs tentatives sont renvoyées après la beta.
- La simulation sollicite toujours la liste la plus proche ; elle ne mesure pas encore l’effet des fusions refusées.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-01 (fusions de listes) → B-15.
- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [x] Mise en œuvre, tests et fiche à jour pour D-01 (B-15)
