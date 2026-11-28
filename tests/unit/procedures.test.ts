/**
 * Démarches sans temps (B-05, D-02, D-08) : règles du moteur.
 * Contenu figé (`test.procedure`) pour l'ordre et la concordance, catalogue réel
 * pour la retraite et les démarches de jeu.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	carryOverPlan,
	commitTurn,
	createGame,
	isProcedure,
	previewPlan,
	resolutionOrder,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { fixtureContent, quarterLog } from '../fixtures/content.ts';

const act = (id: string): PlanStep => ({ kind: 'action', id });
const procedure = act('test.procedure');

function game(): GameState {
	// Budget initial de 10 000 c : « Dépense lourde » (20 000 c) ne passe qu'après la démarche.
	return createGame({ seed: 'demarches' }, fixtureContent);
}

describe('démarches sans temps (B-05)', () => {
	it('ne consomme aucun temps, même avec un plan plein', () => {
		// 100 points d'activités : la démarche reste possible.
		const steps = [
			act('test.fixed'),
			act('test.fixed'),
			act('test.earn'),
			act('test.random'),
			act('test.random'),
			act('test.random')
		];
		const full = previewPlan(game(), { steps }, fixtureContent);
		expect(full.timeRemaining).toBe(0);
		const preview = previewPlan(game(), { steps: [...steps, procedure] }, fixtureContent);
		expect(preview.valid).toBe(true);
		expect(preview.timeUsed).toBe(100);
		expect(preview.steps.at(-1)).toMatchObject({ id: 'test.procedure', timeCost: 0, issues: [] });
	});

	it('s’applique avant les activités, quelle que soit sa place dans le plan', () => {
		const steps = [act('test.expensive'), procedure];
		expect(isProcedure(procedure, fixtureContent)).toBe(true);
		expect(isProcedure(act('test.expensive'), fixtureContent)).toBe(false);
		expect(resolutionOrder(steps, fixtureContent)).toEqual([1, 0]);
		// Le budget apporté par la démarche finance l'activité placée avant elle.
		const preview = previewPlan(game(), { steps }, fixtureContent);
		expect(preview.valid).toBe(true);
		expect(preview.steps.map((step) => step.id)).toEqual(['test.expensive', 'test.procedure']);
		const result = transition(game(), commitTurn({ steps }), fixtureContent);
		if (!result.ok) throw new Error(result.error.message);
		expect(quarterLog(result).steps.map((step) => step.id)).toEqual([
			'test.procedure',
			'test.expensive'
		]);
	});

	it('prévoit exactement les coûts prélevés à la résolution', () => {
		const state = game();
		const preview = previewPlan(state, { steps: [procedure] }, fixtureContent);
		const result = transition(state, commitTurn({ steps: [procedure] }), fixtureContent);
		if (!result.ok) throw new Error(result.error.message);
		const record = quarterLog(result).steps[0]!;
		expect(record.changes).toEqual([
			{ resource: 'politicalBudgetCents', delta: 50_000 },
			{ resource: 'personalCashCents', delta: -50_000 }
		]);
		expect(preview.steps[0]?.costs).toEqual([{ resource: 'personalCashCents', amount: 50_000 }]);
		expect(preview.resourceChanges.personalCashCents.min).toBe(
			result.state.resources.personalCashCents - state.resources.personalCashCents
		);
	});

	it('se refuse comme une activité : même validation pour la prévision et la résolution', () => {
		const poor = { ...game(), resources: { ...game().resources, personalCashCents: 0 } };
		const preview = previewPlan(poor, { steps: [procedure] }, fixtureContent);
		expect(preview.issues.map((issue) => issue.code)).toEqual(['insufficient_resource']);
		const result = transition(poor, commitTurn({ steps: [procedure] }), fixtureContent);
		expect(result.ok).toBe(false);
		expect(result.state).toBe(poor);
	});

	it('ne s’épingle pas et n’est jamais reconduite', () => {
		const pinned: PlanStep = { ...procedure, pinned: true };
		expect(previewPlan(game(), { steps: [pinned] }, fixtureContent).issues).toMatchObject([
			{ index: 0, code: 'invalid_plan' }
		]);
		const kept: PlanStep = { kind: 'action', id: 'test.random', pinned: true };
		const carried = carryOverPlan(game(), { steps: [procedure, pinned, kept] }, fixtureContent);
		expect(carried.plan.steps).toEqual([kept]);
		expect(carried.expired).toEqual([procedure, pinned]);
	});
});

describe('démarches du catalogue réel (B-05)', () => {
	const content = loadContent();

	it('marque les démarches de D-02 et D-08, sans temps', () => {
		const procedures = content.actionIds.filter((id) => content.actions[id]?.procedure);
		expect(procedures).toEqual(
			expect.arrayContaining([
				'party.join',
				'party.leave',
				'party.motion_dissident',
				'campaign.declare',
				'campaign.join_list',
				'campaign.request_investiture',
				'campaign.pledge',
				'staff.hire',
				'staff.dismiss',
				'lifestyle.adopt_modest',
				'wealth.sell',
				'personal.donate',
				'mandate.resign',
				'personal.retire'
			])
		);
		for (const id of procedures) expect(content.actions[id]?.timeCost).toBe(0);
		// « Préparer une réforme » reste une activité (D-06).
		expect(content.actions['mandate.prepare_reform']?.procedure).toBeUndefined();
	});

	it('annonce la retraite sans temps, même avec un plan plein (D-08)', () => {
		const state = createGame({ seed: 'retraite-pleine' }, content);
		const rest = act('personal.rest');
		const filler = [rest, act('personal.vacation'), act('activism.leaflets')];
		const base = previewPlan(state, { steps: filler }, content);
		const retire = act('personal.retire');
		const preview = previewPlan(state, { steps: [...filler, retire] }, content);
		expect(preview.timeUsed).toBe(base.timeUsed);
		expect(preview.steps.at(-1)?.issues).toEqual([]);
	});
});
