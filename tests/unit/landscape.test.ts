/**
 * Partis vivants (B-23) : départ tiré, tendances de fond (usure, vagues,
 * secousses, retour borné), joueur locomotive et thèmes imposés, relevé des
 * intentions de vote.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import type { Content, WorldDefinition } from '../../src/lib/game/content/types.ts';
import {
	createGame,
	resolveWorld,
	type GameState,
	type MandateInstance,
	type PromiseRecord
} from '../../src/lib/game/engine/index.ts';
import { driftTrends, neighbourParties } from '../../src/lib/game/engine/world.ts';
import { locomotiveBonus, partyPull, publicWeight } from '../../src/lib/game/engine/landscape.ts';
import { fixtureContent, withWorld } from '../fixtures/content.ts';

const real = loadContent();

function withCatalog(base: Content, changes: Partial<WorldDefinition>): Content {
	return { ...base, world: { ...base.world, ...changes } };
}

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

describe('départ tiré (B-23)', () => {
	it('tire le PS ou le RPR selon la graine, président du même bord', () => {
		const governing = new Set<string>();
		for (let index = 0; index < 20; index += 1) {
			const state = createGame({ seed: `depart-${index}` }, real);
			governing.add(state.world.governingPartyId);
			expect(state.world.president.partyId).toBe(state.world.governingPartyId);
			expect(state.world.governingSince).toBe(0);
		}
		expect([...governing].sort()).toEqual(['party.ps', 'party.rpr']);
	});

	it('fait légèrement varier les forces de départ, tendance comprise', () => {
		const { startingStrengthJitter: jitter, startingGoverningBonus: bonus } = real.balance.world;
		const seen = new Set<string>();
		for (let index = 0; index < 10; index += 1) {
			const state = createGame({ seed: `forces-${index}` }, real);
			seen.add(JSON.stringify(state.world.parties['party.fn']?.strength));
			for (const partyId of real.partyIds) {
				const party = state.world.parties[partyId]!;
				const base = real.parties[partyId]!.baseStrength;
				const extra = partyId === state.world.governingPartyId ? bonus : 0;
				expect(party.strength).toBeGreaterThanOrEqual(base - jitter + extra);
				expect(party.strength).toBeLessThanOrEqual(base + jitter + extra);
				expect(party.trend).toBe(party.strength);
			}
			// Premier relevé des intentions de vote, dès le départ.
			expect(state.world.polls).toHaveLength(1);
			expect(state.world.polls[0]).toMatchObject({
				turn: 0,
				governingPartyId: state.world.governingPartyId
			});
		}
		expect(seen.size).toBeGreaterThan(1);
	});

	it('reste reproductible pour une même graine', () => {
		const one = createGame({ seed: 'meme-graine' }, real).world;
		const two = createGame({ seed: 'meme-graine' }, real).world;
		expect(two).toStrictEqual(one);
	});
});

describe('tendances de fond (B-23)', () => {
	it('use le parti au pouvoir au profit du premier opposant, après la grâce', () => {
		const wear = withWorld({ graceTurns: 2, wearIntervalTurns: 2, trendBand: 50 });
		const state = createGame({ seed: 'usure' }, wear);
		const trend = (world: GameState['world'], id: string): number => world.parties[id]!.trend;
		// Grâce : rien aux trimestres 1 et 2 ; usure au 4, puis au 6.
		for (const turn of [1, 2, 3]) {
			const drift = driftTrends(state.world, turn, 'usure', wear);
			expect(drift.parties['party.left']!.trend).toBe(trend(state.world, 'party.left'));
		}
		const worn = driftTrends(state.world, 4, 'usure', wear);
		expect(worn.parties['party.left']!.trend).toBe(trend(state.world, 'party.left') - 1);
		expect(worn.parties['party.right']!.trend).toBe(trend(state.world, 'party.right') + 1);
		// Le compteur part de l'arrivée au pouvoir.
		const fresh = { ...state.world, governingSince: 3 };
		expect(driftTrends(fresh, 4, 'usure', wear).parties['party.left']!.trend).toBe(
			trend(state.world, 'party.left')
		);
	});

	it('ramène la tendance vers la référence au-delà de l’écart toléré', () => {
		const band = withWorld({ trendBand: 2 });
		const state = createGame({ seed: 'bande' }, band);
		const left = state.world.parties['party.left']!;
		const world = {
			...state.world,
			parties: { ...state.world.parties, 'party.left': { ...left, trend: 40 } }
		};
		expect(driftTrends(world, 1, 'bande', band).parties['party.left']!.trend).toBe(39);
		const inside = {
			...state.world,
			parties: { ...state.world.parties, 'party.left': { ...left, trend: 32 } }
		};
		expect(driftTrends(inside, 1, 'bande', band).parties['party.left']!.trend).toBe(32);
	});

	it('déclenche une vague une seule fois, qui prend ses voix à d’autres partis', () => {
		const content = withCatalog(withWorld({ trendBand: 0 }), {
			waves: [
				{
					id: 'wave.test',
					label: 'Vague de test',
					headline: 'Vague de test.',
					partyId: 'party.small',
					from: ['party.left'],
					fromYear: 2000,
					toYear: 2001,
					chancePerMille: 1000,
					turns: 2,
					gain: 4
				}
			]
		});
		let state = createGame({ seed: 'vague' }, content);
		const records: string[][] = [];
		for (const turn of [1, 2, 3, 4]) {
			const next = resolveWorld(state.world, state.characters, turn, state.rng, content);
			records.push([...next.record.waves]);
			state = { ...state, world: next.world, characters: next.characters, rng: next.rng };
		}
		expect(records).toEqual([['wave.test'], [], [], []]);
		expect(state.world.waves).toEqual({ 'wave.test': 1 });
		// +4 au petit parti, −4 au parti de gauche ; puis retour vers la référence (écart 0).
		expect(state.world.parties['party.small']!.trend).toBe(5 + 4 - 2);
		expect(state.world.parties['party.left']!.trend).toBe(30 - 4 + 2);
	});

	it('ne déclenche pas une vague hors de sa fenêtre', () => {
		const content = withCatalog(fixtureContent, {
			waves: [
				{
					id: 'wave.late',
					label: 'Vague tardive',
					headline: 'Vague tardive.',
					partyId: 'party.small',
					from: [],
					fromYear: 2030,
					toYear: 2040,
					chancePerMille: 1000,
					turns: 2,
					gain: 4
				}
			]
		});
		const state = createGame({ seed: 'tardive' }, content);
		expect(driftTrends(state.world, 1, 'tardive', content).started).toEqual([]);
	});

	it('reporte les électeurs d’un parti secoué vers ses deux voisins sur les axes', () => {
		const content = withCatalog(withWorld({ trendBand: 50 }), {
			shocks: [
				{
					id: 'shock.test',
					label: 'Affaire',
					headline: 'Affaire au {party}.',
					chancePerMille: 1000,
					loss: 3,
					minTrend: 20
				}
			]
		});
		const state = createGame({ seed: 'secousse' }, content);
		const drift = driftTrends(state.world, 1, 'secousse', content);
		expect(drift.shocks).toHaveLength(1);
		const [shock] = drift.shocks;
		expect(['party.left', 'party.right']).toContain(shock!.partyId);
		expect(shock!.beneficiaries).toEqual(neighbourParties(shock!.partyId, content));
		const before = (id: string): number => state.world.parties[id]!.trend;
		expect(drift.parties[shock!.partyId]!.trend).toBe(before(shock!.partyId) - 3);
		expect(drift.parties[shock!.beneficiaries[0]!]!.trend).toBe(
			before(shock!.beneficiaries[0]!) + 2
		);
		expect(drift.parties[shock!.beneficiaries[1]!]!.trend).toBe(
			before(shock!.beneficiaries[1]!) + 1
		);
		// Le parti dirigé par le joueur n'est pas secoué par le monde.
		const spared = driftTrends(state.world, 1, 'secousse', content, shock!.partyId);
		expect(spared.shocks.every((entry) => entry.partyId !== shock!.partyId)).toBe(true);
	});

	it('relève les intentions de vote à chaque trimestre', () => {
		const state = createGame({ seed: 'releve' }, real);
		const next = resolveWorld(state.world, state.characters, 1, state.rng, real);
		expect(next.world.polls).toHaveLength(2);
		const poll = next.world.polls[1]!;
		expect(poll.turn).toBe(1);
		const total = Object.values(poll.shares).reduce((sum, share) => sum + share, 0);
		expect(total).toBeGreaterThanOrEqual(97);
		expect(total).toBeLessThanOrEqual(103);
	});
});

describe('le joueur acteur du monde (B-23)', () => {
	const content = withWorld({ locomotiveDivisor: 100, locomotiveMax: 6, themeMaxBonus: 2 });
	const owners = withCatalog(content, {
		themeOwners: { 'theme.test_taxes': ['party.right', 'party.small'] }
	});
	const base = createGame({ seed: 'locomotive' }, content);
	const member = (popularity: number): GameState['player'] => ({
		...base.player,
		popularity,
		partyId: 'party.small',
		partyCareer: {
			rank: 'leader',
			rankSince: 0,
			nextCongressTurn: 12,
			bid: null,
			retryTurn: null,
			currents: { unity: 35, apparatus: 45, rupture: 20 },
			current: null,
			congressMove: null
		}
	});

	it('pèse selon l’influence, le mandat principal et le rang au parti', () => {
		expect(publicWeight(base.player, 0, [], content)).toBe(0);
		// 100 d'influence → 25 ; député (rang 40) → 20 ; chef de parti → 15.
		expect(publicWeight(member(50), 100, [deputy], content)).toBe(60);
	});

	it('tire son parti vers le haut s’il est populaire, vers le bas sinon, dans une borne', () => {
		expect(locomotiveBonus(member(80), 10, content)).toBe(3);
		expect(locomotiveBonus(member(20), 10, content)).toBe(-3);
		expect(locomotiveBonus(member(100), 60, content)).toBe(6);
		expect(locomotiveBonus({ ...member(100), partyId: null }, 60, content)).toBe(0);
		expect(partyPull(member(80), 100, [deputy], [], content)).toEqual({ 'party.small': 6 });
	});

	it('fait monter le petit parti du joueur à la frontière', () => {
		const pull = partyPull(member(90), 100, [deputy], [], content);
		const pulled = withWorld({
			locomotiveDivisor: 100,
			locomotiveMax: 6,
			strengthReversionPercent: 100
		});
		const next = resolveWorld(base.world, base.characters, 1, base.rng, pulled, null, pull);
		expect(next.world.parties['party.small']!.strength).toBe(
			base.world.parties['party.small']!.trend + 6
		);
	});

	it('profite aux partis qui possèdent les thèmes de ses promesses vivantes', () => {
		const pledge = (status: PromiseRecord['status'], closedTurn: number | null): PromiseRecord => ({
			pledgeId: 'pledge.1',
			promiseId: 'promise.test_tax',
			campaignId: 'campaign.1',
			announcedTurn: 0,
			status,
			progress: 0,
			amended: false,
			leverHeld: false,
			fight: false,
			dueTurn: null,
			closedTurn,
			recalls: 0,
			lastRecalledTurn: null
		});
		const quiet = { ...member(50), partyId: null, partyCareer: null };
		const live = [
			pledge('in_progress', null),
			pledge('announced', null),
			pledge('announced', null)
		];
		expect(partyPull(quiet, 100, [deputy], live, owners)).toEqual({
			'party.right': 2,
			'party.small': 2
		});
		// Promesse close après une défaite : plus de débat.
		expect(partyPull(quiet, 100, [deputy], [pledge('announced', 3)], owners)).toEqual({});
		// Sans poids public suffisant, aucun thème imposé.
		const muted = withCatalog(withWorld({ themeMinWeight: 90, themeMaxBonus: 2 }), {
			themeOwners: owners.world.themeOwners
		});
		expect(partyPull(quiet, 0, [], live, muted)).toEqual({});
	});
});
