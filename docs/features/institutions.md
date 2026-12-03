# Institutions modifiables

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Quatre paramètres réformables (cumul, indépendance de la justice, transparence, liberté de la presse), votés puis appliqués au 1er janvier à tous les acteurs.

**Parlement (B-37, décisions du créateur du 3 décembre 2026)** : l’Assemblée nationale vit : des textes y sont votés, la majorité peut se fissurer, l’opposition dépose des motions de censure, le président dissout. Le député vote ; le Premier ministre engage sa responsabilité (49.3), pose la question de confiance, demande la dissolution. Règles ci-dessous ; Matignon dans [partis-gouvernement-monde](partis-gouvernement-monde.md).

**Mode de scrutin retiré (B-31, décision du créateur du 3 décembre 2026).** L’institution « Mode de scrutin » ne changeait que trois coefficients du score du joueur (poids de la popularité, du parti, prime du sortant), sans effet sur la répartition des sièges : un faux levier. Elle est retirée avec l’événement « La bataille des places » qui en dépendait. Une proportionnelle réaliste (dose sur listes nationales, ou modèle 1986 par département, avec rang négocié sur la liste) est reportée avec les coalitions. La promesse « Faire voter la proportionnelle aux législatives » reste une promesse de campagne sans effet institutionnel.

## Références

- GDD : §10.2 (institutions modifiables)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 septies (institutions modifiables)

## Code

- Moteur (`src/lib/game/engine/`) : `reforms.ts` ; Parlement : `parliament.ts` (B-37)
- Contenu (`src/lib/game/content/data/`) : `institutions.json`, `data/events/institutions.json` ; Parlement : `world.json` (`bills`), `balance.json` (`parliament`), `events/parliament.json`, cartes `matignon.article_49_3`, `matignon.confidence`, `matignon.dissolve`, `mandate.deputy_censure`, `mandate.deputy_whip` dans `actions.json`
- Projection (`src/lib/game/app/`, modules `view/world.ts`, `view/parliament.ts`) : `InstitutionsView`, `InstitutionParameterView`, `ReformOptionView` ; `ParliamentView` (B-37)
- Interface (`src/lib/components/`) : `world/InstitutionsCard.svelte` ; `career/ParliamentBoard.svelte` (section « L’Assemblée » des onglets Le Parlement et Le Gouvernement)
- Tests (`tests/`) : `unit/reforms.test.ts`, `unit/parliament.test.ts`

## État V1

- Réformes non rétroactives, aussi proposées par le gouvernement.

## Règles en vigueur

_Institutions modifiables : à condenser lors de l’audit, tirées du code et des sections d’archive ci-dessus._

- **Parlement (B-37, `engine/parliament.ts`, `balance.parliament`)** : 577 sièges, majorité absolue à 289. L’état (`world.parliament`) tient la cohésion de la majorité (0 à 100, bornée de 5 à 95), le texte en discussion, la motion de censure, la question de confiance, la dissolution, les huit derniers scrutins et les passages à Matignon. Résolu à la frontière du trimestre (étape 5 bis-00, avant le gouvernement), sans avancer le PRNG de la partie (aléa dérivé de la graine).
  - **cohésion** : 60 au départ, 65 après des législatives, 50 après une chute ; revient chaque trimestre de 20 % de l’écart vers sa cible = 50 + 40 % de (stabilité − 50) + l’avance du parti au pouvoir sur le premier opposant (intentions de vote) ; + 4 après une censure surmontée, − 4 après un texte rejeté, − 8 après un 49.3, + 8 après une confiance obtenue ; cartes du Premier ministre (remaniement + 6, déjeuner de la majorité + 3, discours de politique générale + 5, arbitrage + 1) et du député de la majorité (« Battre le rappel dans la majorité », + 2) ;
  - **textes** : onze textes au catalogue (`world.json`, `bills`), tirés sans remise ; un texte inscrit tous les trois trimestres, voté le trimestre suivant son inscription. Voix pour = 289 + (cohésion − 35) × 2 − 6 × divisivité (0 à 5) ± 14 d’aléa ; adopté, il change l’économie, le climat social ou la stabilité ; rejeté : stabilité − 3, parti au pouvoir − 1. Un gouvernement qui n’est pas celui du joueur passe en force une fois sur deux après un rejet (49.3, censure au trimestre suivant) ;
  - **vote du député** (décision au début du trimestre du vote) : dans la majorité, voter, monnayer sa voix (8 000 € de budget), s’abstenir ou frondeur ; dans l’opposition, contre, obstruction (vote reculé d’un trimestre, une fois), abstention ou main tendue. Sa voix pèse 1 + influence / 15 (au plus 10) : elle peut faire basculer un vote serré (« votre voix a compté ») ;
  - **motion de censure** : déposée par l’opposition (30 % par trimestre quand la cohésion passe sous 40), après un 49.3, ou par le député d’opposition (carte « Déposer une motion de censure », cohésion ≤ 50, 4 d’influence). Voix pour = 289 − (cohésion − 33) × 3 ± 14, moins la défense du Premier ministre (discours 10, concessions 22, menace 15) ; le député vote (fidèle ou censeur ; dans l’opposition, censure ou esprit de responsabilité) ;
  - **chute** : censure votée ou confiance refusée. Les fonctions gouvernementales prennent fin (« gouvernement renversé »), stabilité − 8, puis dissolution (30 %, 100 % si le Premier ministre a menacé) avec législatives anticipées deux trimestres plus tard, ou nouveau gouvernement formé au même trimestre ; le Premier ministre renversé n’en fait pas partie ;
  - **dissolution demandée** par le Premier ministre : législatives anticipées deux trimestres plus tard ; l’Assemblée ne siège plus d’ici là ; si son parti les gagne, il reste à Matignon ;
  - **question de confiance** : votée à la fin du trimestre comme un texte sans divisivité ; obtenue, stabilité + 3 ; une fois tous les huit trimestres ;
  - **anciens événements retirés** : « Motion de censure » et « Dissolution » tirés au hasard (`national.censure_motion`, `national.dissolution`) ; l’Assemblée simulée les remplace ;
  - **interface** : section « L’Assemblée » des onglets Le Parlement et Le Gouvernement : hémicycle de couloir (fidèles, hésitants, opposition ; décompte sans l’aléa du scrutin), majorité et cohésion en mots, cartes du texte en discussion (fiche : ce qu’il change, ce qu’en pensent vos soutiens), de la motion de censure, de la confiance, de la dissolution, des derniers scrutins et des passages à Matignon ; journal : textes inscrits, scrutins, motions, chutes.

## Décisions provisoires à confirmer

- Parlement (B-37, décision déléguée, provisoire, à valider au playtest) : tous les chiffres ci-dessus ; cohésion unique de la majorité (pas de groupes ni de coalitions, reportées) ; hémicycle dessiné opposition à gauche et majorité à droite quelle que soit sa couleur ; liste et textes des onze projets de loi ; le Premier ministre ne vote pas (il se défend). Effet sur la durée : voir [partis-gouvernement-monde](partis-gouvernement-monde.md#décisions-provisoires-à-confirmer).

## Limites connues

_Aucune relevée à la V1._

## Chantier beta

- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
