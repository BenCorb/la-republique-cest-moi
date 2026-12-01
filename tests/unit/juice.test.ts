import { describe, expect, it } from 'vitest';
import { DEAL, dealDelay, dealEnd, firstShowing } from '../../src/lib/components/common/motion.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import {
	commitTurn,
	createGame,
	transition,
	type GameState,
	type HistoryEntry
} from '../../src/lib/game/engine/index.ts';
import { fixtureContent } from '../fixtures/content.ts';

/** Juice (B-26) : données de la mise en scène de la note et réglages des durées. */

/** Un trimestre joué avec un plan, puis l'entrée du journal retouchée. */
function played(
	steps: readonly { kind: 'action'; id: string }[],
	patch: (entry: HistoryEntry) => HistoryEntry = (entry) => entry
): GameState {
	const base = createGame({ seed: 'juice' }, fixtureContent);
	const result = transition(base, commitTurn({ steps }), fixtureContent);
	if (!result.ok) throw new Error(result.error.message);
	return {
		...result.state,
		history: result.state.history.map((entry) =>
			entry.type === 'turn.resolved' ? patch(entry) : entry
		)
	};
}

describe('dépouillement du trimestre (B-26)', () => {
	it('retourne chaque activité jouée, dans l’ordre, avec ses variations réelles', () => {
		const state = played([
			{ kind: 'action', id: 'test.fixed' },
			{ kind: 'action', id: 'test.fixed' }
		]);
		const note = projectView(state, [], fixtureContent).quarterNote;
		expect(note?.played).toHaveLength(2);
		expect(note?.played[0]).toMatchObject({ label: 'Gain fixe', timeCost: 20, outcome: null });
		expect(note?.played[0]?.chips.some((chip) => chip.identity === 'influence')).toBe(true);
		// Une seule carte porte « Le coup du trimestre ».
		expect(note?.played.filter((card) => card.best)).toHaveLength(1);
	});

	it('marque l’issue contrastée de la carte avec le mot de son tampon', () => {
		const state = played([{ kind: 'action', id: 'test.fixed' }], (entry) => ({
			...entry,
			steps: entry.steps.map((step) => ({ ...step, outcome: 'flop' as const }))
		}));
		const card = projectView(state, [], fixtureContent).quarterNote?.played[0];
		expect(card).toMatchObject({ outcome: 'flop', outcomeLabel: 'Raté' });
	});

	it('n’a rien à retourner quand le plan était vide', () => {
		const note = projectView(played([]), [], fixtureContent).quarterNote;
		expect(note?.played).toEqual([]);
		expect(note?.milestone).toBeNull();
	});
});

describe('palier franchi (B-26)', () => {
	const activists = (tierBefore: string, tierAfter: string) => ({
		arrivals: 3,
		recruits: 0,
		departures: 0,
		total: 6,
		capacity: 15,
		tierBefore,
		tierAfter,
		duesCents: 0,
		upkeepCents: 0
	});

	it('tamponne la base militante qui monte d’un palier, jamais celle qui retombe', () => {
		const up = played([], (entry) => ({
			...entry,
			activists: activists('tier.isolated', 'tier.core')
		}));
		expect(projectView(up, [], fixtureContent).quarterNote?.milestone).toMatchObject({
			stamp: 'Noyau'
		});
		const down = played([], (entry) => ({
			...entry,
			activists: activists('tier.core', 'tier.isolated')
		}));
		expect(projectView(down, [], fixtureContent).quarterNote?.milestone).toBeNull();
	});

	it('préfère la tête du parti à la base militante', () => {
		const partyId = fixtureContent.parties[Object.keys(fixtureContent.parties)[0]!]!.id;
		const state = played([], (entry) => ({
			...entry,
			activists: activists('tier.isolated', 'tier.core'),
			deadlines: {
				mandates: [{ kind: 'partyRank', partyId, rank: 'leader', reason: 'congress_won' }],
				ballots: [],
				people: [],
				runoffs: [],
				investitures: [],
				campaigns: []
			}
		}));
		const milestone = projectView(state, [], fixtureContent).quarterNote?.milestone;
		expect(milestone?.stamp).toBe('Chef du parti');
		expect(milestone?.caption).toMatch(/^Palier franchi : /u);
	});
});

describe('durées de la mise en scène (B-26)', () => {
	it('tient la distribution dans son budget, quel que soit le nombre de cartes', () => {
		expect(dealDelay(0, 1)).toBe(0);
		expect(dealDelay(1, 3)).toBe(DEAL.stagger);
		expect(dealDelay(11, 12)).toBeLessThanOrEqual(DEAL.budget);
		expect(dealEnd(12)).toBeLessThanOrEqual(DEAL.budget + DEAL.flip);
		expect(dealEnd(0)).toBe(0);
	});

	it('ne met une note en scène qu’une fois dans la page', () => {
		expect(firstShowing('t7')).toBe(true);
		expect(firstShowing('t7')).toBe(false);
		expect(firstShowing('t8')).toBe(true);
	});
});
