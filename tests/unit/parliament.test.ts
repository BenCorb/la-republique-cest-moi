import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { evaluateCondition } from '../../src/lib/game/engine/conditions.ts';
import { applyParliamentMove } from '../../src/lib/game/engine/parliament.ts';
import {
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	majoritySeats,
	parliamentEvents,
	resolveParliament,
	syncMatignon,
	type CareerParts,
	type GameState,
	type MandateInstance,
	type ParliamentState,
	transition
} from '../../src/lib/game/engine/index.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';
import { fixtureContent } from '../fixtures/content.ts';

const content = loadContent();
const rules = content.balance.parliament;

function seat(mandateId: string, index: number): MandateInstance {
	return {
		instanceId: `term.${index + 1}`,
		mandateId,
		startTurn: 0,
		access: mandateId === 'mandate.deputy' ? 'election' : 'nomination',
		status: 'active',
		endTurn: null,
		endReason: null,
		side: null,
		portfolio: null
	};
}

/** Député (ou Premier ministre) du parti au pouvoir, Assemblée à régler. */
function member(
	mandates: readonly string[],
	parliament: Partial<ParliamentState> = {},
	majority = true
): GameState {
	const base = createGame({ seed: 'parlement' }, content);
	const partyId = majority
		? base.world.governingPartyId
		: Object.keys(content.parties).find((id) => id !== base.world.governingPartyId)!;
	return {
		...base,
		player: {
			...base.player,
			partyId,
			popularity: 80,
			affiliations: [{ partyId, fromTurn: 0, toTurn: null }]
		},
		mandates: mandates.map((id, index) => seat(id, index)),
		world: { ...base.world, parliament: { ...base.world.parliament!, ...parliament } }
	};
}

function career(state: GameState): CareerParts {
	return {
		mandates: state.mandates,
		ballots: state.ballots,
		campaigns: state.campaigns,
		institutions: state.institutions,
		promises: state.promises,
		investitures: state.investitures,
		appointment: state.appointment
	};
}

function resolve(state: GameState, seed = 'graine', legislative = false) {
	return resolveParliament(
		{
			world: state.world,
			player: state.player,
			career: career(state),
			influence: state.resources.influence,
			legislative,
			turn: state.turn,
			seed
		},
		content
	);
}

/** Choix d'un événement bloquant du catalogue. */
function choicesOf(eventId: string) {
	const event = content.events[eventId]!;
	if (!('choices' in event)) throw new Error(`${eventId} n'est pas bloquant`);
	return event.choices;
}

const bill = (overrides: Partial<NonNullable<ParliamentState['bill']>> = {}) => ({
	billId: content.world.bills[0]!.id,
	tabledTurn: 0,
	voteTurn: 0,
	forced: false,
	obstructed: false,
	playerVote: null,
	...overrides
});

describe('Assemblée nationale (B-37)', () => {
	it('démarre avec une majorité et un premier texte inscrit plus tard', () => {
		const state = createGame({ seed: 'parlement' }, content);
		const parliament = state.world.parliament!;
		expect(parliament.cohesion).toBe(rules.cohesion.start);
		expect(parliament.bill).toBeNull();
		expect(parliament.nextBillTurn).toBeGreaterThan(state.turn);
		expect(majoritySeats(content)).toBe(289);
		// Sans textes au catalogue, pas d'Assemblée simulée.
		expect(createGame({ seed: 'x' }, fixtureContent).world.parliament).toBeUndefined();
	});

	it('adopte un texte quand la majorité est soudée, le rejette quand elle se défait', () => {
		const united = resolve(member(['mandate.deputy'], { cohesion: 90, bill: bill() }));
		const passed = united.world.parliament!.votes.at(-1)!;
		expect(passed.kind).toBe('bill');
		expect(passed.passed).toBe(true);
		expect(united.world.parliament!.bill).toBeNull();

		const divided = resolve(member(['mandate.deputy'], { cohesion: 5, bill: bill() }));
		const rejected = divided.world.parliament!.votes.find((vote) => vote.kind === 'rejected');
		expect(rejected?.passed).toBe(false);
	});

	it('enregistre le vote du député et le décompte autour de la majorité absolue', () => {
		const state = member(['mandate.deputy'], { bill: bill({ playerVote: 'against' }) });
		const vote = resolve(state).world.parliament!.votes.at(-1)!;
		expect(vote.playerVote).toBe('against');
	});

	it('l’obstruction recule le vote d’un trimestre, une seule fois', () => {
		const start = member(['mandate.deputy'], { bill: bill({ voteTurn: 4 }) }).world.parliament!;
		const once = applyParliamentMove(start, 'obstruct', 3, content)!;
		expect(once.bill?.voteTurn).toBe(5);
		expect(once.bill?.playerVote).toBe('against');
		expect(applyParliamentMove(once, 'obstruct', 3, content)!.bill?.voteTurn).toBe(5);
		// Sans texte, le geste est sans objet.
		expect(applyParliamentMove({ ...start, bill: null }, 'for', 3, content)).toBeNull();
	});

	it('le 49.3 du Premier ministre fait passer le texte et ouvre la censure dans la foulée', () => {
		const state = member(['mandate.deputy', 'mandate.prime_minister'], {
			cohesion: 90,
			bill: bill({ voteTurn: 9 })
		});
		const forced = applyParliamentMove(state.world.parliament!, 'force', state.turn, content)!;
		expect(forced.bill?.forced).toBe(true);
		const synced = syncMatignon(
			{ ...state.world, parliament: forced },
			state.mandates,
			state.turn
		).world;
		const outcome = resolve({ ...state, world: synced });
		const parliament = outcome.world.parliament!;
		expect(parliament.votes.some((vote) => vote.kind === 'forced' && vote.passed)).toBe(true);
		expect(parliament.votes.some((vote) => vote.kind === 'censure')).toBe(true);
		// Majorité soudée : la censure échoue, Matignon note un texte au 49.3.
		const record = parliament.matignon.at(-1)!;
		expect(record.forced).toBe(1);
		expect(record.censuresSurvived).toBe(1);
		expect(outcome.formation).toBe(false);
	});

	it('une censure votée renverse le gouvernement et termine les fonctions du Premier ministre', () => {
		const state = member(['mandate.deputy', 'mandate.prime_minister'], {
			cohesion: 5,
			censure: { turn: 0, cause: 'opposition', playerVote: null, defense: null }
		});
		const outcome = resolve(state);
		const pm = outcome.career.mandates.find(
			(mandate) => mandate.mandateId === 'mandate.prime_minister'
		)!;
		expect(pm.status).toBe('ended');
		expect(pm.endReason).toBe('censured');
		expect(outcome.excludePlayer).toBe(true);
		expect(outcome.changes.some((change) => change.kind === 'governmentFell')).toBe(true);
		// Le député reste député.
		expect(
			outcome.career.mandates.find((mandate) => mandate.mandateId === 'mandate.deputy')?.status
		).toBe('active');
		expect(outcome.world.parliament!.cohesion).toBe(rules.cohesion.afterFall);
	});

	it('la menace de dissolution transforme une chute en législatives anticipées', () => {
		const state = member(['mandate.deputy', 'mandate.prime_minister'], {
			cohesion: 5,
			censure: { turn: 0, cause: 'opposition', playerVote: null, defense: 'threaten' }
		});
		const outcome = resolve(state);
		expect(outcome.formation).toBe(false);
		expect(outcome.world.parliament!.dissolution).toEqual({ turn: 0, byPlayer: false });
		expect(
			outcome.changes.some((change) => change.kind === 'governmentFell' && change.dissolved)
		).toBe(true);
	});

	it('la dissolution demandée convoque des législatives et gèle l’Assemblée', () => {
		const state = member(['mandate.deputy', 'mandate.prime_minister'], { bill: bill() });
		const dissolved = applyParliamentMove(state.world.parliament!, 'dissolve', 0, content)!;
		const outcome = resolve({ ...state, world: { ...state.world, parliament: dissolved } });
		expect(outcome.world.parliament!.bill).toBeNull();
		expect(outcome.world.parliament!.votes).toHaveLength(0);
		expect(outcome.career.ballots.length).toBeGreaterThanOrEqual(state.ballots.length);
		// Les législatives remettent une Assemblée neuve ; le Premier ministre qui les gagne reste.
		const after = resolve(
			{ ...state, world: outcome.world, mandates: outcome.career.mandates },
			'graine',
			true
		);
		expect(after.keepPrimeMinister).toBe(true);
		expect(after.world.parliament!.dissolution).toBeNull();
		expect(after.world.parliament!.cohesion).toBe(rules.cohesion.formation);
	});

	it('la question de confiance gagnée ressoude la majorité et attend son délai', () => {
		const state = member(['mandate.deputy', 'mandate.prime_minister'], { cohesion: 80 });
		const asked = applyParliamentMove(state.world.parliament!, 'confidence', 0, content)!;
		expect(asked.nextConfidenceTurn).toBe(rules.confidenceCooldownTurns);
		const context = { ...state, world: { ...state.world, parliament: asked } };
		expect(
			evaluateCondition(context, { op: 'eq', stat: 'parliament.confidenceOpen', value: 1 })
		).toBe(false);
		const outcome = resolve(context);
		const vote = outcome.world.parliament!.votes.at(-1)!;
		expect(vote.kind).toBe('confidence');
		expect(vote.passed).toBe(true);
	});

	it('inscrit un nouveau texte et programme la décision du député au trimestre du vote', () => {
		const state = member(['mandate.deputy'], { nextBillTurn: 1 });
		const outcome = resolve(state);
		const tabled = outcome.world.parliament!.bill!;
		expect(tabled.voteTurn).toBe(1 + rules.voteLeadTurns);
		const events = parliamentEvents(
			state.player,
			state.mandates,
			outcome.world,
			tabled.voteTurn,
			false,
			content
		);
		expect(events.map((event) => event.eventId)).toEqual([rules.events.billMajority]);
		expect(events[0]!.actors.bill).toBe(tabled.billId);
		const opposition = member(['mandate.deputy'], {}, false);
		expect(
			parliamentEvents(
				opposition.player,
				opposition.mandates,
				outcome.world,
				tabled.voteTurn,
				false,
				content
			).map((event) => event.eventId)
		).toEqual([rules.events.billOpposition]);
	});

	it('demande sa défense au Premier ministre avant une censure, et sa suite après Matignon', () => {
		const state = member(['mandate.prime_minister'], {
			censure: { turn: 3, cause: 'opposition', playerVote: null, defense: null }
		});
		const ids = parliamentEvents(state.player, state.mandates, state.world, 3, true, content).map(
			(event) => event.eventId
		);
		expect(ids).toEqual([rules.events.censureDefense, rules.events.afterMatignon]);
	});

	it('joue la défense du Premier ministre de bout en bout', () => {
		let state = member(['mandate.prime_minister'], {
			cohesion: 70,
			censure: { turn: 1, cause: 'opposition', playerVote: null, defense: null }
		});
		// Pays stable : pas de remaniement qui renverrait le Premier ministre avant la censure.
		const steady = {
			...state.world,
			indicators: { ...state.world.indicators, stability: 80 }
		};
		state = { ...state, world: syncMatignon(steady, state.mandates, 0).world };
		const committed = transition(state, commitTurn(), content);
		expect(committed.ok).toBe(true);
		if (!committed.ok) return;
		let next = committed.state;
		const pending = next.events.pending.find(
			(instance) => instance.eventId === rules.events.censureDefense
		);
		expect(pending).toBeDefined();
		// Traite la file jusqu'à la défense, en prenant le premier choix ailleurs.
		while (next.phase === 'decision') {
			const head = next.events.pending[0]!;
			const choiceId =
				head.eventId === rules.events.censureDefense ? 'combat' : choicesOf(head.eventId)[0]!.id;
			const chosen = transition(next, chooseEventCommand(head.instanceId, choiceId), content);
			expect(chosen.ok).toBe(true);
			if (!chosen.ok) return;
			next = chosen.state;
		}
		expect(next.world.parliament!.censure?.defense).toBe('combat');
		expect(checkInvariants(next, content)).toEqual([]);
		expect(gameStateSchema.safeParse(next).error?.issues ?? []).toEqual([]);
		const view = projectView(next, [], content).parliament!;
		expect(view.censure?.yourPart).toContain('discours de combat');
		expect(view.matignon[0]?.current).toBe(true);
	});

	it('les mémoires après Matignon mettent fin à la carrière', () => {
		const state = member(['mandate.deputy']);
		const memoirs = choicesOf(rules.events.afterMatignon).find((choice) =>
			choice.effects.some((effect) => effect.op === 'retire')
		);
		expect(memoirs).toBeDefined();
		const queued: GameState = {
			...state,
			phase: 'decision',
			events: {
				...state.events,
				pending: [
					{
						instanceId: 'evt.matignon',
						eventId: rules.events.afterMatignon,
						turn: state.turn,
						actors: {}
					}
				]
			}
		};
		const chosen = transition(queued, chooseEventCommand('evt.matignon', memoirs!.id), content);
		expect(chosen.ok).toBe(true);
		if (!chosen.ok) return;
		expect(chosen.state.phase).toBe('ended');
		expect(chosen.state.end?.reason).toBe('retirement');
		expect(chosen.state.mandates.every((mandate) => mandate.status === 'ended')).toBe(true);
	});

	it('projette l’hémicycle sans dépasser le nombre de sièges', () => {
		const state = member(['mandate.deputy'], { cohesion: 30, bill: bill({ voteTurn: 2 }) });
		const view = projectView(state, [], content).parliament!;
		const { loyal, wavering, opposition, total } = view.seats;
		expect(loyal + wavering + opposition).toBe(total);
		expect(view.cohesionTone).toBe('danger');
		expect(view.bill?.title).toBeTruthy();
		expect(view.summary).toContain('en discussion');
	});
});
