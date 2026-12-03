/**
 * Couleur de la commune et succession du maire (B-32) : la commune de départ
 * tire son rapport de forces local, son maire sortant et ses dernières
 * municipales ; en cours de mandat, le conseil élit le successeur du maire
 * parmi la majorité, le joueur s'il est le mieux placé.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { drawStandDown, localShares, mayorDeparture } from '../../src/lib/game/engine/commune.ts';
import {
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	describePendingEvent,
	createGame,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { activeMandates } from '../../src/lib/game/engine/career.ts';
import { ageAt } from '../../src/lib/game/engine/calendar.ts';

const content = loadContent();
const APPARATUS = content.balance.campaigns.apparatusGroup;

function play(state: GameState, steps: PlanStep[] = []): GameState {
	let current = state;
	for (let view = describePendingEvent(current, content); view;) {
		const choice = view.choices.find((entry) => entry.available)!;
		const chosen = transition(current, chooseEventCommand(view.instanceId, choice.id), content);
		if (!chosen.ok) throw new Error(chosen.error.message);
		current = chosen.state;
		view = describePendingEvent(current, content);
	}
	state = current;
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(result.error.message);
	expect(checkInvariants(result.state, content)).toEqual([]);
	return result.state;
}

/** Conseiller municipal de la majorité, avec cet appui de l'appareil. */
function councillor(seed: string, apparatus: number): GameState {
	const base = createGame({ seed }, content);
	return {
		...base,
		player: {
			...base.player,
			supports: { ...base.player.supports, [APPARATUS]: apparatus }
		},
		resources: { ...base.resources, politicalBudgetCents: 1_000_000 },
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
				portfolio: null
			}
		]
	};
}

/** Le maire quitte la vie publique ; la municipale est loin (pas de trêve). */
function mayorLeaves(state: GameState): GameState {
	const commune = state.world.commune!;
	const mayorId = commune.mayorId!;
	const later = (turn: number): number => turn + 24;
	return {
		...state,
		ballots: state.ballots.map((entry) =>
			entry.electionId === 'election.municipal'
				? {
						...entry,
						turn: later(entry.turn),
						filingClosesTurn: later(entry.filingClosesTurn)
					}
				: entry
		),
		characters: {
			...state.characters,
			[mayorId]: { ...state.characters[mayorId]!, status: 'retired', leftTurn: state.turn }
		}
	};
}

describe('couleur de la commune', () => {
	it('tire une commune déterministe, avec son maire nommé et ses dernières municipales', () => {
		const first = createGame({ seed: 'couleur' }, content);
		const again = createGame({ seed: 'couleur' }, content);
		expect(again.world.commune).toEqual(first.world.commune);
		const commune = first.world.commune!;
		const mayor = first.characters[commune.mayorId!]!;
		expect(mayor).toMatchObject({ status: 'active', partyId: commune.mayorPartyId });
		expect(mayor.tags).toContain('mayor');
		const shares = commune.lastElection.shares;
		expect(shares.reduce((sum, share) => sum + share.percent, 0)).toBe(100);
		expect(shares[0]?.partyId).toBe(commune.mayorPartyId);
		expect(commune.lastElection.turn).toBeLessThan(first.turn);
		expect(commune.mayorSince).toBeLessThanOrEqual(commune.lastElection.turn);
	});

	it('varie d’une partie à l’autre : bastions, villes tenues, percées et communes disputées', () => {
		const colours = new Set<string>();
		for (let index = 0; index < 80; index += 1) {
			const state = createGame({ seed: `couleur-${index}` }, content);
			const commune = state.world.commune!;
			colours.add(commune.colourId);
			if (commune.colourId === 'commune_colour.bastion') {
				// Le parti du bastion pèse plus lourd ici qu'au national.
				expect(commune.leanings[commune.colourPartyId!]).toBeGreaterThan(100);
				expect(commune.mayorPartyId).toBe(commune.colourPartyId);
			}
			if (commune.colourId === 'commune_colour.breakthrough') {
				expect(commune.mayorPartyId).not.toBe(commune.colourPartyId);
			}
		}
		expect([...colours].sort()).toEqual(
			content.territory.commune!.colours.map((colour) => colour.id).sort()
		);
	});

	it('pondère les parts nationales par le poids local, ramenées à 100', () => {
		const shares = localShares(
			[
				{ partyId: 'party.ps', percent: 30 },
				{ partyId: 'party.rpr', percent: 30 },
				{ partyId: 'party.pcf', percent: 40 }
			],
			{ leanings: { 'party.ps': 200, 'party.rpr': 50 } }
		);
		expect(shares.reduce((sum, share) => sum + share.percent, 0)).toBe(100);
		expect(shares[0]?.partyId).toBe('party.ps');
		expect(shares.find((share) => share.partyId === 'party.rpr')!.percent).toBeLessThan(15);
	});

	it('fait raccrocher d’office un maire trop âgé à la municipale suivante', () => {
		const state = createGame({ seed: 'couleur' }, content);
		const commune = state.world.commune!;
		const mayor = state.characters[commune.mayorId!]!;
		const old = content.territory.commune!.standDownAge;
		const ballotTurn = mayor.birthTurn + old * 4;
		expect(ageAt(mayor.birthTurn, ballotTurn)).toBeGreaterThanOrEqual(old);
		expect(drawStandDown(commune, state.characters, ballotTurn, 'x', content)).toBe(true);
	});
});

describe('succession du maire en cours de mandat', () => {
	it('élit le joueur bien placé : appareil et prétention affichée', () => {
		const start = councillor('succession', 100);
		const claimed = {
			...start,
			world: {
				...start.world,
				commune: {
					...start.world.commune!,
					successorClaim: content.territory.commune!.succession.claimMax
				}
			}
		};
		const state = play(mayorLeaves(claimed));
		expect(state.world.commune?.mayorId).toBeNull();
		expect(activeMandates(state.mandates).map((mandate) => mandate.mandateId)).toContain(
			'mandate.mayor'
		);
	});

	it('laisse la municipale du trimestre désigner le maire, même s’il est mort', () => {
		const start = councillor('succession', 100);
		const commune = start.world.commune!;
		const mayor = start.characters[commune.mayorId!]!;
		const characters = { ...start.characters, [mayor.id]: { ...mayor, status: 'dead' as const } };
		const turn = start.turn + 20;
		expect(mayorDeparture(commune, characters, turn, turn + 4, 's', content)).toBe('dead');
		expect(mayorDeparture(commune, characters, turn, turn, 's', content)).toBeNull();
	});

	it('élit le premier adjoint quand le joueur ne pèse pas', () => {
		const start = councillor('succession', 0);
		const departed = start.world.commune!.mayorId;
		const state = play(mayorLeaves(start));
		const mayorId = state.world.commune!.mayorId!;
		expect(mayorId).not.toBe(departed);
		expect(state.characters[mayorId]).toMatchObject({
			status: 'active',
			partyId: start.world.commune!.mayorPartyId
		});
		expect(activeMandates(state.mandates).map((mandate) => mandate.mandateId)).not.toContain(
			'mandate.mayor'
		);
	});

	it('« Se poser en successeur » fait monter la prétention, plafonnée', () => {
		const { claimPoints, claimMax } = content.territory.commune!.succession;
		let state = councillor('prétention', 20);
		const step: PlanStep = { kind: 'action', id: 'commune.claim_succession' };
		for (let index = 0; index < 4; index += 1) state = play(state, [step]);
		expect(state.world.commune!.successorClaim).toBe(Math.min(claimMax, claimPoints * 4));
	});

	it('n’ouvre la carte qu’à un membre de la majorité municipale', () => {
		const base = createGame({ seed: 'prétention' }, content);
		const result = transition(
			base,
			commitTurn({ steps: [{ kind: 'action', id: 'commune.claim_succession' }] }),
			content
		);
		expect(result.ok).toBe(false);
	});
});
