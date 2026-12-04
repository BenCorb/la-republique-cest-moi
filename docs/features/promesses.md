# Promesses de campagne

> Fiche de fonctionnalité — état au 29 novembre 2026 (B-16c). **Statut beta : en chantier (B-14 et B-16c faits, playtest en B-18).** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Engagements pris en campagne, suivis une fois élu : tenus, partiellement tenus ou abandonnés, rappelés par la presse et jugés par les groupes concernés.

## Références

- GDD : §7.5 (gouverner et tenir ses promesses)
- DESIGN : §4.6 ; [maquette de la coque](../maquettes/2026-11-28-coque-beta-v2.html) (onglet Politique, « Engagements »)
- Fiche de commande du contenu : [content/promesses.md](../content/promesses.md)
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 quinquies (promesses et gouvernement)
  - ARCHITECTURE §8.4 quatervicies (promesses contextualisées)

## Code

- Moteur (`src/lib/game/engine/`) : `promises.ts` (`campaignPromiseDraw`, `promiseIssue`, `resolvePromises`)
- Contenu (`src/lib/game/content/data/`) : `promises.json`, `data/events/promises.json`
- Projection (`src/lib/game/app/`, module `view/promises.ts`) : `PromisesView`, `PledgeView`, `PromiseOfferView`, `PromiseCampaignView`
- Interface (`src/lib/components/`) : `career/PromisesCard.svelte`
- Tests (`tests/`) : `unit/promises.test.ts`, `unit/promise-draw.test.ts`

## Règles en vigueur

**Catalogue.** Huit thèmes (fiscalité, sécurité, écologie, services publics, institutions, logement, emploi, transports), chacun avec une icône et ses « sujets du moment ». Une promesse type est une **déclinaison** d’un thème pour une seule élection (municipales, régionales, législatives, sénatoriales), avec un intitulé, une description (`{place}` : lieu du scrutin), un levier (mandats qui permettent de la tenir), un dilemme et des effets certains à l’annonce et à chaque issue. Chaque déclinaison a une **couleur** : un axe (économie, société, souveraineté) et un côté, ou `null` (consensuelle). Au plus trois déclinaisons par thème et par élection, de couleurs distinctes (validation). Catalogue actuel (B-16c) : 96 déclinaisons, trois par thème et par scrutin, les huit thèmes sur les quatre scrutins.

**Tirage à la déclaration (B-14, D-06).** Chaque campagne reçoit quatre engagements possibles :

1. **deux sujets du moment** : tirage pondéré parmi les thèmes déclinés pour l’élection ; poids de base 1, plus le poids du thème pour chaque trait de la commune du joueur et pour l’époque de la déclaration (par exemple écologie + 3 dans une ville universitaire, + 3 dans les années 2020) ;
2. **deux thèmes au hasard** parmi les autres ;
3. pour chaque thème, **une déclinaison à la couleur du parti** de la campagne (position du parti sur l’axe du même signe que la déclinaison, ou déclinaison consensuelle) ; avec 15 % de chance par thème, une déclinaison **à contre-emploi** si le thème en a une. Sans parti (candidature indépendante) : déclinaison au hasard, jamais signalée à contre-emploi.

Le tirage dérive de la graine, de la campagne (identifiant, élection, parti, trimestre de déclaration) et des traits de la commune, sans consommer le PRNG ni rien ajouter à l’état : il est identique pendant toute la campagne. Un engagement hors du tirage est refusé (« cet engagement n’a pas été tiré pour cette campagne »).

**Annonce.** Annoncer une promesse est une **démarche** (`campaign.pledge`, sans temps, B-05), au plus trois par campagne parmi les quatre tirées, une seule fois par promesse ouverte. L’annonce inscrit la promesse au registre, applique ses effets d’annonce et ajoute 3 points de préparation à la campagne. La campagne destinataire est toujours nommée (cible `campaign.N/promise.x`).

**Une fois élu.** Le scrutin gagné, la promesse passe « en cours » : échéance à 8 trimestres, dilemme bloquant entre 2 et 4 trimestres (tenir, transiger, renoncer ; plafonné par son événement). Le levier est vérifié parmi les mandats obtenus : sans lui, la promesse sera au mieux partiellement tenue. « Préparer une réforme » reste une **action** d’agenda qui la fait avancer. À l’échéance : tenue à 100 (sans compromis et avec le levier), partiellement tenue à 50, abandonnée en dessous.

**Combat d’opposition (playtest 0.3.0, décision du créateur du 4 décembre 2026).** Élu au conseil municipal dans l’opposition, sans la mairie, une promesse municipale devient au scrutin un combat (« Se battre pour … », note « élu de l’opposition : la promesse devient un combat », `PromiseRecord.fight`). Les cartes d’opposition la font avancer, sans cible, pour tous les combats en cours (question écrite + 10, tribune + 5, pétition + 15, contre-budget + 15). Elle peut être tenue à 100 sans le levier, avec des effets d’issue réduits de moitié (au moins 1 point, `pledgeOutcomeEffects`). Un élu de la majorité municipale sans la mairie garde la règle du levier (au mieux partiellement tenue) : décision déléguée, provisoire. Battu, la promesse reste « sans lendemain ».

**Rappels.** Pendant une campagne suivante, 25 % de chance par trimestre qu’une promesse tenue ou abandonnée soit rappelée (deux fois au plus par promesse, une fois par campagne) ; une promesse de même échelle passe d’abord, avec un événement plus mordant.

Tous les chiffres sont dans `promises.json` (`balance`, `balance.draw`) et restent provisoires.

## Décisions provisoires à confirmer

- Tirage fixe pour toute la campagne (D-06, délégué), dérivé sans état : un changement de parti pendant la campagne ne change pas le tirage (le parti retenu est celui de la déclaration). Décision déléguée, provisoire.
- Sujets du moment tirés des **traits de la commune** et de l’**époque** seulement, pas encore des événements ni de l’actualité du trimestre. Poids par thème dans `themes[].topical`. Décision déléguée, provisoire.
- Contre-emploi : 15 % par thème ; « à la couleur » = position du parti du même signe que la déclinaison, une position nulle comptant comme à la couleur. Décision déléguée, provisoire.
- Trois engagements au plus sur quatre tirés (maquette). Décision déléguée, provisoire.
- Les déclinaisons ajoutées par B-14 et B-16c (74 sur 96) réutilisent les quatre dilemmes génériques ; leurs effets suivent le barème de la [fiche de commande](../content/promesses.md#5-effets). Décision déléguée, provisoire, à équilibrer en B-17.

## Limites connues

- Les sujets du moment ne réagissent pas à l’actualité (plan social, scandale) : à voir après B-18.

## Chantier beta

- Décisions du [dépouillement B-02](../playtests/2026-11-28-b-02-reference.md#décisions-par-retour) : D-06 (promesses tirées, annonce en démarche) → B-14.
- [x] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées
- [x] Problèmes UX/UI relevés : toutes les promesses du scrutin proposées, toujours les mêmes (PT-B02-006)
- [x] Plan de consolidation annoncé au créateur (29 novembre 2026), décisions provisoires ci-dessus
- [x] Mise en œuvre, tests et fiche à jour (B-14) : tirage, couleurs, cartes d’engagement, `docs/content/promesses.md`
- [x] Déclinaisons complètes (B-16c)
- [ ] Playtest (B-18)
