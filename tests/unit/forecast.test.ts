import { describe, expect, it } from 'vitest';
import type { ActionDefinition, Content, Effect } from '../../src/lib/game/content/types.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	checkInvariants,
	commitTurn,
	createGame,
	forecastAction,
	forecastEffect,
	forecastReaders,
	previewPlan,
	transition,
	type ForecastReaders,
	type GameState,
	type StaffMember,
	type StepRecord
} from '../../src/lib/game/engine/index.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { fixtureContent } from '../fixtures/content.ts';

/** Effets incertains et prévision par l'entourage (B-12, D-03). */

const action = (id: string, effects: Effect[], extra: Partial<ActionDefinition> = {}) =>
	({
		id,
		label: id,
		description: 'Action de test.',
		timeCost: 10,
		maxPerTurn: 1,
		costs: [],
		effects,
		...extra
	}) satisfies ActionDefinition;

const meeting = action('test.meeting', [
	{ op: 'addResource', resource: 'influence', value: 4 },
	{ op: 'addSupport', group: 'support.members', value: 2 },
	{ op: 'addStat', stat: 'player.stress', value: 6 },
	{ op: 'addResource', resource: 'politicalBudgetCents', value: 100_000 },
	{ op: 'addStat', stat: 'player.exposure', value: 4 },
	{ op: 'addIndicator', indicator: 'economy', value: 1 }
]);
const paperwork = action(
	'test.paperwork',
	[{ op: 'addResource', resource: 'influence', value: 4 }],
	{ timeCost: 0, procedure: true }
);

const content: Content = {
	...fixtureContent,
	actions: { ...fixtureContent.actions, [meeting.id]: meeting, [paperwork.id]: paperwork },
	actionIds: [...fixtureContent.actionIds, meeting.id, paperwork.id],
	balance: {
		...fixtureContent.balance,
		forecast: {
			...fixtureContent.balance.forecast,
			spreadPercent: 50,
			minSpread: 1,
			moneyStepCents: 1_000,
			maxTighteningPercent: 75
		}
	}
};

const vacant: ForecastReaders = { 'post.aide': null, 'post.lawyer': null };
const expert = (competence: number): ForecastReaders => ({
	'post.aide': competence,
	'post.lawyer': null
});

function withAide(state: GameState, competence: number): GameState {
	const characterId = Object.keys(state.characters)[0]!;
	const member: StaffMember = {
		characterId,
		postId: 'post.aide',
		hiredTurn: state.turn - 1,
		missionId: 'mission.aide.budget',
		status: 'active',
		leftTurn: null,
		leaveReason: null,
		salaryCents: 0,
		bonusDueCents: 0,
		progressTenths: 0,
		reviewedCompetence: competence,
		reviewTurn: state.turn
	};
	return {
		...state,
		characters: {
			...state.characters,
			[characterId]: { ...state.characters[characterId]!, competence }
		},
		staff: [member]
	};
}

function play(state: GameState, ids: string[]): GameState {
	const result = transition(
		state,
		commitTurn({ steps: ids.map((id) => ({ kind: 'action', id })) }),
		content
	);
	if (!result.ok) throw new Error(result.error.message);
	return result.state;
}

/** Première étape du dernier trimestre résolu, au journal. */
function firstStep(state: GameState): StepRecord {
	const resolved = state.history.filter((entry) => entry.type === 'turn.resolved');
	const entry = resolved[resolved.length - 1];
	if (!entry || entry.type !== 'turn.resolved') throw new Error('Aucun trimestre résolu.');
	return entry.steps[0]!;
}

describe('fourchettes des effets', () => {
	it('élargit les effets chiffrés sans changer de signe et garde les autres exacts', () => {
		const ranges = forecastAction(meeting, vacant, content).map((forecast) =>
			forecast ? [forecast.min, forecast.max] : null
		);
		expect(ranges).toEqual([[2, 6], [1, 3], [3, 9], [50_000, 150_000], [2, 6], null]);
		const small = forecastEffect(
			{ op: 'addSupport', group: 'support.members', value: 1 },
			vacant,
			content
		);
		expect([small?.min, small?.max]).toEqual([0, 2]);
		const loss = forecastEffect(
			{ op: 'addResource', resource: 'influence', value: -1 },
			vacant,
			content
		);
		expect([loss?.min, loss?.max]).toEqual([-2, 0]);
	});

	it('garde exacts les pertes d’argent, les démarches et les fourchettes réduites à un point', () => {
		expect(
			forecastEffect(
				{ op: 'addResource', resource: 'personalCashCents', value: -50_000 },
				vacant,
				content
			)
		).toBeNull();
		expect(forecastAction(paperwork, vacant, content)).toEqual([null]);
		// Le catalogue de test n'élargit rien : ses effets fixes restent exacts.
		expect(
			forecastEffect({ op: 'addResource', resource: 'influence', value: 2 }, vacant, fixtureContent)
		).toBeNull();
	});

	it('garde une fourchette déclarée telle quelle', () => {
		const forecast = forecastEffect(
			{ op: 'addResourceRandom', resource: 'influence', min: -2, max: 4 },
			vacant,
			content
		);
		expect([forecast?.min, forecast?.max]).toEqual([-2, 4]);
	});

	it('resserre la fourchette vers le côté favorable selon la compétence', () => {
		const read = (competence: number) =>
			forecastAction(meeting, expert(competence), content).map((forecast) =>
				forecast ? [forecast.min, forecast.max] : null
			);
		// Compétence 0 : chiffrée mais entière.
		expect(read(0).slice(0, 5)).toEqual([
			[2, 6],
			[1, 3],
			[3, 9],
			[50_000, 150_000],
			[2, 6]
		]);
		// Compétence 100 : 75 % de l'écart retiré du côté défavorable ; l'exposition, vers le centre.
		expect(read(100).slice(0, 5)).toEqual([
			[5, 6],
			[3, 3],
			[3, 4],
			[125_000, 150_000],
			[3, 5]
		]);
		expect(forecastAction(meeting, expert(60), content)[0]).toMatchObject({
			postId: 'post.aide',
			competence: 60,
			min: 4,
			max: 6
		});
	});

	it('lit chaque grandeur par le titulaire en poste', () => {
		const state = withAide(createGame({ seed: 'lecteurs' }, content), 55);
		expect(forecastReaders(state.staff, state.characters, content)).toEqual({
			'post.aide': 55,
			'post.lawyer': null
		});
		const gone = { ...state, staff: [{ ...state.staff[0]!, status: 'left' as const }] };
		expect(forecastReaders(gone.staff, gone.characters, content)['post.aide']).toBeNull();
	});
});

describe('tirage des effets incertains', () => {
	it('tire dans la fourchette prévue, sans avancer le PRNG principal, de façon reproductible', () => {
		for (let seed = 0; seed < 60; seed += 1) {
			const start = createGame({ seed: `tirage-${seed}` }, content);
			const preview = previewPlan(start, { steps: [{ kind: 'action', id: meeting.id }] }, content);
			expect(preview.valid).toBe(true);
			const next = play(start, [meeting.id]);
			const step = firstStep(next);
			const influence = step.changes.find((change) => change.resource === 'influence')?.delta ?? 0;
			expect(influence).toBeGreaterThanOrEqual(2);
			expect(influence).toBeLessThanOrEqual(6);
			const budget = step.changes.find((change) => change.resource === 'politicalBudgetCents');
			expect((budget?.delta ?? 0) % 1_000).toBe(0);
			expect(checkInvariants(next)).toEqual([]);
			expect(play(start, [meeting.id])).toEqual(next);
		}
	});

	it('améliore le résultat réel avec la compétence du titulaire (affichage honnête)', () => {
		let without = 0;
		let withExpert = 0;
		for (let seed = 0; seed < 80; seed += 1) {
			const start = createGame({ seed: `competence-${seed}` }, content);
			const gain = (state: GameState): number => {
				const step = firstStep(play(state, [meeting.id]));
				return step.changes.find((change) => change.resource === 'influence')?.delta ?? 0;
			};
			const expertGain = gain(withAide(start, 100));
			expect(expertGain).toBeGreaterThanOrEqual(5);
			withExpert += expertGain;
			without += gain(start);
		}
		expect(withExpert).toBeGreaterThan(without);
	});
});

describe('projection des fourchettes', () => {
	const card = (view: ReturnType<typeof projectView>, id: string) =>
		view.actions.find((item) => item.id === id)!;

	it('montre la direction et l’intensité sans titulaire', () => {
		const state = createGame({ seed: 'vue' }, content);
		const item = card(projectView(state, [], content), meeting.id);
		expect(item.effectChips.slice(0, 3).map((chip) => chip.value)).toEqual(['↑↑', '↑↑', '↑↑']);
		expect(item.effectChips[2]!.sense).toBe('cost');
		expect(item.effectChips[0]!.text).toContain('non chiffré');
		expect(item.forecastNote).toContain('Sans titulaire, direction seulement : Assistance');
		// Les totaux du plan ne chiffrent pas une part non lue.
		const planned = projectView(state, [{ kind: 'action', id: meeting.id }], content);
		const influence = planned.plan.changeChips.find((chip) => chip.identity === 'influence')!;
		expect(influence.value).toBe('↑↑');
		const influenceView = planned.resources.find((resource) => resource.id === 'influence')!;
		expect(influenceView.forecast).toContain('non chiffré');
		// En-tête : mot de direction seul, sans flèche (l'icône la porte) ni détail.
		expect(influenceView.shortForecast).toBe('en nette hausse');
		expect(influenceView.forecastUnread).toBe(true);
		expect(influenceView.forecast).not.toMatch(/[↑↓↕]/u);
	});

	it('chiffre la fourchette resserrée avec un titulaire', () => {
		const state = withAide(createGame({ seed: 'vue' }, content), 100);
		const view = projectView(state, [{ kind: 'action', id: meeting.id }], content);
		const item = card(view, meeting.id);
		expect(item.effectChips[0]).toMatchObject({ value: '+5–6', variable: true });
		expect(item.forecastNote).toBe('Fourchettes chiffrées par : Assistance.');
		expect(view.plan.steps[0]!.chips.find((chip) => chip.identity === 'influence')!.value).toBe(
			'+5–6'
		);
	});

	it('rappelle le résultat de la dernière fois', () => {
		const start = createGame({ seed: 'souvenir' }, content);
		expect(card(projectView(start, [], content), meeting.id).lastTime).toBeNull();
		const next = play(start, [meeting.id]);
		const last = card(projectView(next, [], content), meeting.id).lastTime;
		expect(last?.turn).toMatch(/^T\d \d{4}$/);
		expect(last?.chips.some((chip) => chip.identity === 'influence')).toBe(true);
	});
});

describe('catalogue réel', () => {
	const real = loadContent();

	it('élargit les effets des activités du catalogue et lit chaque grandeur par un poste', () => {
		const readers = Object.fromEntries(Object.keys(real.posts).map((id) => [id, null]));
		const uncertain = real.actionIds.filter((id) =>
			forecastAction(real.actions[id]!, readers, real).some((forecast) => forecast !== null)
		);
		expect(uncertain.length).toBeGreaterThanOrEqual(80);
		for (const id of real.actionIds) {
			const forecasts = forecastAction(real.actions[id]!, readers, real);
			for (const forecast of forecasts) {
				if (!forecast) continue;
				expect(real.posts[forecast.postId]).toBeDefined();
				expect(forecast.min).toBeLessThan(forecast.max);
			}
		}
	});
});
