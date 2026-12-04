# Médias et presse

> Fiche de fonctionnalité — état au tag `v1.0.0`. **Statut beta : à auditer.** Modèle et mode d’emploi : [README](README.md).

## Rôle dans le jeu

Cinq médias fictifs et la presse régionale : fil d’actualité fondé sur les faits révélés, relations, interviews, rachat d’un média local, exposition médiatique.

## Références

- GDD : §9.1 (presse et communication)
- DESIGN : §4.6
- Historique ([archive V1](../archive/v1/), à ne lire que pour le pourquoi d’une règle) :
  - ARCHITECTURE §8.4 sexies (médias et relations)
  - ARCHITECTURE §8.4 vicies (presse régionale)
  - ARCHITECTURE §8.4 quaterdecies (mémoire de presse, anti-répétition des titres)

## Code

- Moteur (`src/lib/game/engine/`) : `press.ts`
- Contenu (`src/lib/game/content/data/`) : `media.json`, `data/events/press.json`, `data/events/media.json`
- Projection (`src/lib/game/app/`, module `view/media.ts`) : `MediaView`, `MediaOutletView`, `MediaActionView`, `PressItemView`
- Interface (`src/lib/components/`) : `career/MediaBoard.svelte`, `news/NewsPanel.svelte`, `shell/PressTicker.svelte`, `shell/press-rotation.ts`
- Tests (`tests/`) : `unit/press.test.ts`, `unit/regional-press.test.ts`, `unit/press-rotation.test.ts`

## État V1

- Titres tirés sans remise, délai thématique, plafond par scène ordinaire ; titre de presse dans l’en-tête.
- B-16a : 265 titres (115 ajoutés) ; chaque réserve publiable (sujet × tonalité × précision × famille de média) compte au moins quatre titres en début de partie, vérifié par `tests/unit/repetition.test.ts` (seuil délégué, provisoire). Simulation de 40 carrières (`--seed b16a --strategy all`) : part des titres repris dans une même carrière de 67 % à 52 % pour l’ambiance, de 68 % à 56 % pour les entretiens, de 49 % à 39 % pour les promesses ; reprises par carrière, médiane de 91 à 77.
- B-40 : 360 titres (95 ajoutés : entretiens, élections gagnées et perdues, promesses, justice, train de vie, propriété des médias, ambiance), sans référence à l’âge ou à l’ancienneté pour rester justes à tout moment de la carrière.

## Règles en vigueur

_À condenser lors de l’audit : les règles et chiffres actuels, tirés du code et des sections d’archive ci-dessus, de façon à ne plus avoir besoin de l’archive._

- **Scandales offensifs (B-34)** : la fuite d’un dossier et l’affaire inventée contre un rival font leur titre (« headline » des dossiers et des affaires de `rivals.json`) dans la note de cabinet et le journal ; règles dans la fiche [justice](justice.md#scandales-offensifs-b-34).

## Décisions provisoires à confirmer

_À relever lors de l’audit (les « décisions déléguées, provisoires » des sections d’archive)._

## Limites connues

- Les scandales offensifs (B-34) n’ont pas d’article propre au fil de presse : leur titre passe par la note et le journal ; seule la révélation de la dénonciation calomnieuse est couverte, comme toute affaire du joueur.

- Un seul média par région (plusieurs : après la V1).
- Titres de rachat « Rachat de {subject} » : le moteur élide « de » devant une voyelle mais ne contracte pas « de Le » (« Rachat de Le Courrier du Bocage ») ; à corriger dans `articleTitle` (`app/view/shared.ts`) lors de la consolidation de la fiche.
- Ambiance et entretiens restent les réserves les plus reprises (une nouvelle d’ambiance par trimestre) : à nourrir dans les prochaines vagues.

## Chantier beta

- [ ] Audit : règles en vigueur condensées ci-dessus, décisions provisoires listées, partie jouée sur ce système
- [ ] Problèmes UX/UI relevés (captures, retours de playtest)
- [ ] Plan de consolidation validé par le créateur
- [ ] Mise en œuvre, tests et fiche à jour
