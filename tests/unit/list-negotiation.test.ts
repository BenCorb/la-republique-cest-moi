/**
 * Place sur une liste : rang de départ borné par les sièges espérés par la
 * liste, et carte « Négocier une meilleure place » (issue contrastée, B-24).
 */
import { describe, expect, it } from 'vitest';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	colistierRank,
	commitTurn,
	createGame,
	negotiableCampaigns,
	negotiatedRank,
	previewPlan,
	transition,
	type Campaign,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { quarterLog } from '../fixtures/content.ts';

const content = loadContent();
const NEGOTIATE: PlanStep = { kind: 'action', id: 'party.negotiate_list_rank' };
const unknown = { supports: {}, popularity: 0, partyId: 'party.ps' };

describe('rang de départ d’un colistier', () => {
	it('ne relègue plus un inconnu au-delà des sièges que sa liste peut espérer', () => {
		// Ancien calcul (sans part nationale) : 14e sur 33 sièges.
		expect(colistierRank(33, unknown, 0, 'party.ps', content)).toBe(14);
		// Grand parti (25 %) : 7e au pire ; petit parti (8 %) : 3e au pire.
		expect(colistierRank(33, unknown, 0, 'party.ps', content, 25)).toBe(7);
		expect(colistierRank(33, unknown, 0, 'party.ps', content, 8)).toBe(3);
		// Jamais tête de liste, et jamais plus loin que l'ancienne étendue.
		expect(colistierRank(33, unknown, 0, 'party.ps', content, 1)).toBe(2);
		expect(colistierRank(33, unknown, 0, 'party.ps', content, 90)).toBe(14);
	});

	it('rapproche de la tête de liste un colistier qui pèse dans le parti', () => {
		const weighty = { supports: { 'support.apparatus': 80 }, popularity: 60, partyId: 'party.ps' };
		expect(colistierRank(69, weighty, 100, 'party.ps', content, 30)).toBeLessThan(
			colistierRank(69, unknown, 0, 'party.ps', content, 30)
		);
	});
});

describe('renégociation de la place', () => {
	it('regagne une part de l’écart à la 2e place selon l’appui, doublée ou nulle selon l’issue', () => {
		// 22e, appui 40 : 25 % + 20 % = 45 % de 20 places, soit 9.
		expect(negotiatedRank(22, 40, null, content)).toBe(13);
		expect(negotiatedRank(22, 40, 'lucky', content)).toBe(4);
		expect(negotiatedRank(22, 40, 'flop', content)).toBe(22);
		// Appui nul : au moins une place, jamais devant la 2e.
		expect(negotiatedRank(3, 0, null, content)).toBe(2);
		expect(negotiatedRank(4, 100, 'lucky', content)).toBe(2);
		expect(negotiatedRank(2, 100, null, content)).toBe(2);
	});

	it('n’est ouverte qu’au colistier mal placé, avant la clôture des candidatures', () => {
		const state = colistier(22);
		expect(negotiableCampaigns(state, state.turn)).toHaveLength(1);
		const ballot = state.ballots.find((entry) => entry.ballotId === state.campaigns[0]!.ballotId)!;
		expect(negotiableCampaigns(state, ballot.filingClosesTurn + 1)).toHaveLength(0);
		expect(negotiableCampaigns(colistier(2), state.turn)).toHaveLength(0);
		const head = {
			...state,
			campaigns: state.campaigns.map((campaign) => ({ ...campaign, role: 'head' as const }))
		};
		expect(negotiableCampaigns(head, state.turn)).toHaveLength(0);
	});

	it('apparaît en carte de contexte et améliore le rang (ou non, après un raté)', () => {
		const view = projectView(colistier(22), [], content);
		const card = view.agenda.themes
			.flatMap((theme) => theme.cards)
			.find((entry) => entry.id === NEGOTIATE.id);
		expect(card).toMatchObject({ kind: 'context' });
		expect(card?.item.outcomeNote).toContain('places gagnées');
		const outcomes = new Set<string>();
		for (const seed of ['liste-a', 'liste-b', 'liste-c', 'liste-d', 'liste-e', 'liste-f']) {
			const state = colistier(22, seed);
			const preview = previewPlan(state, { steps: [NEGOTIATE] }, content);
			expect(preview.valid).toBe(true);
			const result = transition(state, commitTurn({ steps: [NEGOTIATE] }), content);
			if (!result.ok) throw new Error(result.error.message);
			const step = quarterLog(result).steps[0]!;
			const change = step.politics.find((entry) => entry.kind === 'listRank');
			expect(change).toMatchObject({ kind: 'listRank', from: 22 });
			const rank = result.state.campaigns[0]!.listRank;
			if (change?.kind === 'listRank') expect(change.to).toBe(rank);
			if (step.outcome === 'flop') expect(rank).toBe(22);
			else expect(rank).toBeLessThan(22);
			outcomes.add(step.outcome ?? 'normal');
			// Le déjeuner est payé quelle que soit l'issue.
			expect(step.changes).toContainEqual({ resource: 'politicalBudgetCents', delta: -10000 });
		}
		expect(outcomes.has('normal')).toBe(true);
	});

	it('est refusée sans place à négocier', () => {
		const state = createGame({ seed: 'sans-liste' }, content);
		const preview = previewPlan(state, { steps: [NEGOTIATE] }, content);
		expect(preview.valid).toBe(false);
	});
});

/** Partie au trimestre de départ, colistier sur la liste du PS aux prochaines municipales. */
function colistier(rank: number, seed = 'colistier'): GameState {
	const base = createGame({ seed }, content);
	const ballot = base.ballots.find(
		(entry) =>
			entry.electionId === 'election.municipal' &&
			entry.status === 'scheduled' &&
			entry.filingClosesTurn >= base.turn
	)!;
	const campaign: Campaign = {
		campaignId: 'campaign.1',
		ballotId: ballot.ballotId,
		electionId: ballot.electionId,
		declaredTurn: base.turn,
		partyId: 'party.ps',
		invested: true,
		preparation: 0,
		advanceCents: 0,
		opponentId: null,
		status: 'running',
		playerPercent: null,
		reason: null,
		role: 'colistier',
		listRank: rank,
		placementPending: false,
		resultTurn: null
	};
	return {
		...base,
		player: {
			...base.player,
			partyId: 'party.ps',
			affiliations: [{ partyId: 'party.ps', fromTurn: base.turn, toTurn: null }]
		},
		resources: { ...base.resources, influence: 40 },
		campaigns: [campaign]
	};
}
