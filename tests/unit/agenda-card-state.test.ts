/**
 * Carte d'agenda injouable toujours grisée (retour de Ben, 1er décembre 2026) :
 * une carte déjà au plan mais qu'on ne peut plus ajouter (temps épuisé) ne doit
 * pas rester vive avec un « + » actif.
 */
import { describe, expect, it } from 'vitest';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { createGame, type PlanStep } from '../../src/lib/game/engine/index.ts';
import { cardPlayable } from '../../src/lib/components/agenda/card-state.ts';

const content = loadContent();
const leaflets: PlanStep = { kind: 'action', id: 'activism.leaflets' };

function fieldCards(plan: readonly PlanStep[]) {
	const view = projectView(createGame({ seed: 'grise' }, content), plan, content);
	return view.agenda.themes.find((theme) => theme.id === 'field')!.cards;
}
const fieldCard = (plan: readonly PlanStep[], id: string) =>
	fieldCards(plan).find((card) => card.id === id)!;

describe('jouabilité des cartes d’agenda', () => {
	it('garde vive une carte ajoutable', () => {
		expect(cardPlayable(fieldCard([], 'activism.leaflets'))).toBe(true);
	});

	it('grise une carte déjà au plan quand le temps manque pour la rejouer', () => {
		// Tracts répétés jusqu'à épuiser le temps du trimestre (15 points chacun).
		const plan: PlanStep[] = [];
		while (fieldCard(plan, 'activism.leaflets').item.addable) plan.push(leaflets);
		const card = fieldCard(plan, 'activism.leaflets');
		expect(card.item.planned).toBeGreaterThan(0);
		expect(card.item.addable).toBe(false);
		expect(card.item.reason).toBeTruthy();
		expect(cardPlayable(card)).toBe(false);
	});

	it('suit l’ajout possible pour chaque carte simple, au plan ou non', () => {
		const plan: PlanStep[] = [];
		while (fieldCard(plan, 'activism.leaflets').item.addable) plan.push(leaflets);
		const simple = fieldCards(plan).filter((card) => !card.item.formats && !card.item.pocket);
		expect(simple.length).toBeGreaterThan(1);
		for (const card of simple)
			expect([card.id, cardPlayable(card)]).toEqual([card.id, card.item.addable]);
	});
});
