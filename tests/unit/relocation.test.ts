/**
 * Déménagement (B-35) : le maire vise, l'année des municipales, une ville de
 * l'échelon suivant ; il y vit dès lors, ses anciens mandats courent jusqu'au
 * scrutin, il paie le prix du parachuté et peut adouber un dauphin.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import {
	activeMandates,
	mandateIncome,
	staffCreditCents
} from '../../src/lib/game/engine/career.ts';
import {
	districtName,
	nextSizeId,
	parachutedFor,
	relocationIssue,
	relocationOffers
} from '../../src/lib/game/engine/relocation.ts';
import { governmentStature } from '../../src/lib/game/engine/government.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';

const content = loadContent();

function play(state: GameState, steps: PlanStep[] = []): GameState {
	let current = state;
	for (let view = describePendingEvent(current, content); view;) {
		const choice = view.choices.find((entry) => entry.available)!;
		const chosen = transition(current, chooseEventCommand(view.instanceId, choice.id), content);
		if (!chosen.ok) throw new Error(chosen.error.message);
		current = chosen.state;
		view = describePendingEvent(current, content);
	}
	const result = transition(current, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(result.error.message);
	expect(checkInvariants(result.state, content)).toEqual([]);
	return result.state;
}

/** Maire de sa commune de départ, au début de la partie (municipale de 2001 ouverte). */
function mayor(seed: string, sizeId: string | null = null): GameState {
	const base = createGame({ seed }, content);
	const territory = sizeId
		? {
				...base.player.territory,
				homeTown: { ...base.player.territory.homeTown, sizeId }
			}
		: base.player.territory;
	const town = { name: territory.homeTown.name, sizeId: territory.homeTown.sizeId };
	return {
		...base,
		player: { ...base.player, territory, activists: 40 },
		resources: {
			...base.resources,
			politicalBudgetCents: 2_000_000,
			personalCashCents: 2_000_000
		},
		world: { ...base.world, commune: { ...base.world.commune!, mayorId: null } },
		mandates: [
			{
				instanceId: 'term.1',
				mandateId: 'mandate.municipal_councillor',
				startTurn: -20,
				access: 'election',
				status: 'active',
				endTurn: null,
				endReason: null,
				side: 'majority',
				portfolio: null,
				town
			},
			{
				instanceId: 'term.2',
				mandateId: 'mandate.mayor',
				startTurn: -20,
				access: 'election',
				status: 'active',
				endTurn: null,
				endReason: null,
				side: null,
				portfolio: null,
				town
			}
		]
	};
}

function offersOf(state: GameState) {
	return relocationOffers(
		{
			turn: state.turn,
			player: state.player,
			mandates: state.mandates,
			campaigns: state.campaigns,
			ballots: state.ballots,
			seed: state.rng.seed,
			world: state.world,
			characters: state.characters
		},
		content
	);
}

const TARGET: PlanStep = { kind: 'action', id: 'commune.target_city', target: 'city.1' };

describe('Déménagement (B-35)', () => {
	it('propose deux ou trois grandes villes de la région, chacune avec sa couleur et son maire', () => {
		const state = mayor('relocation-offers');
		const offers = offersOf(state);
		expect(offers.length).toBeGreaterThanOrEqual(2);
		expect(offers.length).toBeLessThanOrEqual(3);
		for (const offer of offers) {
			expect(offer.territory.regionId).toBe(state.player.territory.regionId);
			expect(offer.territory.homeTown.sizeId).toBe('town_size.city');
			expect(offer.territory.homeTown.traitIds).not.toContain('town_trait.rural');
			expect(offer.commune.mayorId).toBe(offer.mayor.id);
			expect(offer.parachute).toBe(true);
		}
		// Les mêmes villes pour la fiche et pour le moteur.
		expect(offersOf(state)).toEqual(offers);
		expect(new Set(offers.map((offer) => offer.territory.homeTown.name)).size).toBe(offers.length);
	});

	it('ne brûle pas les étapes : il faut être maire, et l’échelle s’arrête à Paris', () => {
		const state = mayor('relocation-rules');
		const context = { ...state, mandates: state.mandates.slice(0, 1) };
		expect(relocationIssue(context, content)).toMatch(/maire/u);
		expect(nextSizeId('town_size.small_town', content)).toBe('town_size.city');
		expect(nextSizeId('town_size.city', content)).toBe('town_size.paris_district');
		expect(nextSizeId('town_size.paris_district', content)).toBe('town_size.paris');
		expect(nextSizeId('town_size.paris', content)).toBeNull();
		const late = { ...state, turn: 3 };
		expect(relocationIssue(late, content)).toMatch(/municipales/u);
	});

	it('déménage : nouvelle commune, militants laissés, anciens mandats jusqu’au scrutin', () => {
		const state = mayor('relocation-move');
		const offer = offersOf(state)[0]!;
		const moved = play(state, [TARGET]);
		expect(moved.player.territory).toEqual(offer.territory);
		expect(moved.world.commune?.mayorId).toBe(offer.mayor.id);
		expect(moved.characters[offer.mayor.id]?.name).toBe(offer.mayor.name);
		expect(moved.player.activists).toBeLessThan(40);
		expect(activeMandates(moved.mandates).map((mandate) => mandate.mandateId)).toEqual([
			'mandate.municipal_councillor',
			'mandate.mayor'
		]);
		const move = moved.player.moves[0]!;
		expect(move.from.homeTown.name).toBe(state.player.territory.homeTown.name);
		expect(move.ballotTurn).toBe(4);
		expect(move.dauphinId).not.toBeNull();
		// Une seule fois par municipale.
		expect(relocationIssue(moved, content)).toMatch(/déjà/u);
		// Rival local : le maire de la nouvelle ville.
		const local = moved.world.rivals?.find(
			(rival) => rival.status === 'active' && rival.arena === 'local'
		);
		expect(local?.characterId).toBe(offer.mayor.id);
		// La sauvegarde garde le déménagement.
		expect(gameStateSchema.parse(JSON.parse(JSON.stringify(moved))).player.moves).toEqual(
			moved.player.moves
		);
	});

	it('une candidature déjà déposée suit le joueur dans sa nouvelle ville', () => {
		const state = mayor('relocation-carry');
		const ballot = state.ballots.find(
			(entry) => entry.electionId === 'election.municipal' && entry.status === 'scheduled'
		)!;
		const declared = play(state, [
			{ kind: 'action', id: 'campaign.declare', target: ballot.ballotId }
		]);
		const before = declared.campaigns.find((campaign) => campaign.ballotId === ballot.ballotId)!;
		expect(before.status).toBe('running');
		const offer = offersOf(declared)[0]!;
		const moved = play(declared, [TARGET]);
		const after = moved.campaigns.find((campaign) => campaign.campaignId === before.campaignId)!;
		expect(after.status).toBe('running');
		expect(after.declaredTurn).toBe(before.declaredTurn);
		// L'adversaire est désigné de nouveau à la frontière (sans étiquette, le
		// joueur affronte un notable sans étiquette : le maire sortant est encarté).
		expect(after.opponentId).not.toBeNull();
		expect(moved.player.territory).toEqual(offer.territory);
		expect(parachutedFor(moved.player, after, content)).toBe(true);
	});

	it('le parachuté n’est pas sortant au premier scrutin de sa nouvelle ville', () => {
		const moved = play(mayor('relocation-parachute'), [TARGET]);
		expect(
			parachutedFor(moved.player, { electionId: 'election.municipal', declaredTurn: 2 }, content)
		).toBe(true);
		// Six ans plus tard, il est chez lui.
		expect(
			parachutedFor(moved.player, { electionId: 'election.municipal', declaredTurn: 26 }, content)
		).toBe(false);
	});

	it('adoube un dauphin, qui brigue l’ancienne mairie au scrutin', () => {
		let state = play(mayor('relocation-dauphin'), [TARGET]);
		const dauphinId = state.player.moves[0]!.dauphinId!;
		state = play(state, [{ kind: 'action', id: 'commune.anoint_dauphin' }]);
		expect(state.player.moves[0]!.dauphinAnointed).toBe(true);
		expect(state.relationships[dauphinId]?.attitude).toBeGreaterThan(0);
		while (state.turn <= 4) state = play(state);
		const outcome = state.player.moves[0]!.dauphinOutcome;
		expect(outcome === 'elected' || outcome === 'beaten').toBe(true);
		// Les anciens mandats municipaux se sont arrêtés au scrutin.
		const ended = state.mandates.filter((mandate) => mandate.instanceId === 'term.2');
		expect(ended[0]?.status).toBe('ended');
	});

	it('grande ville et Paris rapportent plus : revenus, cabinet, stature', () => {
		const small = mayor('relocation-pay');
		const city = mayor('relocation-pay', 'town_size.city');
		const withTown = (state: GameState, sizeId: string): GameState => ({
			...state,
			mandates: state.mandates.map((mandate) => ({
				...mandate,
				town: { name: 'X', sizeId }
			}))
		});
		const bigCity = withTown(city, 'town_size.city');
		const paris = withTown(city, 'town_size.paris');
		const cash = (state: GameState): number =>
			mandateIncome(state.mandates, 0, content).income.find(
				(amount) => amount.resource === 'personalCashCents'
			)?.amount ?? 0;
		expect(cash(bigCity)).toBe(cash(small) * 2);
		expect(cash(paris)).toBe(cash(small) * 4);
		expect(staffCreditCents(paris.mandates, 0, content)).toBeGreaterThan(
			staffCreditCents(small.mandates, 0, content)
		);
		expect(governmentStature(paris.player, 0, paris, content)).toBeGreaterThan(
			governmentStature(small.player, 0, small, content)
		);
	});

	it('d’une grande ville, vise les arrondissements de Paris ; d’un arrondissement, l’Hôtel de Ville', () => {
		const city = mayor('relocation-paris', 'town_size.city');
		const districts = offersOf(city);
		expect(districts.length).toBeGreaterThanOrEqual(2);
		for (const offer of districts) {
			expect(offer.territory.departmentCode).toBe('75');
			expect(offer.territory.homeTown.name).toMatch(/^Paris \d+(er|e)$/u);
			expect(offer.parachute).toBe(true);
		}
		expect(districtName(1)).toBe('Paris 1er');
		const district = mayor('relocation-paris', 'town_size.paris_district');
		const hotel = offersOf(district);
		expect(hotel).toHaveLength(1);
		expect(hotel[0]!.territory.homeTown.name).toBe('Paris');
		expect(hotel[0]!.parachute).toBe(false);
		const top = mayor('relocation-paris', 'town_size.paris');
		expect(offersOf(top)).toEqual([]);
	});
});
