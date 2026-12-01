# La République, c’est moi !

[![CI et GitHub Pages](https://github.com/BenCorb/la-republique-cest-moi/actions/workflows/ci-pages.yml/badge.svg)](https://github.com/BenCorb/la-republique-cest-moi/actions/workflows/ci-pages.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**Un jeu de carrière politique satirique, au tour par tour, dans une France alternative.** Vous avez
25 ans, quelques économies et beaucoup d’ambition. Premier trimestre 2000 : un trimestre à la fois,
le temps n’avance que lorsque vous le décidez, jusqu’à la retraite… ou la chute.

### [▶ Jouer dans le navigateur](https://bencorb.github.io/la-republique-cest-moi/)

![Le trimestre : l’agenda en cartes, le plan du trimestre et les ressources](docs/captures/03-trimestre.png)

> **Beta v2, version 0.2.3** ([notes de version](CHANGELOG.md)). Le jeu est jouable de bout en
> bout ; la beta consolide les règles et l’interface au fil des playtests. Pendant la beta, une
> mise à jour du jeu peut empêcher de reprendre une partie en cours
> ([décision 0002](docs/decisions/0002-sauvegardes-beta.md)).

## Le jeu

Vous incarnez un personnage qui tente de se faire une place dans la vie politique d’une France
fictive : briguer des mandats, servir ses convictions, s’enrichir, s’entourer, tenir ses
promesses… ou pas. Une carrière vise 60 à 90 minutes de jeu et se termine par un bilan : retraite
choisie, mort naturelle, épuisement ou condamnation.

- **Un trimestre par tour.** Vous composez votre plan avec 100 points de temps, en piochant dans
  un agenda de cartes par thème (terrain, parti, médias, mandat, réseau et argent, vie perso,
  équipe). Les effets sont incertains : votre équipe les lit en fourchettes, plus ou moins
  précises selon sa compétence.
- **Des décisions qui coûtent.** Événements, dilemmes et affaires judiciaires s’invitent entre
  deux trimestres ; chaque choix a un prix, aucune jauge ne vous dit ce qui est « bien ».
- **Six onglets.** Trimestre (agenda et plan), Politique (scrutins, promesses, mandats, parti,
  médias), Vie privée (emploi, patrimoine, santé, justice), Mon réseau (équipe, organisation,
  relations), La France (partis, contexte national, institutions, presse) et Journal.
- **Rejouable.** Origine sociale, région et terrain d’engagement changent la partie. Chaque
  carrière est déterminée par sa _seed_ et vos choix : ajoutez `?seed=texte` à l’adresse pour
  rejouer ou partager la même partie.

Tout se passe dans le navigateur : pas de compte, pas de serveur, pas d’IA en cours de partie. La
partie est sauvegardée automatiquement et s’exporte en fichier JSON. Le jeu est conçu pour un écran
d’ordinateur.

## Captures

|                                                     |                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------ |
| ![Accueil](docs/captures/01-accueil.png)            | ![Fiche d’une carte de l’agenda](docs/captures/04-fiche-carte.png) |
| Accueil                                             | Fiche d’une carte : effets en fourchettes, lecture de l’entourage  |
| ![Une décision](docs/captures/05-decision.png)      | ![Note de cabinet](docs/captures/12-note-de-cabinet.png)           |
| Une décision à trancher                             | La note de cabinet qui raconte le trimestre écoulé                 |
| ![Onglet Politique](docs/captures/06-politique.png) | ![Onglet Vie privée](docs/captures/07-vie-privee.png)              |
| Politique : scrutins, mandats, parti                | Vie privée : emploi, patrimoine, santé                             |
| ![Onglet Mon réseau](docs/captures/08-reseau.png)   | ![Onglet La France](docs/captures/09-france.png)                   |
| Mon réseau : équipe et organisation                 | La France : partis, contexte national, presse                      |
| ![Journal](docs/captures/10-journal.png)            | ![Bilan de carrière](docs/captures/11-bilan.png)                   |
| Journal, trimestre par trimestre                    | Le bilan de fin de carrière                                        |

Captures de la version 0.2.1 à 1 440 × 900 ; la création du personnage est dans
[docs/captures/02-creation.png](docs/captures/02-creation.png).

## Développer

### Prérequis

- **Node.js 26** (version exacte dans [`.nvmrc`](.nvmrc) ; avec nvm : `nvm use`) et **npm 11**.
  `engine-strict` refuse une autre version majeure.

### Installer et lancer

```bash
npm ci
npm run dev            # http://localhost:5173
```

### Commandes

| Commande                   | Rôle                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run verify`           | Tout ce que la CI vérifie : check, lint, content:validate, test, build                            |
| `npm run test:e2e`         | Tests navigateur (Playwright) sur le build statique ; une fois avant : `npm run test:e2e:install` |
| `npm run check`            | Diagnostics TypeScript et Svelte (avertissements bloquants)                                       |
| `npm run lint`             | Prettier puis ESLint ; `npm run format` reformate                                                 |
| `npm run test`             | Tests unitaires et de scénarios (Vitest)                                                          |
| `npm run content:validate` | Valide les catalogues JSON du jeu                                                                 |
| `npm run content:report`   | Rapport de contenu (rendement par point de temps, volumes)                                        |
| `npm run simulate`         | Simule des carrières par lots (rapport JSON ou CSV)                                               |
| `npm run benchmark`        | Mesure projection et sauvegarde sur une carrière longue                                           |
| `npm run build`            | Site statique prérendu dans `build/`                                                              |
| `npm run serve:static`     | Sert `build/` comme un hébergement statique (port 4174)                                           |

Exemple de simulation reproductible :

```bash
npm run simulate -- --runs 100 --seed 42 --strategy all --max-turns 400 --format json --output rapport.json
```

### Technique

SvelteKit en site statique, TypeScript strict, Tailwind CSS et Lucide. Le moteur
(`src/lib/game/engine/`) est du TypeScript pur, déterministe (aléatoire seedé, aucune horloge),
indépendant de Svelte et du navigateur : la simulation par lots et les tests utilisent les mêmes
transitions que le jeu. Le contenu (actions, événements, presse, promesses…) est déclaratif, en
JSON validé par des schémas Zod.

```text
src/lib/game/engine/       moteur pur : état, tour, règles
src/lib/game/content/      schémas et catalogues JSON (data/)
src/lib/game/persistence/  sauvegarde versionnée, import et export
src/lib/game/app/          projection de l'interface (PlayerView) et contrôleur
src/lib/components/        composants Svelte : coque, onglets, agenda, fenêtres
scripts/                   validation de contenu, simulation, benchmark, serveur statique
tests/                     unitaires, scénarios, e2e
docs/                      conception, architecture, feuille de route, fiches, décisions
```

### Déploiement

Le site est publié sur GitHub Pages par le workflow
[`ci-pages.yml`](.github/workflows/ci-pages.yml) : la CI tourne à chaque push et pull request ; la
publication est manuelle (Actions → « CI et GitHub Pages » → « Run workflow » sur `main`, case
« deploy »). Le chemin de base vient de la variable `BASE_PATH` (vide par défaut) ; pour tester en
sous-répertoire :

```bash
BASE_PATH=/la-republique-cest-moi npm run build && BASE_PATH=/la-republique-cest-moi npm run serve:static
```

## Documentation

| Document                                     | Rôle                                                  |
| -------------------------------------------- | ----------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                       | Règles de contribution (humains, Codex, Claude Code)  |
| [docs/ROADMAP.md](docs/ROADMAP.md)           | Feuille de route de la beta, état d’avancement        |
| [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)   | Référence fonctionnelle (règles du jeu)               |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Contrats techniques : état, ordre du tour, sauvegarde |
| [docs/DESIGN.md](docs/DESIGN.md)             | Direction artistique et interface                     |
| [docs/features/](docs/features/README.md)    | Une fiche par système de jeu                          |
| [docs/decisions/](docs/decisions/README.md)  | Décisions transversales                               |
| [docs/content/](docs/content/README.md)      | Guide d’écriture du contenu (ton, satire, formats)    |

Pour contribuer : une branche et une pull request par chantier, commits au format
[Conventional Commits](https://www.conventionalcommits.org/fr/) en français, `npm run verify` vert
avant la revue. Le détail est dans [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE) : code et contenus du jeu. Toute ressemblance avec des personnes ou des partis
existants serait fortuite : la France du jeu, ses partis, ses médias et ses personnages sont
fictifs. La police Zilla Slab est distribuée sous licence SIL Open Font License.
