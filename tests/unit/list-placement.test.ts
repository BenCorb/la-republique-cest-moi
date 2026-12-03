/**
 * Investiture et place sur la liste : un encarté que le parti ne suit pas pour
 * conduire la liste choisit (liste du parti, dissidence, renoncement). Aux
 * municipales (B-32), une seule porte vers la tête, « Conduire sa liste » : un
 * grand parti ne la confie pas à un inconnu, un maire sortant du parti garde la
 * sienne ; une place demandée sur la liste ne propose plus la tête. La note de
 * cabinet en donne le résultat.
 */
import { describe, expect, it } from 'vitest';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	careerEffectIssue,
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	partyListOffer,
	previewPlan,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';

const content = loadContent();
const APPARATUS = content.balance.campaigns.apparatusGroup;
const NEED = content.balance.campaigns.investitureMinApparatus;

/**
 * Partie au trimestre de départ, encarté (petit parti par défaut), avec cet appui
 * de l'appareil ; le maire sortant est d'un autre parti et se représente.
 */
function member(apparatus: number, seed = 'place-liste', partyId = 'party.udf'): GameState {
	const base = createGame({ seed }, content);
	return withMayor(
		{
			...base,
			player: {
				...base.player,
				partyId,
				affiliations: [{ partyId, fromTurn: base.turn, toTurn: null }],
				supports: { ...base.player.supports, [APPARATUS]: apparatus }
			},
			resources: { ...base.resources, influence: 30, politicalBudgetCents: 1_000_000 }
		},
		partyId === 'party.rpr' ? 'party.ps' : 'party.rpr'
	);
}

/** Maire sortant de ce parti, qui se représente ou non. */
function withMayor(state: GameState, partyId: string, standsDown = false): GameState {
	const commune = state.world.commune!;
	const mayorId = commune.mayorId!;
	return {
		...state,
		world: {
			...state.world,
			commune: { ...commune, mayorPartyId: partyId, mayorStandsDown: standsDown }
		},
		characters: { ...state.characters, [mayorId]: { ...state.characters[mayorId]!, partyId } }
	};
}

/** Conseiller municipal sortant (siège de la majorité depuis 1995). */
function sortant(state: GameState): GameState {
	return {
		...state,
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

function municipal(state: GameState): string {
	return state.ballots.find(
		(entry) =>
			entry.electionId === 'election.municipal' &&
			entry.status === 'scheduled' &&
			entry.filingClosesTurn >= state.turn
	)!.ballotId;
}

function play(state: GameState, steps: PlanStep[]): GameState {
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(result.error.message);
	expect(checkInvariants(result.state, content)).toEqual([]);
	return result.state;
}

function choose(state: GameState, choiceId: string): GameState {
	const view = describePendingEvent(state, content)!;
	const result = transition(state, chooseEventCommand(view.instanceId, choiceId), content);
	if (!result.ok) throw new Error(result.error.message);
	expect(checkInvariants(result.state, content)).toEqual([]);
	return result.state;
}

const lead = (ballotId: string): PlanStep => ({
	kind: 'action',
	id: 'campaign.declare',
	target: ballotId
});
const join = (ballotId: string): PlanStep => ({
	kind: 'action',
	id: 'campaign.join_list',
	target: ballotId
});

describe('conduire la liste sans l’appui du parti', () => {
	it('fait trancher le parti en fin de trimestre, puis propose la liste du parti ou la dissidence', () => {
		const start = member(NEED - 5);
		const ballotId = municipal(start);
		const refused = play(start, [lead(ballotId)]);
		expect(refused.campaigns).toEqual([]);
		expect(refused.investitures).toEqual([
			expect.objectContaining({ ballotId, status: 'refused' })
		]);
		expect(refused.investitures[0]!.reasons[0]).toContain(`il en faut ${NEED}`);
		const view = describePendingEvent(refused, content)!;
		expect(view.eventId).toBe(content.balance.campaigns.investiture.refusedEvent);
		expect(view.choices.map((choice) => [choice.id, choice.available])).toEqual([
			['renounce', true],
			['join', true],
			['dissident', true]
		]);
		// La décision montre la place proposée sur la liste du parti.
		const decision = projectView(refused, [], content).decision!;
		expect(decision.placement).toMatchObject({ partyLabel: 'UDF', headOpen: false });
		expect(decision.placement?.rank).toBeGreaterThan(1);
		// Une seconde candidature en tête au même scrutin est refusée d'emblée.
		expect(candidacyAgain(refused, ballotId)).toBe(false);

		const offered = partyListOffer(
			refused.ballots.find((entry) => entry.ballotId === ballotId)!,
			'party.udf',
			refused.player,
			refused.resources.influence,
			refused.world,
			content
		);
		const joined = choose(refused, 'join');
		expect(joined.investitures[0]?.status).toBe('joined');
		expect(joined.campaigns).toEqual([
			expect.objectContaining({
				ballotId,
				role: 'colistier',
				partyId: 'party.udf',
				invested: true,
				listRank: offered
			})
		]);
		expect(joined.player.supports[APPARATUS]).toBe(refused.player.supports[APPARATUS]);
	});

	it('part en dissidence : tête de sa propre liste, sans investiture, appareil fâché', () => {
		const start = member(NEED - 5);
		const refused = play(start, [lead(municipal(start))]);
		const dissident = choose(refused, 'dissident');
		expect(dissident.investitures[0]?.status).toBe('dissident');
		expect(dissident.campaigns[0]).toMatchObject({ role: 'head', listRank: 1, invested: false });
		expect(dissident.player.supports[APPARATUS]).toBe(
			refused.player.supports[APPARATUS]! - content.balance.campaigns.investiture.dissidentApparatus
		);
	});

	it('conduit la liste d’emblée quand l’appareil suit', () => {
		const start = member(NEED + 5);
		const state = play(start, [lead(municipal(start))]);
		expect(state.investitures).toEqual([]);
		expect(state.campaigns[0]).toMatchObject({ role: 'head', invested: true });
	});

	it('n’offre pas de liste à rejoindre à un scrutin uninominal', () => {
		const start = member(0);
		const legislative = start.ballots.find(
			(entry) => entry.electionId === 'election.legislative' && entry.status === 'scheduled'
		)!;
		const parts = {
			mandates: start.mandates,
			ballots: start.ballots,
			campaigns: start.campaigns,
			institutions: start.institutions,
			promises: start.promises,
			appointment: start.appointment,
			investitures: [
				{
					requestId: 'investiture.1',
					ballotId: legislative.ballotId,
					electionId: legislative.electionId,
					partyId: 'party.ps',
					requestedTurn: start.turn,
					status: 'refused' as const,
					resolvedTurn: start.turn,
					reasons: []
				}
			]
		};
		expect(
			careerEffectIssue(
				{ op: 'investitureDecision', decision: 'join' },
				parts,
				content,
				start.player,
				start.turn
			)
		).toContain('pas de liste');
	});
});

describe('grand parti et maire sortant (B-32)', () => {
	it('fige les grands partis à l’ouverture de la campagne', () => {
		const start = member(NEED + 5);
		const ballot = start.ballots.find((entry) => entry.ballotId === municipal(start))!;
		expect(ballot.bigParties).toEqual(expect.arrayContaining(['party.ps', 'party.rpr']));
		expect(ballot.bigParties).not.toContain('party.udf');
	});

	it('refuse la tête d’une liste de grand parti à un inconnu, la laisse au conseiller sortant', () => {
		const start = member(NEED + 5, 'place-liste', 'party.ps');
		const refused = play(start, [lead(municipal(start))]);
		expect(refused.campaigns).toEqual([]);
		expect(refused.investitures[0]).toMatchObject({ status: 'refused' });
		expect(refused.investitures[0]!.reasons[0]).toContain('grand parti, le PS');
		const seated = play(sortant(start), [lead(municipal(start))]);
		expect(seated.investitures).toEqual([]);
		expect(seated.campaigns[0]).toMatchObject({ role: 'head', invested: true });
	});

	it('laisse la tête au maire sortant du parti, sauf s’il ne se représente pas', () => {
		const start = withMayor(sortant(member(NEED + 5)), 'party.udf');
		const refused = play(start, [lead(municipal(start))]);
		expect(refused.investitures[0]!.reasons[0]).toContain('maire sortant');
		const open = play(withMayor(start, 'party.udf', true), [lead(municipal(start))]);
		expect(open.campaigns[0]).toMatchObject({ role: 'head', invested: true });
	});
});

describe('place demandée sur la liste de son parti', () => {
	it('ne propose plus la tête : la place est prise, sans décision', () => {
		const start = member(NEED + 5);
		const asked = play(start, [join(municipal(start))]);
		expect(asked.campaigns[0]).toMatchObject({ role: 'colistier', invested: true });
		expect(asked.campaigns[0]!.listRank).toBeGreaterThan(1);
		expect(asked.events.pending).toEqual([]);
	});

	it('accueille un candidat sans carte sur une autre liste, sans décision', () => {
		const base = createGame({ seed: 'sans-carte' }, content);
		const state = play(base, [join(municipal(base))]);
		expect(state.campaigns[0]).toMatchObject({ role: 'colistier' });
		expect(state.events.pending).toEqual([]);
	});
});

describe('note de cabinet', () => {
	it('affiche le rang sur la liste et l’investiture dans une fiche de candidature', () => {
		const start = member(NEED - 5);
		const asked = play(start, [join(municipal(start))]);
		const note = projectView(asked, [], content).quarterNote!;
		const rank = asked.campaigns[0]!.listRank;
		expect(note.candidacies).toEqual([
			expect.objectContaining({
				rankLabel: `${rank}e`,
				partyLabel: 'UDF',
				status: 'invested'
			})
		]);
	});

	it('annonce le refus du parti et la décision qui suit', () => {
		const start = member(NEED - 5);
		const refused = play(start, [lead(municipal(start))]);
		const note = projectView(refused, [], content).quarterNote!;
		expect(note.candidacies).toEqual([
			expect.objectContaining({ rankLabel: null, status: 'refused' })
		]);
	});
});

function candidacyAgain(state: GameState, ballotId: string): boolean {
	return previewPlan(state, { steps: [lead(ballotId)] }, content).valid;
}
