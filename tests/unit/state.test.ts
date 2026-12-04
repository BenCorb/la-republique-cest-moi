import { describe, expect, it } from 'vitest';
import {
	ageAt,
	checkInvariants,
	createGame,
	formatTurn,
	type GameState
} from '../../src/lib/game/engine/index.ts';
import { fixtureContent } from '../fixtures/content.ts';

describe('création de partie', () => {
	const game = createGame({ seed: 'création' }, fixtureContent);

	it('démarre au T1 2000 en phase de planification', () => {
		expect(game.turn).toBe(0);
		expect(formatTurn(game.turn)).toBe('T1 2000');
		expect(game.phase).toBe('planning');
		expect(game.history).toEqual([]);
		expect(game.end).toBeNull();
	});

	it('incarne un personnage de 30 ans, né au T1 1970 (B-22)', () => {
		expect(ageAt(game.player.birthTurn, game.turn)).toBe(30);
		expect(formatTurn(game.player.birthTurn)).toBe('T1 1970');
	});

	it('initialise le générateur depuis la seed fournie', () => {
		expect(game.rng.seed).toBe('création');
		expect(createGame({ seed: 'création' }, fixtureContent)).toEqual(game);
		expect(createGame({ seed: 'autre' }, fixtureContent).rng.state).not.toBe(game.rng.state);
	});

	it('refuse une seed invalide', () => {
		expect(() => createGame({ seed: '' }, fixtureContent)).toThrow(RangeError);
	});

	it('démarre avec les ressources de l’équilibrage, budgets séparés', () => {
		expect(game.resources).toEqual(fixtureContent.balance.startingResources);
		expect(game.resources).not.toBe(fixtureContent.balance.startingResources);
	});

	it('respecte les invariants', () => {
		expect(checkInvariants(game)).toEqual([]);
	});

	it('se sérialise en JSON sans perte', () => {
		const restored = JSON.parse(JSON.stringify(game)) as GameState;
		expect(restored).toStrictEqual(game);
	});
});

describe('contrôle des invariants', () => {
	const game = createGame({ seed: 'invariants' }, fixtureContent);

	it.each<[string, GameState, string]>([
		['tour négatif', { ...game, turn: -1 }, 'tour invalide'],
		['tour non entier', { ...game, turn: 0.5 }, 'tour invalide'],
		[
			'état aléatoire hors 32 bits',
			{ ...game, rng: { ...game.rng, state: 2 ** 32 } },
			'état aléatoire'
		],
		['journal manquant', { ...game, turn: 2 }, 'journal incohérent'],
		[
			'journal hors séquence',
			{
				...game,
				turn: 2,
				history: [
					{
						type: 'turn.resolved',
						turn: 1,
						steps: [],
						economy: {
							lifestyle: {
								lifestyleId: 'lifestyle.test_modest',
								costCents: 0,
								unpaid: false,
								livedId: 'lifestyle.test_modest',
								paidCents: 0
							},
							producers: [],
							changes: []
						},
						mandates: { changes: [], stress: 0 },
						staff: null,
						family: null,
						wellbeing: { contributions: [], deathCause: null },
						characters: null,
						world: null,
						supports: null,
						deadlines: null,
						exposure: null,
						justice: null,
						wealth: null,
						promises: null,
						press: null,
						institutions: null,
						activists: null,
						finance: {
							partyId: null,
							grantCents: 0,
							rebateCents: 0,
							loans: [],
							refunds: [],
							seized: []
						},
						employment: null,
						snapshot: {
							influence: 0,
							politicalBudgetCents: 0,
							personalCashCents: 0,
							popularity: 0,
							health: 100,
							stress: 0,
							exposure: 0,
							activists: 0
						},
						supportSnapshot: {},
						events: []
					},
					{
						type: 'turn.resolved',
						turn: 0,
						steps: [],
						economy: {
							lifestyle: {
								lifestyleId: 'lifestyle.test_modest',
								costCents: 0,
								unpaid: false,
								livedId: 'lifestyle.test_modest',
								paidCents: 0
							},
							producers: [],
							changes: []
						},
						mandates: { changes: [], stress: 0 },
						staff: null,
						family: null,
						wellbeing: { contributions: [], deathCause: null },
						characters: null,
						world: null,
						supports: null,
						deadlines: null,
						exposure: null,
						justice: null,
						wealth: null,
						promises: null,
						press: null,
						institutions: null,
						activists: null,
						finance: {
							partyId: null,
							grantCents: 0,
							rebateCents: 0,
							loans: [],
							refunds: [],
							seized: []
						},
						employment: null,
						snapshot: {
							influence: 0,
							politicalBudgetCents: 0,
							personalCashCents: 0,
							popularity: 0,
							health: 100,
							stress: 0,
							exposure: 0,
							activists: 0
						},
						supportSnapshot: {},
						events: []
					}
				]
			},
			'hors séquence'
		],
		[
			'fin sans phase terminale',
			{ ...game, end: { turn: 0, reason: 'death', cause: 'natural_causes' } },
			'fin'
		],
		['phase terminale sans fin', { ...game, phase: 'ended' }, 'fin'],
		[
			'ressource négative',
			{ ...game, resources: { ...game.resources, influence: -1 } },
			'ressource invalide'
		],
		[
			'ressource non entière',
			{ ...game, resources: { ...game.resources, personalCashCents: 0.5 } },
			'ressource invalide'
		],
		['naissance future', { ...game, player: { ...game.player, birthTurn: 1 } }, 'naissance']
	])('détecte : %s', (_label, state, fragment) => {
		expect(checkInvariants(state).join('\n')).toContain(fragment);
	});
});
