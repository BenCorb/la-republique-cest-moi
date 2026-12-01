/**
 * Investiture et place sur la liste : un encarté que le parti ne suit pas pour
 * conduire la liste choisit (liste du parti, dissidence, renoncement) ; une place
 * demandée sur la liste de son parti se tranche (tête de liste si l'appareil
 * suit, sinon la place proposée). La note de cabinet en donne le résultat.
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

/** Partie au trimestre de départ, encarté au PS, avec cet appui de l'appareil. */
function member(apparatus: number, seed = 'place-liste'): GameState {
	const base = createGame({ seed }, content);
	return {
		...base,
		player: {
			...base.player,
			partyId: 'party.ps',
			affiliations: [{ partyId: 'party.ps', fromTurn: base.turn, toTurn: null }],
			supports: { ...base.player.supports, [APPARATUS]: apparatus }
		},
		resources: { ...base.resources, influence: 30, politicalBudgetCents: 1_000_000 }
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
		expect(decision.placement).toMatchObject({ partyLabel: 'PS', headOpen: false });
		expect(decision.placement?.rank).toBeGreaterThan(1);
		// Une seconde candidature en tête au même scrutin est refusée d'emblée.
		expect(candidacyAgain(refused, ballotId)).toBe(false);

		const offered = partyListOffer(
			refused.ballots.find((entry) => entry.ballotId === ballotId)!,
			'party.ps',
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
				partyId: 'party.ps',
				invested: true,
				listRank: offered,
				placementPending: false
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

describe('place demandée sur la liste de son parti', () => {
	it('laisse prendre la tête de liste quand l’appareil suit', () => {
		const start = member(NEED + 5);
		const asked = play(start, [join(municipal(start))]);
		expect(asked.campaigns[0]).toMatchObject({ role: 'colistier', placementPending: true });
		const view = describePendingEvent(asked, content)!;
		expect(view.eventId).toBe(content.balance.campaigns.investiture.listPlaceEvent);
		expect(view.choices.map((choice) => [choice.id, choice.available])).toEqual([
			['lead', true],
			['stay', true]
		]);
		const headed = choose(asked, 'lead');
		expect(headed.campaigns[0]).toMatchObject({
			role: 'head',
			listRank: 1,
			invested: true,
			placementPending: false
		});
	});

	it('garde la place proposée, la tête restant fermée sans l’appui de l’appareil', () => {
		const start = member(NEED - 5);
		const asked = play(start, [join(municipal(start))]);
		const rank = asked.campaigns[0]!.listRank;
		const view = describePendingEvent(asked, content)!;
		const head = view.choices.find((choice) => choice.id === 'lead')!;
		expect(head.available).toBe(false);
		expect(head.reason).toContain(`appui de l’appareil (${NEED})`);
		expect(projectView(asked, [], content).decision?.placement).toMatchObject({
			rank,
			headOpen: false
		});
		const kept = choose(asked, 'stay');
		expect(kept.campaigns[0]).toMatchObject({
			role: 'colistier',
			listRank: rank,
			placementPending: false
		});
		expect(kept.events.pending).toEqual([]);
	});

	it('ne demande rien à un candidat sans carte, accueilli sur une autre liste', () => {
		const base = createGame({ seed: 'sans-carte' }, content);
		const state = play(base, [join(municipal(base))]);
		expect(state.campaigns[0]).toMatchObject({ role: 'colistier', placementPending: false });
		expect(state.events.pending.map((instance) => instance.eventId)).not.toContain(
			content.balance.campaigns.investiture.listPlaceEvent
		);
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
				partyLabel: 'PS',
				status: 'pending'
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
