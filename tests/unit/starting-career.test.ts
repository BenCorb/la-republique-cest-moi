/**
 * Création de carrière (B-22) : départ à 30 ans, situation professionnelle
 * choisie à la création (poste tiré selon le parcours, sans préavis), objectif
 * de carrière compté en trimestres, graine imposée.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	ageAt,
	checkContentReferences,
	checkInvariants,
	commitTurn,
	createGame,
	previewPlan,
	startingJobOffer,
	transition,
	updateAmbition,
	type GameState,
	type MandateInstance
} from '../../src/lib/game/engine/index.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';
import { ambitionText, quartersToGoal } from '../../src/lib/game/app/view/legacy.ts';
import { startingJobView } from '../../src/lib/game/app/view-model.ts';
import { fixtureContent, quarterLog, settleDecisions } from '../fixtures/content.ts';

const real = loadContent();

function commit(state: GameState, content = fixtureContent) {
	const result = transition(state, commitTurn({ steps: [] }), content);
	if (!result.ok) throw new Error(`${result.error.code} : ${JSON.stringify(result.error.issues)}`);
	expect(checkInvariants(result.state)).toEqual([]);
	expect(checkContentReferences(result.state, content)).toEqual([]);
	return { state: settleDecisions(result.state, content), entry: quarterLog(result) };
}

describe('départ à 30 ans (B-22)', () => {
	it('le personnage a 30 ans au premier trimestre 2000', () => {
		const game = createGame({ seed: 'trente' }, real);
		expect(ageAt(game.player.birthTurn, game.turn)).toBe(30);
	});
});

describe('situation professionnelle de départ (B-22)', () => {
	it('tire un poste parmi les offres du parcours, emplois de complaisance exclus', () => {
		const offered = new Set<string | null>();
		for (let index = 0; index < 40; index += 1) {
			offered.add(
				startingJobOffer({ seed: `offre-${index}`, engagement: 'engagement.press' }, fixtureContent)
			);
		}
		expect([...offered].sort()).toEqual(['job.test_open', 'job.test_press']);
		const elsewhere = new Set<string | null>();
		for (let index = 0; index < 20; index += 1) {
			elsewhere.add(startingJobOffer({ seed: `offre-${index}` }, fixtureContent));
		}
		expect([...elsewhere]).toEqual(['job.test_open']);
	});

	it('le même tirage sert à l’affichage et au lancement, sans décaler les autres tirages', () => {
		const config = { seed: 'poste', engagement: 'engagement.press' };
		const jobId = startingJobOffer(config, fixtureContent);
		const jobless = createGame(config, fixtureContent);
		const employed = createGame({ ...config, startingJob: 'full' }, fixtureContent);
		expect(employed.player.jobs).toEqual([
			{ jobId, schedule: 'full', startTurn: 0, endTurn: null, endReason: null }
		]);
		expect({
			...employed,
			player: { ...employed.player, jobs: [] },
			replay: jobless.replay
		}).toEqual(jobless);
		expect(startingJobOffer(config, fixtureContent)).toBe(jobId);
	});

	it('le poste commence au premier trimestre, sans préavis : temps réservé et salaire', () => {
		const jobless = createGame({ seed: 'salaire' }, fixtureContent);
		const halfTime = createGame({ seed: 'salaire', startingJob: 'half' }, fixtureContent);
		expect(previewPlan(halfTime, { steps: [] }, fixtureContent).timeEmployed).toBe(40);
		expect(previewPlan(jobless, { steps: [] }, fixtureContent).timeEmployed).toBe(0);
		const worked = commit(halfTime);
		expect(worked.entry.employment?.salaryCents).toBe(200_000);
		expect(worked.state.resources.personalCashCents).toBe(
			commit(jobless).state.resources.personalCashCents + 200_000
		);
	});

	it('chaque parcours du catalogue reçoit un poste ouvert, valide en sauvegarde', () => {
		for (const origin of real.originIds) {
			for (const engagement of real.engagementIds) {
				const config = { seed: `${origin}/${engagement}`, origin, engagement };
				const jobId = startingJobOffer(config, real);
				expect(jobId, `${origin} / ${engagement}`).not.toBeNull();
				const job = real.jobs[jobId!]!;
				expect(job.sinecure).toBeUndefined();
				expect(jobId).not.toBe('job.party.staffer');
				const game = createGame({ ...config, startingJob: 'half' }, real);
				expect(checkInvariants(game)).toEqual([]);
				expect(gameStateSchema.safeParse(game).success).toBe(true);
			}
		}
	});

	it('la création affiche le poste, ses deux régimes, leur temps et leur salaire', () => {
		const view = startingJobView('job.test_open', fixtureContent);
		expect(view?.schedules.map(({ schedule, label, time }) => [schedule, label, time])).toEqual([
			['half', 'Mi-temps', 40],
			['full', 'Plein temps', 70]
		]);
		expect(view?.schedules[0]?.salary).toMatch(/^2\D000/u);
		expect(view?.schedules[1]?.salary).toMatch(/^4\D000/u);
		expect(startingJobView('job.inconnu', fixtureContent)).toBeNull();
	});
});

describe('objectif de carrière (B-22)', () => {
	const deputy: MandateInstance = {
		instanceId: 'term.1',
		mandateId: 'mandate.deputy',
		startTurn: 0,
		access: 'election',
		status: 'active',
		endTurn: null,
		endReason: null,
		side: null,
		portfolio: null
	};

	it('se compte en trimestres depuis le premier trimestre', () => {
		const base = createGame({ seed: 'objectif', ambition: 'ambition.deputy' }, real);
		expect(ambitionText(base, real)).toBe('{Député|Députée} — en cours');
		const elected: GameState = { ...base, turn: 34, mandates: [deputy] };
		const reached = updateAmbition(elected, real);
		expect(quartersToGoal(reached.player.ambition!.achievedTurn!)).toBe(34);
		expect(ambitionText(reached, real)).toBe(
			'{Député|Députée} — atteint en 34 trimestres (T3 2008)'
		);
	});

	it('n’impose aucun avantage : sans objectif, la carrière est libre', () => {
		const free = createGame({ seed: 'libre' }, real);
		expect(free.player.ambition).toBeNull();
		expect(ambitionText(free, real)).toBeNull();
	});
});

describe('graine imposée (B-22)', () => {
	it('la même graine et les mêmes choix redonnent la même partie', () => {
		const config = {
			seed: 'MARIANNE-7K2Q',
			origin: 'origin.middle_class',
			engagement: 'engagement.union',
			startingJob: 'full' as const
		};
		expect(createGame(config, real)).toEqual(createGame(config, real));
		expect(createGame(config, real).rng.seed).toBe('MARIANNE-7K2Q');
	});
});
