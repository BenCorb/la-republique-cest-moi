/**
 * Emploi (B-10, décision D-05) : mi-temps et plein temps réservés comme un
 * mandat, préavis d'un trimestre, offres selon le parcours, emplois de
 * complaisance et fait d'emploi fictif, fin à la nomination au gouvernement.
 * Contenu figé (`fixtureContent`) pour les règles, catalogue réel pour les
 * missions ponctuelles et la validation.
 */
import { describe, expect, it } from 'vitest';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import { validateContent } from '../../src/lib/game/content/validate.ts';
import {
	activeJob,
	checkContentReferences,
	checkInvariants,
	commitTurn,
	createGame,
	previewPlan,
	transition,
	type GameState,
	type MandateInstance,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { endJobsForGovernment } from '../../src/lib/game/engine/employment.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { buildFixedLines } from '../../src/lib/game/app/view/shell.ts';
import { formatMoney } from '../../src/lib/game/app/format.ts';
import {
	fixtureActions,
	fixtureBalance,
	fixtureCareer,
	fixtureCast,
	fixtureContent,
	fixtureEntourage,
	fixtureEpitaphs,
	fixtureEvents,
	fixtureInstitutions,
	fixtureJustice,
	fixtureMedia,
	fixtureProfiles,
	fixturePromises,
	fixtureSupports,
	fixtureTraits,
	fixtureUpgrades,
	fixtureWealth,
	fixtureWorld,
	quarterLog,
	settleDecisions
} from '../fixtures/content.ts';

const content = fixtureContent;

const take = (jobId: string, schedule: 'half' | 'full' | 'sinecure'): PlanStep => ({
	kind: 'action',
	id: `job.take_${schedule}`,
	target: jobId
});
const leave: PlanStep = { kind: 'action', id: 'job.leave' };

function start(seed = 'emploi', engagement?: string): GameState {
	return createGame({ seed, ...(engagement ? { engagement } : {}) }, content);
}

function commit(state: GameState, steps: PlanStep[] = []) {
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(`${result.error.code} : ${JSON.stringify(result.error.issues)}`);
	expect(checkInvariants(result.state)).toEqual([]);
	expect(checkContentReferences(result.state, content)).toEqual([]);
	return { state: settleDecisions(result.state, content), entry: quarterLog(result) };
}

function issuesOf(state: GameState, steps: PlanStep[]): string[] {
	return previewPlan(state, { steps }, content).issues.map((issue) => issue.message);
}

const mandate = (mandateId: string, instanceId: string): MandateInstance => ({
	instanceId,
	mandateId,
	startTurn: 0,
	access: 'election',
	status: 'active',
	endTurn: null,
	endReason: null,
	side: 'majority',
	portfolio: null
});

describe('emploi : prise, préavis et temps réservé (B-10)', () => {
	it('une offre signée en T commence en T+1 : ni salaire ni temps réservé en T', () => {
		const initial = start();
		const cash = initial.resources.personalCashCents;
		const signed = commit(initial, [take('job.test_open', 'full')]);
		expect(signed.entry.employment).toBeNull();
		expect(signed.state.resources.personalCashCents).toBe(cash);
		expect(signed.state.player.jobs).toEqual([
			{
				jobId: 'job.test_open',
				schedule: 'full',
				startTurn: initial.turn + 1,
				endTurn: null,
				endReason: null
			}
		]);
		// T+1 : soixante-dix points réservés, salaire entier à la résolution.
		const preview = previewPlan(signed.state, { steps: [] }, content);
		expect(preview.timeEmployed).toBe(70);
		expect(preview.timeReserved).toBe(70);
		expect(preview.timeAvailable).toBe(fixtureBalance.timeBudgetPerTurn - 70);
		const worked = commit(signed.state);
		expect(worked.entry.employment).toEqual({
			jobId: 'job.test_open',
			schedule: 'full',
			salaryCents: 400_000,
			factId: null
		});
		expect(worked.state.resources.personalCashCents).toBe(cash + 400_000);
	});

	it('la prévision de l’argent personnel compte le salaire du trimestre', () => {
		const signed = commit(start(), [take('job.test_open', 'full')]);
		const employed = previewPlan(signed.state, { steps: [] }, content);
		// Même état sans l'emploi : l'écart de prévision vaut exactement le salaire.
		const jobless = previewPlan(
			{ ...signed.state, player: { ...signed.state.player, jobs: [] } },
			{ steps: [] },
			content
		);
		expect(
			employed.resourceChanges.personalCashCents.min - jobless.resourceChanges.personalCashCents.min
		).toBe(400_000);
		expect(employed.resourceChanges.personalCashCents.max).toBe(
			employed.resourceChanges.personalCashCents.min
		);
	});

	it('le mi-temps réserve 40 points pour la moitié du salaire', () => {
		const signed = commit(start(), [take('job.test_open', 'half')]);
		expect(previewPlan(signed.state, { steps: [] }, content).timeEmployed).toBe(40);
		expect(commit(signed.state).entry.employment?.salaryCents).toBe(200_000);
	});

	it('une démission signée en T laisse travailler T : libre en T+1', () => {
		const employed = commit(commit(start(), [take('job.test_open', 'full')]).state).state;
		const resigned = commit(employed, [leave]);
		expect(resigned.entry.employment?.salaryCents).toBe(400_000);
		expect(resigned.state.player.jobs[0]).toMatchObject({
			endTurn: employed.turn,
			endReason: 'resigned'
		});
		expect(activeJob(resigned.state.player, resigned.state.turn)).toBeNull();
		expect(previewPlan(resigned.state, { steps: [] }, content).timeEmployed).toBe(0);
		expect(commit(resigned.state).entry.employment).toBeNull();
	});

	it('le temps de l’emploi compte dans la charge de travail du trimestre', () => {
		const signed = commit(start(), [take('job.test_open', 'full')]).state;
		const preview = previewPlan(signed, { steps: [{ kind: 'action', id: 'test.fixed' }] }, content);
		expect(preview.timeUsed).toBe(20);
		expect(preview.timeRemaining).toBe(10);
		// Une activité qui dépasse le temps restant est refusée.
		expect(
			issuesOf(signed, [
				{ kind: 'action', id: 'test.fixed' },
				{ kind: 'action', id: 'test.fixed' }
			]).some((message) => message.startsWith('Temps insuffisant'))
		).toBe(true);
	});
});

describe('emploi : offres et refus (B-10)', () => {
	it('un seul emploi à la fois ; démissionner puis signer le même trimestre est possible', () => {
		const employed = commit(commit(start(), [take('job.test_open', 'full')]).state).state;
		expect(issuesOf(employed, [take('job.test_open', 'half')])).toEqual([
			'« Accepter à mi-temps » : vous avez déjà un emploi : donnez d’abord votre démission.'
		]);
		const switched = commit(employed, [leave, take('job.test_open', 'half')]);
		expect(switched.state.player.jobs.map((job) => [job.schedule, job.endTurn])).toEqual([
			['full', employed.turn],
			['half', null]
		]);
		expect(checkInvariants(switched.state)).toEqual([]);
	});

	it('deux offres dans le même plan : la seconde est refusée', () => {
		expect(
			issuesOf(start(), [take('job.test_open', 'full'), take('job.test_open', 'half')])
		).toEqual([
			'« Accepter à mi-temps » : vous avez déjà un emploi : donnez d’abord votre démission.'
		]);
	});

	it('une offre est réservée selon le parcours (engagement)', () => {
		expect(issuesOf(start(), [take('job.test_press', 'full')])).toEqual([
			'« Accepter à plein temps » : offre réservée : La presse.'
		]);
		expect(issuesOf(start('emploi', 'engagement.press'), [take('job.test_press', 'full')])).toEqual(
			[]
		);
	});

	it('régime imposé : pas de mi-temps de complaisance, pas de complaisance ordinaire', () => {
		const influent = { ...start(), resources: { ...start().resources, influence: 20 } };
		expect(issuesOf(influent, [take('job.test_sinecure', 'half')])[0]).toContain(
			'ne se prend pas à mi-temps'
		);
		expect(issuesOf(influent, [take('job.test_open', 'sinecure')])[0]).toContain(
			'pas un emploi de complaisance'
		);
	});

	it('pas de démission sans emploi, ni avant le début de l’emploi', () => {
		expect(issuesOf(start(), [leave])).toEqual([
			'« Donner sa démission » : vous n’avez pas d’emploi.'
		]);
		const signed = commit(start(), [take('job.test_open', 'full')]).state;
		// L'emploi commence ce trimestre : la démission est alors possible.
		expect(issuesOf(signed, [leave])).toEqual([]);
	});

	it('une prise est refusée si mandats et emploi dépassent le temps du trimestre', () => {
		const state = start();
		const busy = {
			...state,
			mandates: [mandate('mandate.councillor', 'term.1'), mandate('mandate.deputy', 'term.2')]
		};
		// 10 + 30 + 70 = 110 > 100 ; le mi-temps (80) passe.
		expect(issuesOf(busy, [take('job.test_open', 'full')])[0]).toContain(
			'vos mandats ne laissent pas 70 points'
		);
		expect(issuesOf(busy, [take('job.test_open', 'half')])).toEqual([]);
	});
});

describe('emploi de complaisance (B-10)', () => {
	it('peu de temps, gros salaire, un fait d’emploi fictif à la prise puis chaque année', () => {
		const initial = { ...start(), resources: { ...start().resources, influence: 20 } };
		let state = commit(initial, [take('job.test_sinecure', 'sinecure')]).state;
		expect(previewPlan(state, { steps: [] }, content).timeEmployed).toBe(10);
		const first = commit(state);
		expect(first.entry.employment).toMatchObject({ salaryCents: 2_000_000 });
		expect(first.entry.employment?.factId).not.toBeNull();
		const fact = first.state.facts.find((entry) => entry.factId === first.entry.employment?.factId);
		expect(fact).toMatchObject({
			offenseId: 'offense.test_favour',
			severity: 2,
			authorId: null,
			divertedCents: 8_000_000,
			eventId: 'job.test_sinecure'
		});
		state = first.state;
		const factIds: (string | null)[] = [];
		for (let quarter = 0; quarter < 4; quarter += 1) {
			const next = commit(state);
			factIds.push(next.entry.employment?.factId ?? null);
			state = next.state;
		}
		// Trois trimestres sans nouveau fait, puis le suivant au bout d'un an.
		expect(factIds.map((id) => id !== null)).toEqual([false, false, false, true]);
	});
});

describe('emploi et gouvernement (B-10)', () => {
	it('pas de prise d’emploi au gouvernement', () => {
		const minister = { ...start(), mandates: [mandate('mandate.minister', 'term.1')] };
		expect(issuesOf(minister, [take('job.test_open', 'full')])[0]).toContain(
			'un membre du gouvernement n’a pas d’emploi'
		);
	});

	it('la nomination met fin à l’emploi avant le trimestre où la fonction s’exerce', () => {
		const employed = commit(commit(start(), [take('job.test_open', 'full')]).state).state;
		const minister = [mandate('mandate.minister', 'term.1')];
		const ended = endJobsForGovernment(employed.player, minister, employed.turn, content);
		expect(ended.jobs[0]).toMatchObject({ endTurn: employed.turn - 1, endReason: 'government' });
		expect(activeJob(ended, employed.turn)).toBeNull();
		// Un emploi signé qui n'a pas commencé disparaît.
		const signed = commit(start(), [take('job.test_open', 'full')]).state;
		expect(endJobsForGovernment(signed.player, minister, signed.turn - 1, content).jobs).toEqual(
			[]
		);
		// Sans fonction gouvernementale, rien ne change.
		expect(endJobsForGovernment(employed.player, [], employed.turn, content)).toBe(employed.player);
	});

	it('la résolution du trimestre clôt l’emploi d’un joueur devenu ministre', () => {
		const employed = commit(commit(start(), [take('job.test_open', 'full')]).state).state;
		const minister = { ...employed, mandates: [mandate('mandate.minister', 'term.1')] };
		const after = commit(minister).state;
		expect(after.player.jobs[0]).toMatchObject({
			endTurn: minister.turn,
			endReason: 'government'
		});
	});
});

describe('emploi : sauvegarde et projection (B-10)', () => {
	it('l’état avec un emploi passe le schéma de sauvegarde', () => {
		const signed = commit(start(), [take('job.test_open', 'half')]).state;
		expect(gameStateSchema.safeParse(signed).success).toBe(true);
	});

	it('la projection présente l’emploi, la démission, les offres et le fixe du trimestre', () => {
		const initial = start();
		const view = projectView(initial, [], content);
		expect(view.employment.current).toBeNull();
		expect(view.employment.offers.map((offer) => offer.jobId)).toEqual(['job.test_open']);
		expect(view.employment.offers[0]!.options.map((option) => option.scheduleLabel)).toEqual([
			'Mi-temps',
			'Plein temps'
		]);
		expect(view.employment.offers[0]!.options[1]).toMatchObject({
			time: 70,
			salary: formatMoney(400_000),
			addable: true
		});
		expect(view.sections.employment).toBe('Sans emploi · 1 offre.');

		const signed = commit(initial, [take('job.test_open', 'full')]).state;
		const employed = projectView(signed, [], content);
		expect(employed.employment.current).toMatchObject({
			label: 'Emploi ouvert',
			scheduleLabel: 'Plein temps',
			upcoming: false,
			ending: false
		});
		expect(employed.employment.leave?.addable).toBe(true);
		expect(employed.plan.timeEmployed).toBe(70);
		expect(buildFixedLines(signed, content).find((line) => line.key === 'job')?.label).toBe(
			'Salaire : emploi ouvert (70 pts réservés)'
		);
		const resigning = projectView(signed, [leave], content);
		expect(resigning.employment.leave?.planned).toBe(true);
	});
});

describe('emploi : catalogue réel (B-10)', () => {
	const real = loadContentFromFiles();

	it('les missions ponctuelles sont réservées à qui n’a pas d’emploi', () => {
		const state = createGame({ seed: 'missions', engagement: 'engagement.union' }, real);
		const shift: PlanStep = { kind: 'action', id: 'engagement.union.shift' };
		expect(previewPlan(state, { steps: [shift] }, real).valid).toBe(true);
		const employed = {
			...state,
			player: {
				...state.player,
				jobs: [
					{
						jobId: 'job.union.technician',
						schedule: 'half' as const,
						startTurn: state.turn,
						endTurn: null,
						endReason: null
					}
				]
			}
		};
		const preview = previewPlan(employed, { steps: [shift] }, real);
		expect(preview.issues.map((issue) => issue.code)).toEqual(['condition_not_met']);
		expect(preview.issues[0]!.message).toContain('ni avec un emploi');
	});

	it('chaque engagement reçoit au moins une offre en début de partie', () => {
		for (const engagement of real.engagementIds) {
			const state = createGame({ seed: 'offres', engagement }, real);
			const offers = projectView(state, [], real).employment.offers.map((offer) => offer.jobId);
			expect(offers).toContain('job.temp_agency');
			expect(offers.length, engagement).toBeGreaterThanOrEqual(2);
		}
	});

	it('un salaire suffit à la banque pour un prêt personnel', () => {
		const state = createGame({ seed: 'banque' }, real);
		const loanId = real.actionIds.find((id) => real.actions[id]?.finance?.kind === 'personalLoan')!;
		const loan: PlanStep = { kind: 'action', id: loanId };
		const poor = { ...state, resources: { ...state.resources, personalCashCents: 0 } };
		expect(previewPlan(poor, { steps: [loan] }, real).valid).toBe(false);
		const salaried = {
			...poor,
			player: {
				...poor.player,
				jobs: [
					{
						jobId: 'job.temp_agency',
						schedule: 'full' as const,
						startTurn: poor.turn,
						endTurn: null,
						endReason: null
					}
				]
			}
		};
		expect(previewPlan(salaried, { steps: [loan] }, real).valid).toBe(true);
	});
});

describe('emploi : validation du contenu (B-10)', () => {
	const raw = () => ({
		actions: fixtureActions,
		upgrades: fixtureUpgrades,
		balance: fixtureBalance,
		cast: fixtureCast,
		events: fixtureEvents,
		world: fixtureWorld,
		traits: fixtureTraits,
		career: fixtureCareer,
		supports: fixtureSupports,
		entourage: fixtureEntourage,
		profiles: fixtureProfiles,
		justice: fixtureJustice,
		wealth: fixtureWealth,
		promises: fixturePromises,
		media: fixtureMedia,
		institutions: fixtureInstitutions,
		epitaphs: fixtureEpitaphs
	});
	const messages = (result: ReturnType<typeof validateContent>) =>
		result.ok ? [] : result.issues.map((issue) => `${issue.path} ${issue.message}`);

	it('accepte le contenu figé', () => {
		expect(messages(validateContent(raw()))).toEqual([]);
	});

	it('refuse un catalogue sans démarche de démission', () => {
		const result = validateContent({
			...raw(),
			actions: {
				...fixtureActions,
				actions: fixtureActions.actions.filter((action) => action.id !== 'job.leave')
			}
		});
		expect(messages(result)).toContain('actions aucune démarche pour quitter son emploi');
	});

	it('refuse un emploi de complaisance aussi long qu’un mi-temps, et une infraction inconnue', () => {
		const result = validateContent({
			...raw(),
			wealth: {
				...fixtureWealth,
				employment: { ...fixtureWealth.employment, sinecureOffense: 'offense.unknown' },
				jobs: fixtureWealth.jobs.map((job) =>
					job.sinecure ? { ...job, sinecure: { ...job.sinecure, timePerTurn: 40 } } : job
				)
			}
		});
		expect(messages(result)).toEqual(
			expect.arrayContaining([
				'employment.sinecureOffense infraction inconnue : offense.unknown',
				'jobs[2].sinecure.timePerTurn un emploi de complaisance prend moins de temps qu’un mi-temps'
			])
		);
	});

	it('refuse une prise d’emploi sans cible d’offre', () => {
		const result = validateContent({
			...raw(),
			actions: {
				...fixtureActions,
				actions: fixtureActions.actions.map((action) =>
					action.id === 'job.take_full' ? { ...action, target: undefined } : action
				)
			}
		});
		expect(result.ok).toBe(false);
	});
});
