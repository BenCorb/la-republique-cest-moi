import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import type { CareerParts } from '../../src/lib/game/engine/career.ts';
import { agendaThemeOf } from '../../src/lib/game/engine/agenda.ts';
import { heldSince } from '../../src/lib/game/engine/commune.ts';
import { jobSalaryCents } from '../../src/lib/game/engine/employment.ts';
import { eligibleRandomEvents } from '../../src/lib/game/engine/events.ts';
import { createGame } from '../../src/lib/game/engine/index.ts';
import { restRelief } from '../../src/lib/game/engine/health.ts';
import {
	applyPromiseEffect,
	fightsFromOpposition,
	pledgeOutcomeEffects,
	settlementOutcome
} from '../../src/lib/game/engine/promises.ts';
import { rivalActionCosts } from '../../src/lib/game/engine/rivals.ts';
import type { GameState, MandateInstance, PromiseRecord } from '../../src/lib/game/engine/state.ts';

/** Règles issues du playtest de la bêta v3 (0.3.0, décisions du créateur du 4 décembre 2026). */
const content = loadContent();

describe('coups bas contre un rival', () => {
	const fabricate = content.actions['rival.fabricate']!;

	it('se paient sur l’argent personnel', () => {
		for (const id of ['rival.investigate', 'rival.rally', 'rival.fabricate']) {
			const costs = content.actions[id]!.costs.map((cost) => cost.resource);
			expect(costs).not.toContain('politicalBudgetCents');
			expect(costs).toContain('personalCashCents');
		}
	});

	it('coûtent plus d’influence face à un rival qui pèse, jamais moins que la base', () => {
		const base = fabricate.costs.find((cost) => cost.resource === 'influence')!.amount;
		const influence = (clout: number, arena: 'local' | 'party' | 'national') =>
			rivalActionCosts(fabricate.costs, { clout, arena }, content).find(
				(cost) => cost.resource === 'influence'
			)!.amount;
		expect(influence(5, 'local')).toBe(base);
		expect(influence(60, 'local')).toBeGreaterThan(base);
		expect(influence(60, 'national')).toBeGreaterThan(influence(60, 'local'));
		expect(influence(90, 'local')).toBeGreaterThan(influence(40, 'local'));
		expect(influence(73, 'party') % content.rivals.rules.influenceCost.step).toBe(0);
		// L'argent ne bouge pas, et sans rival ciblé la carte garde son coût de base.
		const money = (costs: readonly { resource: string; amount: number }[]) =>
			costs.find((cost) => cost.resource === 'personalCashCents')!.amount;
		expect(
			money(rivalActionCosts(fabricate.costs, { clout: 90, arena: 'national' }, content))
		).toBe(money(fabricate.costs));
		expect(rivalActionCosts(fabricate.costs, null, content)).toBe(fabricate.costs);
	});
});

describe('mi-temps et train de vie', () => {
	it('garantit un salaire plancher au mi-temps, sans dépasser le temps plein', () => {
		const floor = content.wealth.employment.halfTimeMinSalaryCents;
		const jobs = Object.values(content.jobs);
		for (const job of jobs) {
			const half = jobSalaryCents({ jobId: job.id, schedule: 'half' }, content);
			expect(half).toBeLessThanOrEqual(job.salaryCents);
			expect(half).toBeGreaterThanOrEqual(Math.min(floor, job.salaryCents));
		}
	});

	it('fait payer chaque cran de train de vie en stress apaisé', () => {
		const stress = (id: string) => content.lifestyles[id]!.stressPerTurn;
		expect(stress('lifestyle.modest')).toBe(-4);
		expect(stress('lifestyle.comfortable')).toBe(-6);
		expect(stress('lifestyle.lavish')).toBe(-9);
	});
});

describe('temps libre', () => {
	it('repose d’un point de stress par tranche de 5 points laissés vides', () => {
		const wellbeing = content.balance.wellbeing;
		expect(content.actions['personal.rest']).toBeUndefined();
		expect(restRelief(0, wellbeing)).toBe(0);
		expect(restRelief(4, wellbeing)).toBe(0);
		expect(restRelief(5, wellbeing)).toBe(1);
		expect(restRelief(27, wellbeing)).toBe(5);
		expect(restRelief(-10, wellbeing)).toBe(0);
	});

	it('reste moins rentable que les cartes qui apaisent', () => {
		const wellbeing = content.balance.wellbeing;
		// Le bilan de santé soigne la santé, pas le stress.
		const calming = Object.values(content.actions).filter(
			(action) =>
				action.category === 'personal' &&
				action.id !== 'personal.checkup' &&
				action.timeCost > 0 &&
				action.effects.some(
					(effect) => effect.op === 'addStat' && effect.stat === 'player.stress' && effect.value < 0
				)
		);
		expect(calming.length).toBeGreaterThan(0);
		for (const action of calming) {
			const relief = -action.effects.reduce(
				(total, effect) =>
					effect.op === 'addStat' && effect.stat === 'player.stress' ? total + effect.value : total,
				0
			);
			expect(relief).toBeGreaterThanOrEqual(restRelief(action.timeCost, wellbeing));
		}
	});
});

describe('promesses d’un élu d’opposition', () => {
	const promiseId = 'promise.tax_cut.municipal';
	const councillor = (side: 'majority' | 'opposition'): MandateInstance => ({
		instanceId: 'term.1',
		mandateId: 'mandate.municipal_councillor',
		startTurn: 4,
		access: 'election',
		status: 'active',
		endTurn: null,
		endReason: null,
		side,
		portfolio: null
	});
	const pledge: PromiseRecord = {
		pledgeId: 'pledge.1',
		promiseId,
		campaignId: 'campaign.1',
		announcedTurn: 2,
		status: 'in_progress',
		progress: 90,
		amended: false,
		leverHeld: false,
		fight: true,
		dueTurn: 30,
		closedTurn: null,
		recalls: 0,
		lastRecalledTurn: null
	};
	const career = (side: 'majority' | 'opposition', promises: PromiseRecord[] = []): CareerParts =>
		({ mandates: [councillor(side)], promises, campaigns: [] }) as unknown as CareerParts;

	it('devient un combat dans l’opposition municipale seulement', () => {
		expect(fightsFromOpposition(promiseId, career('opposition'), content)).toBe(true);
		expect(fightsFromOpposition(promiseId, career('majority'), content)).toBe(false);
	});

	it('avance avec les cartes d’opposition et peut être tenu', () => {
		const question = content.actions['mandate.council_question']!;
		const advance = question.effects.find((effect) => effect.op === 'advancePromise')!;
		expect(advance).toBeDefined();
		const other: PromiseRecord = { ...pledge, pledgeId: 'pledge.2', fight: false, progress: 0 };
		const { parts } = applyPromiseEffect(
			advance,
			career('opposition', [pledge, other]),
			10,
			null,
			content
		);
		expect(parts.promises[0]!.progress).toBe(100);
		// Une promesse ordinaire n'avance pas avec une carte d'opposition.
		expect(parts.promises[1]!.progress).toBe(0);
		expect(settlementOutcome(parts.promises[0]!, content)).toBe('kept');
	});

	it('tenu, il rapporte deux fois moins qu’une promesse réalisée', () => {
		const full = pledgeOutcomeEffects({ promiseId, fight: false }, 'kept', content);
		const half = pledgeOutcomeEffects({ promiseId, fight: true }, 'kept', content);
		expect(half).toHaveLength(full.length);
		full.forEach((effect, index) => {
			const value = (effect as { value: number }).value;
			expect((half[index] as { value: number }).value).toBe(
				Math.sign(value) * Math.max(1, Math.round(Math.abs(value) / 2))
			);
		});
	});
});

describe('mairie tenue par un parti', () => {
	it('garde la date du parti quand le maire change sans changer d’étiquette', () => {
		const commune = { mayorPartyId: 'party.rpr', partySince: -120 };
		expect(heldSince(commune, 'party.rpr', 12)).toBe(-120);
		expect(heldSince(commune, 'party.ps', 12)).toBe(12);
		expect(heldSince(commune, null, 12)).toBe(12);
	});
});

describe('repos dans la prévision du trimestre', () => {
	it('compte le temps vide en repos, prévu comme résolu', async () => {
		const { createGame, previewPlan, transition, commitTurn } =
			await import('../../src/lib/game/engine/index.ts');
		const base = createGame({ seed: 'repos-libre' }, content);
		// Assez de stress pour que le repos ne bute pas sur zéro.
		const state = { ...base, player: { ...base.player, stress: 60 } };
		const restOf = (steps: { kind: 'action'; id: string }[]) => {
			const preview = previewPlan(state, { steps }, content);
			const free = preview.timeAvailable - preview.timeUsed;
			const rest = preview.wellbeing.contributions.filter((entry) => entry.source === 'rest');
			return { preview, free, rest: rest.reduce((total, entry) => total + entry.delta, 0) };
		};
		const empty = restOf([]);
		expect(empty.free).toBeGreaterThanOrEqual(5);
		expect(empty.rest).toBe(-restRelief(empty.free, content.balance.wellbeing));
		const busy = restOf([{ kind: 'action', id: 'personal.family_dinner' }]);
		expect(busy.rest).toBe(-restRelief(busy.free, content.balance.wellbeing));
		expect(busy.rest).toBeGreaterThan(empty.rest);
		// La résolution applique exactement la prévision.
		const result = transition(state, commitTurn({ steps: [] }), content);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.state.player.stress).toBe(empty.preview.wellbeing.stress);
	});
});

describe('interface du playtest 0.3.0 (B-39)', () => {
	it('nomme le camp au conseil municipal, sans répéter la commune dans l’en-tête', async () => {
		const { createGame } = await import('../../src/lib/game/engine/index.ts');
		const { projectView } = await import('../../src/lib/game/app/view-model.ts');
		const base = createGame({ seed: 'b39-conseil', identity: { gender: 'female' } }, content);
		const seat = (side: 'majority' | 'opposition') => ({
			...base,
			mandates: [
				{
					instanceId: 'term.1',
					mandateId: 'mandate.municipal_councillor',
					startTurn: 0,
					access: 'election' as const,
					status: 'active' as const,
					endTurn: null,
					endReason: null,
					side,
					portfolio: null
				}
			]
		});
		const town = base.player.territory.homeTown.name;
		const opposition = projectView(seat('opposition'), [], content).career;
		expect(opposition.headline).toEqual({
			label: 'Élue d’opposition au conseil municipal',
			more: 0
		});
		expect(opposition.mandates[0]!.label).toBe(`Élue d’opposition au conseil municipal (${town})`);
		expect(projectView(seat('majority'), [], content).career.headline.label).toBe(
			'Élue de la majorité municipale'
		);
	});

	it('montre le temps vide en repos dans le plan, et les soutiens qui ont bougé dans la note', async () => {
		const { createGame, transition, commitTurn } =
			await import('../../src/lib/game/engine/index.ts');
		const { projectView } = await import('../../src/lib/game/app/view-model.ts');
		const base = createGame({ seed: 'b39-note' }, content);
		const stressed = { ...base, player: { ...base.player, stress: 50 } };
		const plan = projectView(stressed, [], content).plan;
		expect(plan.rest.points).toBe(plan.timeAvailable - plan.timeUsed);
		expect(plan.rest.stress).toBe(restRelief(plan.rest.points, content.balance.wellbeing));

		let state = base;
		for (let turn = 0; turn < 3; turn += 1) {
			const result = transition(
				state,
				commitTurn({ steps: [{ kind: 'action', id: 'network.meet_officials' }] }),
				content
			);
			if (!result.ok) throw new Error(result.error.message);
			state = result.state;
			if (state.phase !== 'planning') break;
		}
		const quarters = state.history.filter((entry) => entry.type === 'turn.resolved');
		const note = projectView(state, [], content).quarterNote!;
		const before = quarters.at(-2)!.supportSnapshot;
		const after = quarters.at(-1)!.supportSnapshot;
		const moved = content.supportGroupIds.filter((id) => before[id] !== after[id]);
		expect(note.supports.map((tile) => tile.identity)).toEqual(moved);
	});
});

describe('événements de milieu et de fin de carrière (B-40)', () => {
	const base = createGame({ seed: 'fin-de-carriere' }, content);
	const term = (index: number, mandateId: string): MandateInstance => ({
		instanceId: `term.${index}`,
		mandateId,
		startTurn: 0,
		access: 'election',
		status: 'active',
		endTurn: null,
		endReason: null,
		side: null,
		portfolio: null
	});
	const holding = (...mandateIds: string[]): GameState => ({
		...base,
		mandates: mandateIds.map((mandateId, index) => term(index + 1, mandateId))
	});

	it('ouvre aux élus en place les événements de leur fonction', () => {
		// Couverture ciblée : les carrières simulées du scénario catalogue siègent rarement
		// à l'Assemblée et tirent parmi de nombreux événements de maire.
		const mayor = eligibleRandomEvents(
			holding('mandate.municipal_councillor', 'mandate.mayor'),
			content
		);
		expect(mayor).toContain('seasoned.mayor_class_closure');
		expect(mayor).not.toContain('seasoned.deputy_attendance');
		const deputy = eligibleRandomEvents(holding('mandate.deputy'), content);
		expect(deputy).toContain('seasoned.deputy_attendance');
		expect(deputy).not.toContain('seasoned.mayor_class_closure');
		expect(eligibleRandomEvents(base, content).some((id) => id.startsWith('seasoned.'))).toBe(
			false
		);
	});

	it('donne à chaque thème de petite taille au moins 25 cartes', () => {
		for (const theme of ['field', 'party', 'media', 'network', 'team']) {
			const cards = content.actionIds.filter(
				(id) => content.actions[id]!.card && agendaThemeOf(content.actions[id], content) === theme
			);
			expect(cards.length, theme).toBeGreaterThanOrEqual(25);
		}
		for (const theme of content.agendaThemes) {
			expect(theme.outcomes?.lucky.length ?? 0).toBeGreaterThanOrEqual(12);
			expect(theme.outcomes?.flop.length ?? 0).toBeGreaterThanOrEqual(12);
		}
	});
});
