import { describe, expect, it } from 'vitest';
import type { ActionDefinition, Content, Effect } from '../../src/lib/game/content/types.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	actionLevers,
	checkInvariants,
	commitTurn,
	createGame,
	drawOutcome,
	fieldworkEffects,
	forecastAction,
	forecastReaders,
	leverContext,
	leveredAction,
	leverLevels,
	outcomePreparation,
	outcomeValue,
	supportClimbPercent,
	transition,
	worstValue,
	type GameState,
	type LeverContext,
	type StepRecord
} from '../../src/lib/game/engine/index.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { journalOfQuarter } from '../../src/lib/game/app/view/journal.ts';
import { outcomeSentence } from '../../src/lib/game/app/view/levers.ts';
import { fixtureContent } from '../fixtures/content.ts';

/** Leviers de progression et issues contrastées (B-24). */

const real = loadContent();

const context = (levels: Partial<LeverContext['levels']>, campaigning = false): LeverContext => ({
	levels: { activists: 0, influence: 0, rank: 0, media: 0, ...levels },
	campaigning
});

const effectsOf = (id: string, lever: LeverContext, content: Content = real): readonly Effect[] =>
	leveredAction(content.actions[id]!, lever, content).effects;

describe('leviers du catalogue réel', () => {
	it('laisse les gains inchangés au niveau 0', () => {
		const leaflets = real.actions['activism.leaflets']!;
		expect(leveredAction(leaflets, context({}), real)).toBe(leaflets);
	});

	it('multiplie le Terrain par la base militante, jauges plafonnées à ×2', () => {
		// Niveau 3 (section implantée) : ×4 sur l'influence, ×2 au plus sur les soutiens.
		expect(effectsOf('activism.leaflets', context({ activists: 3, rank: 5 }))).toEqual([
			{ op: 'addResourceRandom', resource: 'influence', min: 4, max: 12 },
			{ op: 'addSupport', group: 'support.working_class', value: 2 }
		]);
	});

	it('fait préparer la campagne par les cartes Terrain pendant une candidature', () => {
		const leaflets = effectsOf('activism.leaflets', context({ activists: 1 }, true));
		// 15 points de temps : un point de préparation, ×1,5 arrondi.
		expect(leaflets).toContainEqual({ op: 'prepareCampaign', value: 2 });
		expect(effectsOf('activism.leaflets', context({ activists: 1 }, false))).not.toContainEqual(
			expect.objectContaining({ op: 'prepareCampaign' })
		);
		// Le porte-à-porte prépare déjà : pas de point de plus, seulement le levier.
		const canvass = effectsOf('campaign.canvass', context({ activists: 2 }, true));
		expect(canvass.filter((effect) => effect.op === 'prepareCampaign')).toEqual([
			{ op: 'prepareCampaign', value: 6 }
		]);
		// Ni le bonus de palier militant (P3-19) : une seule préparation, même au plus haut palier.
		expect(fieldworkEffects(real.actions['campaign.canvass']!, 2_000, real)).toEqual([]);
	});

	it('multiplie les Médias par l’influence, sauf l’influence, qui suit le rang', () => {
		// Influence ← rang (niveau 2, ×2,5) ; argent et exposition ← influence (niveau 4, ×7 ; ×2 pour la jauge).
		expect(effectsOf('media.program_book', context({ influence: 4, rank: 2 }))).toEqual([
			{ op: 'addResource', resource: 'influence', value: 13 },
			{ op: 'addResourceRandom', resource: 'personalCashCents', min: 140_000, max: 1_050_000 },
			{ op: 'addStat', stat: 'player.exposure', value: 4 },
			{ op: 'addStat', stat: 'player.stress', value: 2 }
		]);
	});

	it('fait suivre aux pertes le même levier que les gains', () => {
		const tvShow = effectsOf('media.tv_show', context({ influence: 1, rank: 3 }));
		expect(tvShow).toContainEqual({
			op: 'addResourceRandom',
			resource: 'influence',
			min: -8,
			max: 16
		});
		const estate = effectsOf('media.estate_feature', context({ influence: 2 }));
		expect(estate).toContainEqual({ op: 'addSupport', group: 'support.working_class', value: -2 });
	});

	it('ne touche ni aux démarches, ni au stress, ni aux coûts', () => {
		const procedures = real.actionIds
			.map((id) => real.actions[id]!)
			.filter((action) => action.procedure === true);
		expect(procedures.length).toBeGreaterThan(0);
		for (const action of procedures) {
			expect(
				leveredAction(action, context({ activists: 5, influence: 5, rank: 5, media: 5 }), real)
			).toBe(action);
		}
		const top = context({ activists: 5, influence: 5, rank: 5, media: 5 });
		for (const id of real.actionIds) {
			const action = real.actions[id]!;
			const levered = leveredAction(action, top, real);
			expect(levered.costs).toBe(action.costs);
			action.effects.forEach((effect, index) => {
				if (effect.op === 'addStat' && effect.stat !== 'player.exposure') {
					expect(levered.effects[index]).toEqual(effect);
				}
			});
		}
	});

	it('décrit le levier de chaque grandeur', () => {
		const levers = actionLevers(
			real.actions['media.program_book']!,
			context({ influence: 4, rank: 2 }),
			real
		);
		expect(levers).toEqual([
			{ quantity: 'influence', source: 'rank', level: 2, percent: 250 },
			{ quantity: 'personalCash', source: 'influence', level: 4, percent: 700 },
			{ quantity: 'exposure', source: 'influence', level: 4, percent: 200 }
		]);
	});

	it('lit les niveaux sur l’état : rang du plus haut mandat ou place au parti', () => {
		const state = createGame({ seed: 'leviers-niveaux' }, real);
		expect(leverContext(state, real).levels).toEqual({
			activists: 0,
			influence: 0,
			rank: 0,
			media: 0
		});
		const levels = leverLevels(
			{
				player: {
					...state.player,
					activists: 120,
					partyCareer: {
						rank: 'cadre',
						rankSince: state.turn,
						nextCongressTurn: state.turn + 4,
						bid: null,
						retryTurn: null,
						currents: { unity: 35, apparatus: 45, rupture: 20 },
						current: null,
						congressMove: null
					}
				},
				influence: 420,
				mandates: [],
				world: state.world
			},
			real
		);
		expect(levels).toMatchObject({ activists: 3, influence: 3, rank: 2 });
	});
});

describe('rendements décroissants des soutiens (B-28)', () => {
	const climbing = (
		climb: Record<string, number>,
		levels: Partial<LeverContext['levels']> = {}
	) => ({
		...context(levels),
		climb
	});

	it('freine les gains d’un groupe électoral déjà acquis, levier compris', () => {
		// Base militante niveau 3 : soutiens ×2 ; classes populaires à 35 % : ×0,7 au total.
		expect(
			effectsOf(
				'activism.public_meeting',
				climbing({ 'support.working_class': 35 }, { activists: 3 })
			)
		).toEqual(
			expect.arrayContaining([
				{ op: 'addSupport', group: 'support.working_class', value: 1 },
				{ op: 'addSupport', group: 'support.middle_class', value: 2 }
			])
		);
		// Sans levier, un point à 15 % ne compte plus.
		expect(
			effectsOf('activism.leaflets', climbing({ 'support.working_class': 15 }))
		).toContainEqual({ op: 'addSupport', group: 'support.working_class', value: 0 });
	});

	it('laisse les pertes au seul levier', () => {
		const estate = effectsOf(
			'media.estate_feature',
			climbing({ 'support.working_class': 15 }, { influence: 2 })
		);
		expect(estate).toContainEqual({ op: 'addSupport', group: 'support.working_class', value: -2 });
	});

	it('lit le niveau de chaque groupe électoral au début du trimestre', () => {
		const state = createGame({ seed: 'leviers-paliers' }, real);
		expect(supportClimbPercent('support.working_class', 19, real)).toBe(100);
		expect(supportClimbPercent('support.working_class', 20, real)).toBe(75);
		expect(supportClimbPercent('support.working_class', 90, real)).toBe(15);
		// Les appuis d'influence (militants, appareil) ne sont pas freinés.
		expect(supportClimbPercent('support.apparatus', 90, real)).toBe(100);
		const strong = {
			...state,
			player: {
				...state.player,
				supports: { ...state.player.supports, 'support.working_class': 55, 'support.apparatus': 70 }
			}
		};
		expect(leverContext(strong, real).climb).toMatchObject({ 'support.working_class': 35 });
		expect(leverContext(strong, real).climb).not.toHaveProperty('support.apparatus');
	});
});

describe('issues contrastées', () => {
	const readers = forecastReaders([], {}, real);
	const leaflets = forecastAction(real.actions['activism.leaflets']!, readers, real);
	const influence = leaflets[0]!;

	it('double un gain sur un heureux hasard, l’annule sur un raté, épargne les pertes', () => {
		expect(outcomeValue(3, influence, 'lucky', real)).toBe(6);
		expect(outcomeValue(3, influence, 'flop', real)).toBe(0);
		expect(outcomeValue(3, influence, null, real)).toBe(3);
		expect(outcomeValue(-2, influence, 'lucky', real)).toBe(-2);
		// La prévision compte le raté : un gain incertain ne finance rien d'avance.
		expect(worstValue(influence, real)).toBe(0);
	});

	it('fait aussi doubler ou annuler la préparation de campagne par l’issue', () => {
		const preparation = { op: 'prepareCampaign', value: 6 } as const;
		expect(outcomePreparation(preparation, 'flop', real)).toEqual({ ...preparation, value: 0 });
		expect(outcomePreparation(preparation, 'lucky', real)).toEqual({ ...preparation, value: 12 });
		expect(outcomePreparation(preparation, null, real)).toBe(preparation);
		// Les autres effets exacts ne sont pas touchés.
		const stress = { op: 'addStat', stat: 'player.stress', value: 2 } as const;
		expect(outcomePreparation(stress, 'flop', real)).toBe(stress);
	});

	it('tire environ 15 % d’heureux hasards et 15 % de ratés, de façon reproductible', () => {
		const draws = Array.from({ length: 2000 }, (_, position) =>
			drawOutcome('issues', 12, position, real)
		);
		const lucky = draws.filter((draw) => draw === 'lucky').length;
		const flop = draws.filter((draw) => draw === 'flop').length;
		expect(lucky).toBeGreaterThan(220);
		expect(lucky).toBeLessThan(380);
		expect(flop).toBeGreaterThan(220);
		expect(flop).toBeLessThan(380);
		expect(drawOutcome('issues', 12, 7, real)).toBe(draws[7]);
	});

	it('a des phrases pour chaque thème', () => {
		for (const theme of real.agendaThemes) {
			expect(theme.outcomes?.lucky.length).toBeGreaterThan(0);
			expect(theme.outcomes?.flop.length).toBeGreaterThan(0);
		}
		expect(outcomeSentence('activism.leaflets', 'flop', 3, real)).toBe(
			outcomeSentence('activism.leaflets', 'flop', 3, real)
		);
	});
});

describe('résolution du trimestre', () => {
	const meeting: ActionDefinition = {
		id: 'test.lever_meeting',
		label: 'Réunion de test',
		description: 'Action de test.',
		timeCost: 10,
		maxPerTurn: 1,
		costs: [],
		effects: [
			{ op: 'addResource', resource: 'influence', value: 4 },
			{ op: 'addStat', stat: 'player.stress', value: 4 }
		]
	};
	const withOutcomes = (lucky: number, flop: number, curve = [100, 100, 100]): Content => ({
		...fixtureContent,
		actions: { ...fixtureContent.actions, [meeting.id]: meeting },
		actionIds: [...fixtureContent.actionIds, meeting.id],
		balance: {
			...fixtureContent.balance,
			forecast: {
				...fixtureContent.balance.forecast,
				spreadPercent: 50,
				minSpread: 1,
				moneyStepCents: 1_000
			},
			levers: { ...fixtureContent.balance.levers, curvePercent: curve },
			outcomes: {
				luckyChancePercent: lucky,
				luckyPercent: 200,
				flopChancePercent: flop,
				flopPercent: 0
			}
		}
	});

	function play(state: GameState, content: Content): { state: GameState; step: StepRecord } {
		const result = transition(
			state,
			commitTurn({ steps: [{ kind: 'action', id: meeting.id }] }),
			content
		);
		if (!result.ok) throw new Error(result.error.message);
		const entry = result.state.history.findLast((item) => item.type === 'turn.resolved');
		if (!entry || entry.type !== 'turn.resolved') throw new Error('Aucun trimestre résolu.');
		expect(checkInvariants(result.state, content)).toEqual([]);
		return { state: result.state, step: entry.steps[0]! };
	}

	const influenceOf = (step: StepRecord): number =>
		step.changes.find((change) => change.resource === 'influence')?.delta ?? 0;

	it('inscrit l’heureux hasard au journal, gains doublés, stress inchangé', () => {
		const content = withOutcomes(100, 0);
		const { state, step } = play(createGame({ seed: 'hasard' }, content), content);
		expect(step.outcome).toBe('lucky');
		// Fourchette 2 à 6, doublée.
		expect(influenceOf(step)).toBeGreaterThanOrEqual(4);
		expect(influenceOf(step) % 2).toBe(0);
		expect(step.gauges).toContainEqual(expect.objectContaining({ gauge: 'player.stress' }));
		const entry = state.history.findLast((item) => item.type === 'turn.resolved')!;
		if (entry.type !== 'turn.resolved') throw new Error('Trimestre attendu.');
		expect(journalOfQuarter(entry, state, content).map((line) => line.text)).toContainEqual(
			expect.stringMatching(/^Heureux hasard : /)
		);
	});

	it('n’apporte rien sur un raté, et la prévision l’a compté', () => {
		const content = withOutcomes(0, 100);
		const { step } = play(createGame({ seed: 'rate' }, content), content);
		expect(step.outcome).toBe('flop');
		expect(influenceOf(step)).toBe(0);
	});

	it('n’inscrit aucune issue quand rien n’est incertain', () => {
		const content = withOutcomes(0, 0);
		const { step } = play(createGame({ seed: 'normale' }, content), content);
		expect(step.outcome).toBeNull();
	});

	it('montre le levier et l’issue incertaine sur la carte', () => {
		const content = withOutcomes(15, 15);
		const view = projectView(createGame({ seed: 'vue-levier' }, content), [], content);
		const item = view.actions.find((entry) => entry.id === meeting.id);
		expect(item?.leverNote).toMatch(/^Levier /);
		expect(item?.outcomeNote).toMatch(/heureux hasard/);
	});
});
