/**
 * Grandes crises (B-25) : ouverture (2007, position de pouvoir, 2015), risque
 * cumulatif et répit, arc en trois actes, poids des cartes, colère reportée vers
 * les extrêmes, effet cliquet, cordon sanitaire.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import type { Content, CrisisDefinition } from '../../src/lib/game/content/types.ts';
import { turnOf } from '../../src/lib/game/engine/calendar.ts';
import {
	angerIndex,
	angerTransfer,
	crisisGiveBack,
	crisisRisk,
	inPowerPosition,
	resolveCrisis,
	steerCrisis,
	NO_CRISES
} from '../../src/lib/game/engine/crises.ts';
import { evaluateCondition } from '../../src/lib/game/engine/conditions.ts';
import {
	createGame,
	resolveWorld,
	type CrisesState,
	type GameState,
	type MandateInstance,
	type WorldState
} from '../../src/lib/game/engine/index.ts';
import { eligibleRandomEvents } from '../../src/lib/game/engine/events.ts';
import { driftTrends } from '../../src/lib/game/engine/world.ts';
import { buildCrisis } from '../../src/lib/game/app/view/world.ts';
import { fixtureContent } from '../fixtures/content.ts';

const real = loadContent();

const testCrisis = (id: string, year: number, fromYear = 2007): CrisisDefinition => ({
	id,
	label: `Crise ${id}`,
	description: 'Une crise de test.',
	year,
	fromYear,
	headlines: { crash: 'Krach.', recession: 'Récession.', recovery: 'Reprise.', end: 'Fin.' },
	crash: { economy: -20, socialClimate: -10 },
	recession: { economy: -2 },
	recovery: { economy: 3 },
	recessionTurns: { min: 2, max: 2 },
	event: 'test.crash'
});

/** Contenu de test avec des crises au risque certain (1000 ‰), sauf réglage contraire. */
function withCrises(
	changes: Partial<Content['balance']['crises']> = {},
	crises: readonly CrisisDefinition[] = [testCrisis('crisis.a', 2008), testCrisis('crisis.b', 2020)]
): Content {
	return {
		...fixtureContent,
		world: {
			...fixtureContent.world,
			crises,
			crisisParties: {
				farRight: 'party.small',
				anger: [
					{ partyId: 'party.small', weight: 3 },
					{ partyId: 'party.right', weight: 1 }
				]
			}
		},
		balance: {
			...fixtureContent.balance,
			crises: {
				...fixtureContent.balance.crises,
				baseRiskPerMille: 1000,
				riskGrowthPerMille: 0,
				maxRiskPerMille: 1000,
				respiteTurns: { min: 24, max: 32 },
				recoveryTurns: 2,
				angerThreshold: 20,
				angerDivisor: 10,
				angerMaxPerTurn: 2,
				...changes
			}
		}
	};
}

function world(content: Content, crises: CrisesState = NO_CRISES): WorldState {
	const state = createGame({ seed: 'crises' }, content);
	return { ...state.world, crises };
}

const calm = { economy: 50, socialClimate: 50, stability: 50 };

describe('ouverture du risque (B-25)', () => {
	const content = withCrises();

	it('aucune crise avant 2007, même avec un risque certain et le joueur au pouvoir', () => {
		const step = resolveCrisis(world(content), calm, turnOf(2006, 4), 'seed', content, true);
		expect(step.record).toBeNull();
		expect(step.crises).toEqual(NO_CRISES);
	});

	it('entre 2007 et 2015, le risque ne court que si le joueur tient une position de pouvoir', () => {
		const turn = turnOf(2010, 1);
		const idle = resolveCrisis(world(content), calm, turn, 'seed', content, false);
		expect(idle.record).toBeNull();
		expect(idle.crises.riskSince).toBeNull();
		const power = resolveCrisis(world(content), calm, turn, 'seed', content, true);
		expect(power.record).toEqual({ crisisId: 'crisis.a', change: 'crash' });
	});

	it('à partir de 2015, le risque court sans position de pouvoir', () => {
		const step = resolveCrisis(world(content), calm, turnOf(2015, 1), 'seed', content, false);
		expect(step.record?.change).toBe('crash');
	});

	it('le risque croît avec le temps écoulé depuis son ouverture, jusqu’au plafond', () => {
		const growing = withCrises({ baseRiskPerMille: 5, riskGrowthPerMille: 2, maxRiskPerMille: 20 });
		const crises: CrisesState = { ...NO_CRISES, riskSince: 40 };
		expect(crisisRisk(crises, 40, growing)).toBe(5);
		expect(crisisRisk(crises, 44, growing)).toBe(13);
		expect(crisisRisk(crises, 100, growing)).toBe(20);
		expect(crisisRisk(NO_CRISES, 100, growing)).toBe(0);
		expect(crisisRisk({ ...crises, calmUntil: 60 }, 50, growing)).toBe(0);
	});

	it('une position de pouvoir : député, grande mairie, cadre du parti', () => {
		const state = createGame({ seed: 'pouvoir' }, real);
		const deputy: MandateInstance = {
			instanceId: 'term.1',
			mandateId: 'mandate.deputy',
			startTurn: 0,
			access: 'election',
			status: 'active',
			endTurn: null,
			endReason: null,
			side: 'majority',
			portfolio: null
		};
		expect(inPowerPosition(state.player, [], real)).toBe(false);
		expect(inPowerPosition(state.player, [deputy], real)).toBe(true);
		const cadre = {
			...state.player,
			partyId: 'party.ps',
			partyCareer: {
				rank: 'cadre' as const,
				rankSince: 0,
				nextCongressTurn: 12,
				bid: null,
				retryTurn: null,
				currents: { unity: 35, apparatus: 45, rupture: 20 },
				current: null,
				congressMove: null
			}
		};
		expect(inPowerPosition(cadre, [], real)).toBe(true);
	});
});

describe('arc en trois actes (B-25)', () => {
	const content = withCrises();

	it('krach, récession tirée, reprise, puis fin et répit', () => {
		let current = world(content);
		let indicators = calm;
		const changes: (string | null)[] = [];
		const start = turnOf(2016, 1);
		for (let turn = start; turn < start + 8; turn += 1) {
			const step = resolveCrisis(current, indicators, turn, 'seed', content, false);
			changes.push(step.record?.change ?? null);
			current = { ...current, crises: step.crises };
			indicators = step.indicators;
		}
		// Krach, deux trimestres de récession, deux de reprise, puis la fin.
		expect(changes).toEqual(['crash', 'recession', null, 'recovery', null, 'end', null, null]);
		expect(indicators.economy).toBe(50 - 20 - 2 - 2 + 3 + 3);
		expect(current.crises.current).toBeNull();
		expect(current.crises.history).toEqual([
			{ crisisId: 'crisis.b', startTurn: start, endTurn: start + 5 }
		]);
		// Répit de six à huit ans compté depuis le krach : aucun nouveau krach pendant.
		expect(current.crises.calmUntil).toBeGreaterThanOrEqual(start + 24);
		expect(current.crises.calmUntil).toBeLessThanOrEqual(start + 32);
		expect(current.crises.riskSince).toBeNull();
	});

	it('chaque type survient une fois au plus ; catalogue épuisé, plus de crise', () => {
		const used: CrisesState = {
			...NO_CRISES,
			history: [
				{ crisisId: 'crisis.a', startTurn: 30, endTurn: 40 },
				{ crisisId: 'crisis.b', startTurn: 70, endTurn: 80 }
			],
			calmUntil: 90
		};
		const step = resolveCrisis(world(content, used), calm, 120, 'seed', content, true);
		expect(step.record).toBeNull();
		expect(step.crises.current).toBeNull();
	});

	it('préfère le type le plus proche de son année de référence, jamais avant son année d’ouverture', () => {
		const late = withCrises({}, [
			testCrisis('crisis.early', 2008),
			testCrisis('crisis.late', 2031, 2026)
		]);
		const picks = new Set<string>();
		for (let index = 0; index < 30; index += 1) {
			const step = resolveCrisis(world(late), calm, turnOf(2016, 1), `seed-${index}`, late, true);
			picks.add(step.record!.crisisId);
		}
		expect([...picks]).toEqual(['crisis.early']);
	});

	it('est déterministe et ne décale pas les tirages du monde', () => {
		const state = createGame({ seed: 'rng' }, content);
		const turn = turnOf(2016, 1);
		const a = resolveWorld(state.world, state.characters, turn, state.rng, content);
		const b = resolveWorld(state.world, state.characters, turn, state.rng, content);
		expect(a).toEqual(b);
		expect(a.record.crisis?.change).toBe('crash');
		const without = resolveWorld(
			state.world,
			state.characters,
			turn,
			state.rng,
			withCrises({ baseRiskPerMille: 0, maxRiskPerMille: 0 })
		);
		expect(without.record.crisis).toBeNull();
		expect(a.rng).toEqual(without.rng);
	});
});

describe('poids des cartes sur la crise (B-25)', () => {
	const active = (act: 'crash' | 'recession' | 'recovery', turnsLeft: number): CrisesState => ({
		...NO_CRISES,
		current: { crisisId: 'crisis.a', startTurn: 40, act, turnsLeft, stoked: 0, swing: {} },
		history: [{ crisisId: 'crisis.a', startTurn: 40, endTurn: null }]
	});

	it('avance ou prolonge la récession, jamais sous zéro, et attise la colère', () => {
		expect(steerCrisis(active('recession', 3), -1, 0).crises.current?.turnsLeft).toBe(2);
		expect(steerCrisis(active('recession', 0), -1, 0).turns).toBe(0);
		expect(steerCrisis(active('crash', 4), 1, 0).crises.current?.turnsLeft).toBe(5);
		const stoked = steerCrisis(active('recession', 3), 0, 3);
		expect(stoked.crises.current?.stoked).toBe(3);
		expect(angerIndex(calm, stoked.crises)).toBe(3);
	});

	it('pendant la reprise, la durée ne bouge plus ; sans crise, rien ne change', () => {
		expect(steerCrisis(active('recovery', 2), -1, 0).turns).toBe(0);
		expect(steerCrisis(NO_CRISES, -1, 3)).toEqual({ crises: NO_CRISES, turns: 0, anger: 0 });
	});

	it('se lit dans les conditions : acte, type de crise, colère', () => {
		const state = createGame({ seed: 'conditions' }, withCrises());
		const context: GameState = {
			...state,
			world: {
				...state.world,
				indicators: { economy: 30, socialClimate: 40, stability: 50 },
				crises: active('recession', 2)
			}
		};
		expect(evaluateCondition(context, { op: 'eq', stat: 'world.crisisAct', value: 2 })).toBe(true);
		expect(evaluateCondition(context, { op: 'crisis', crisis: 'crisis.a' })).toBe(true);
		expect(evaluateCondition(context, { op: 'crisis', crisis: 'crisis.b' })).toBe(false);
		expect(evaluateCondition(context, { op: 'gte', stat: 'world.anger', value: 30 })).toBe(true);
		expect(evaluateCondition(state, { op: 'eq', stat: 'world.crisisAct', value: 0 })).toBe(true);
	});
});

describe('colère et effet cliquet (B-25)', () => {
	const content = withCrises();

	it('sous le seuil, aucun report ; au-delà, le gouvernement cède aux extrêmes', () => {
		const trends = { 'party.left': 30, 'party.right': 25, 'party.small': 5 };
		expect(angerTransfer(19, 'party.left', trends, content)).toEqual({});
		expect(angerTransfer(25, 'party.left', trends, content)).toEqual({
			'party.left': -2,
			'party.small': 2
		});
	});

	it('répartit selon les poids sur la durée de la crise, jamais au parti au pouvoir', () => {
		// Après trois points pour l'extrême droite, le suivant va à l'autre bénéficiaire.
		const trends = { 'party.left': 30, 'party.right': 25, 'party.small': 5 };
		expect(angerTransfer(40, 'party.left', trends, content, { 'party.small': 3 })).toEqual({
			'party.left': -2,
			'party.right': 1,
			'party.small': 1
		});
		expect(angerTransfer(40, 'party.right', trends, content)).toEqual({
			'party.right': -2,
			'party.small': 2
		});
	});

	it('à la fin, les extrêmes rendent la moitié de leurs gains ; le reste devient une marche', () => {
		const back = crisisGiveBack({ 'party.left': -10, 'party.small': 7, 'party.right': 3 }, content);
		expect(back.ratchet).toEqual({ 'party.small': 3, 'party.right': 1 });
		expect(back.trends).toEqual({ 'party.small': -4, 'party.right': -2, 'party.left': 6 });
	});

	it('la marche relève la référence du retour borné', () => {
		const banded = {
			...content,
			balance: { ...content.balance, world: { ...content.balance.world, trendBand: 2 } }
		};
		const base = world(banded);
		const parties = {
			...base.parties,
			'party.small': { ...base.parties['party.small']!, trend: 12 }
		};
		const without = driftTrends({ ...base, parties }, 1, 'seed', banded);
		expect(without.parties['party.small']?.trend).toBe(11);
		const ratcheted = driftTrends(
			{ ...base, parties, crises: { ...NO_CRISES, ratchet: { 'party.small': 5 } } },
			1,
			'seed',
			banded
		);
		expect(ratcheted.parties['party.small']?.trend).toBe(12);
	});

	it('pendant une crise, la colère pousse les extrêmes et s’inscrit dans le bilan de la crise', () => {
		let state = world(content);
		state = {
			...state,
			indicators: { economy: 20, socialClimate: 25, stability: 50 },
			crises: {
				...NO_CRISES,
				current: {
					crisisId: 'crisis.a',
					startTurn: 40,
					act: 'recession',
					turnsLeft: 0,
					stoked: 0,
					swing: { 'party.left': -6, 'party.small': 6 }
				},
				history: [{ crisisId: 'crisis.a', startTurn: 40, endTurn: null }]
			}
		};
		const game = createGame({ seed: 'crises' }, content);
		const step = resolveWorld(state, game.characters, 50, game.rng, content);
		expect(step.record.crisis?.change).toBe('recovery');
		expect(step.record.anger.length).toBeGreaterThan(0);
		// Le parti au pouvoir perd deux points de plus ; l'extrême droite déjà servie, l'autre bénéficiaire en profite.
		expect(step.world.crises.current?.swing).toEqual({
			'party.left': -8,
			'party.right': 2,
			'party.small': 6
		});
	});
});

describe('conjoncture affichée (B-25)', () => {
	it('dit le risque en trois niveaux flous, jamais en chiffres', () => {
		const content = withCrises({
			baseRiskPerMille: 0,
			riskGrowthPerMille: 1,
			maxRiskPerMille: 60,
			worryPerMille: 15,
			alarmPerMille: 35
		});
		const state = createGame({ seed: 'vue' }, content);
		const at = (since: number | null): ReturnType<typeof buildCrisis> =>
			buildCrisis(
				{
					...state,
					turn: 100,
					world: { ...state.world, crises: { ...NO_CRISES, riskSince: since } }
				},
				content
			);
		expect(at(null).outlookLevel).toBe('calm');
		expect(at(80).outlookLevel).toBe('worry');
		expect(at(40).outlookLevel).toBe('alarm');
		expect(JSON.stringify(at(40))).not.toMatch(/‰|pour mille/);
	});

	it('signale le cordon sanitaire au-delà d’un électeur sur cinq', () => {
		const state = createGame({ seed: 'cordon' }, real);
		const parties = { ...state.world.parties };
		parties['party.fn'] = { ...parties['party.fn']!, strength: 40 };
		const view = buildCrisis({ ...state, world: { ...state.world, parties } }, real);
		expect(view.farRight.acronym).toBe('FN');
		expect(view.farRight.cordonQuestion).toBe(true);
	});
});

describe('catalogue réel (B-25)', () => {
	it('sept crises, du réel à l’anticipation, aucune avant 2007, chacune avec son krach', () => {
		expect(real.world.crises.map((crisis) => crisis.id)).toEqual([
			'crisis.subprime',
			'crisis.sovereign_debt',
			'crisis.pandemic',
			'crisis.inflation',
			'crisis.ai_bubble',
			'crisis.climate_shock',
			'crisis.water_shortage'
		]);
		for (const crisis of real.world.crises) {
			expect(crisis.fromYear).toBeGreaterThanOrEqual(real.balance.crises.firstYear);
			expect(real.events[crisis.event]?.blocking).toBe(true);
		}
		expect(real.balance.crises.respiteTurns).toEqual({ min: 24, max: 32 });
	});

	it('propose au chef d’un parti l’alliance avec un Front du Non au quart des voix', () => {
		const base = createGame({ seed: 'cordon' }, real);
		const parties = Object.fromEntries(
			Object.entries(base.world.parties).map(([id, party]) => [
				id,
				{ ...party, strength: id === 'party.fn' ? 40 : 10 }
			])
		);
		const leader: GameState = {
			...base,
			world: { ...base.world, parties },
			player: {
				...base.player,
				partyId: 'party.rpr',
				affiliations: [{ partyId: 'party.rpr', fromTurn: 0, toTurn: null }],
				partyCareer: {
					rank: 'leader',
					rankSince: 0,
					nextCongressTurn: 6,
					bid: null,
					retryTurn: null,
					currents: { unity: 35, apparatus: 45, rupture: 20 },
					current: null,
					congressMove: null
				}
			}
		};
		expect(eligibleRandomEvents(leader, real)).toContain('crisis.cordon_national');
		const member = { ...leader, player: { ...leader.player, partyCareer: null } };
		expect(eligibleRandomEvents(member, real)).not.toContain('crisis.cordon_national');
	});
});
