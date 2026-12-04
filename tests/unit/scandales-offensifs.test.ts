/**
 * Scandales offensifs (B-34) sur le catalogue réel : fuite d'un vrai dossier
 * (retour de bâton, démission), affaire inventée moyennant finance (démenti,
 * dénonciation calomnieuse au dossier du joueur, paiement de sa poche, délai),
 * rival blanchi à la révélation, projection et sauvegarde.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import type { Content } from '../../src/lib/game/content/types.ts';
import {
	activeRival,
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	previewPlan,
	scandalChances,
	transition,
	type Fact,
	type GameState,
	type LegalCase,
	type PlanStep,
	type Rival
} from '../../src/lib/game/engine/index.ts';
import { revealPercent } from '../../src/lib/game/engine/justice.ts';
import {
	applyRivalEffect,
	calumnySeverity,
	leakableDossier,
	resolveRivals
} from '../../src/lib/game/engine/rivals.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';

const content = loadContent();
const OFFENSE = content.rivals.scandals.offense;

function start(seed = 'scandales-1', budget = 5_000_000): GameState {
	const state = createGame({ seed }, content);
	return {
		...state,
		resources: {
			...state.resources,
			influence: 60,
			politicalBudgetCents: budget,
			personalCashCents: 5_000_000
		}
	};
}

/** Le rival local avec tous ses dossiers mis au jour (comme après plusieurs enquêtes). */
function withKnownDossiers(state: GameState): GameState {
	return {
		...state,
		world: {
			...state.world,
			rivals: (state.world.rivals ?? []).map((rival) => ({
				...rival,
				dossiers: rival.dossiers.map((dossier) => ({ ...dossier, known: true }))
			}))
		}
	};
}

function localRival(state: GameState): Rival {
	return activeRival(state.world, 'local')!;
}

function commit(state: GameState, steps: PlanStep[] = []): GameState {
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(result.error.message);
	let next = result.state;
	while (next.phase === 'decision') {
		const view = describePendingEvent(next, content)!;
		const choice = view.choices.find((entry) => entry.available) ?? view.choices[0]!;
		const chosen = transition(next, chooseEventCommand(view.instanceId, choice.id), content);
		if (!chosen.ok) throw new Error(chosen.error.message);
		next = chosen.state;
	}
	expect(checkInvariants(next, content)).toEqual([]);
	return next;
}

function issuesOf(state: GameState, step: PlanStep): string[] {
	return previewPlan(state, { steps: [step] }, content).steps[0]!.issues.map(
		(issue) => issue.message
	);
}

describe('fuiter un dossier', () => {
	it('exige un dossier mis au jour', () => {
		const state = start();
		const target = localRival(state).characterId;
		const step: PlanStep = { kind: 'action', id: 'rival.leak', target };
		expect(issuesOf(state, step).join(' ')).toContain('enquêtez d’abord');
		expect(issuesOf(withKnownDossiers(state), step)).toEqual([]);
	});

	it('sort le dossier le plus grave, fait chuter son poids, sans fait au dossier du joueur', () => {
		const state = withKnownDossiers(start('scandales-2'));
		const rival = localRival(state);
		const dossier = leakableDossier(rival, content)!;
		const next = commit(state, [{ kind: 'action', id: 'rival.leak', target: rival.characterId }]);
		const after = (next.world.rivals ?? []).find(
			(entry) => entry.characterId === rival.characterId
		)!;
		expect(after.dossiers.find((entry) => entry.dossierId === dossier.id)?.leaked).toBe(true);
		if (after.status === 'active') {
			expect(after.clout).toBeLessThanOrEqual(
				rival.clout - content.rivals.scandals.leakCloutPerSeverity * dossier.severity + 8
			);
		} else {
			expect(after.endReason).toBe('scandal');
		}
		expect(next.facts.some((fact) => fact.offenseId === OFFENSE)).toBe(false);
		// Inscrit au journal avec l'étape du plan.
		expect(JSON.stringify(next.history.at(-1))).toContain('"change":"leaked"');
	});

	it('un dossier grave peut le pousser à la démission ; il quitte la vie publique', () => {
		const forced: Content = {
			...content,
			rivals: {
				...content.rivals,
				scandals: { ...content.rivals.scandals, leakFallPercent: [100, 100, 100] }
			}
		};
		const state = withKnownDossiers(start('scandales-3'));
		const rival = localRival(state);
		const outcome = applyRivalEffect(
			{ op: 'leakDossier' },
			{
				player: state.player,
				world: state.world,
				characters: state.characters,
				relationships: state.relationships
			},
			rival.characterId,
			state.turn,
			state.rng.seed,
			forced
		);
		const after = outcome.parts.world.rivals!.find(
			(entry) => entry.characterId === rival.characterId
		)!;
		expect(after.status).toBe('ended');
		expect(after.endReason).toBe('scandal');
		expect(outcome.parts.characters[rival.characterId]!.status).toBe('retired');
		expect(outcome.calumny).toBeNull();
	});

	it('refuse de livrer un allié', () => {
		const state = withKnownDossiers(start());
		const allied: GameState = {
			...state,
			world: {
				...state.world,
				rivals: state.world.rivals!.map((rival) => ({ ...rival, stance: 'ally' as const }))
			}
		};
		const step: PlanStep = {
			kind: 'action',
			id: 'rival.leak',
			target: localRival(state).characterId
		};
		expect(issuesOf(allied, step).join(' ')).toContain('allié');
	});
});

describe('inventer un scandale', () => {
	it('marche sans dossier, inscrit une dénonciation calomnieuse visant le rival', () => {
		const state = start('scandales-4');
		const rival = localRival(state);
		const next = commit(state, [
			{ kind: 'action', id: 'rival.fabricate', target: rival.characterId }
		]);
		const fact = next.facts.find((entry) => entry.offenseId === OFFENSE)!;
		expect(fact).toBeDefined();
		expect(fact.victimId).toBe(rival.characterId);
		expect(fact.authorId).toBeNull();
		expect([2, 3]).toContain(fact.severity);
		const after = (next.world.rivals ?? []).find(
			(entry) => entry.characterId === rival.characterId
		)!;
		expect(after.lastFabricatedTurn).toBe(state.turn);
		expect(JSON.stringify(next.history.at(-1))).toMatch(/"change":"(fabricated|denied)"/u);
		expect(next.relationships[rival.characterId]!.attitude).toBeLessThan(
			state.relationships[rival.characterId]!.attitude
		);
		// Une seconde affaire contre lui attend.
		const again = issuesOf(next, {
			kind: 'action',
			id: 'rival.fabricate',
			target: rival.characterId
		});
		expect(again.join(' ')).toContain('traîne encore');
		expect(gameStateSchema.safeParse(next).success).toBe(true);
	});

	it('se paie sur l’argent personnel, hors du budget politique (playtest 0.3.0)', () => {
		const state = start('scandales-5', 0);
		const target = localRival(state).characterId;
		const step: PlanStep = { kind: 'action', id: 'rival.fabricate', target };
		const broke: GameState = { ...state, resources: { ...state.resources, personalCashCents: 0 } };
		expect(issuesOf(broke, step).join(' ')).toContain('Argent personnel insuffisant');
		const rich: GameState = {
			...state,
			resources: { ...state.resources, personalCashCents: 10_000_000 }
		};
		const next = commit(rich, [step]);
		const offenses = next.facts.map((fact) => fact.offenseId);
		expect(offenses).toContain(OFFENSE);
		expect(offenses).not.toContain('offense.illegal_financing');
	});

	it('le démenti est plus probable face à un rival compétent, médiatique, ou après une récidive', () => {
		const rival = localRival(start());
		const plain = scandalChances(rival, { competence: 30, traits: [] }, [], 10, content);
		const strong = scandalChances(
			rival,
			{ competence: 90, traits: [content.rivals.scandals.mediaTrait] },
			[],
			10,
			content
		);
		expect(strong.denial).toBeGreaterThan(plain.denial);
		const recent: Fact = {
			factId: 'fact.1',
			offenseId: OFFENSE,
			turn: 8,
			severity: 2,
			divertedCents: 0,
			authorId: null,
			accompliceIds: [],
			eventId: 'rival.fabricate'
		};
		const repeat = scandalChances(rival, { competence: 30, traits: [] }, [recent], 10, content);
		expect(repeat.denial).toBeGreaterThan(plain.denial);
		expect(calumnySeverity(false, [], 10, content)).toBe(2);
		expect(calumnySeverity(true, [], 10, content)).toBe(3);
		expect(calumnySeverity(false, [recent], 10, content)).toBe(3);
	});

	it('le faussaire parle plus vite qu’un fait ordinaire', () => {
		const base: Fact = {
			factId: 'fact.1',
			offenseId: OFFENSE,
			turn: 0,
			severity: 2,
			divertedCents: 0,
			authorId: null,
			accompliceIds: [],
			eventId: 'rival.fabricate'
		};
		expect(revealPercent(base, 0, content)).toBeGreaterThan(
			revealPercent({ ...base, offenseId: 'offense.favoritism' }, 0, content)
		);
	});
});

describe('rival blanchi', () => {
	it('la révélation de l’affaire montée lui rend du poids', () => {
		const state = start('scandales-6');
		const rival = localRival(state);
		const fact: Fact = {
			factId: 'fact.1',
			offenseId: OFFENSE,
			turn: 0,
			severity: 2,
			divertedCents: 0,
			authorId: null,
			accompliceIds: [],
			eventId: 'rival.fabricate',
			victimId: rival.characterId
		};
		const opened: LegalCase = {
			caseId: 'case.1',
			factId: 'fact.1',
			defendantId: null,
			openedTurn: 4,
			stage: 'investigation',
			dueTurn: 7,
			outcome: null,
			closedTurn: null,
			sentence: null
		};
		const result = resolveRivals(
			{
				turn: 5,
				seed: state.rng.seed,
				player: state.player,
				world: state.world,
				characters: state.characters,
				relationships: state.relationships,
				campaigns: [],
				results: [],
				eligible: () => false,
				facts: [fact],
				cases: [opened]
			},
			content
		);
		const after = result.world.rivals!.find((entry) => entry.characterId === rival.characterId)!;
		expect(after.clout).toBeGreaterThan(rival.clout - 1);
		expect(result.changes.some((change) => change.change === 'vindicated')).toBe(true);
	});
});

describe('projection', () => {
	it('montre les deux cartes, leur risque en clair et le dossier qui sortirait', () => {
		const state = withKnownDossiers(start('scandales-7'));
		const view = projectView(state, [], content);
		const card = view.rivals.slots.find((slot) => slot.arena === 'local')!.rival!;
		const leak = card.actions.find((action) => action.kind === 'leak')!;
		const fabricate = card.actions.find((action) => action.kind === 'fabricate')!;
		expect(leak.leakTarget).toBe(leakableDossier(localRival(state), content)!.label);
		expect(leak.odds).toBeTruthy();
		expect(fabricate.odds).toMatch(/démenti/iu);
		expect(JSON.stringify(card)).not.toMatch(/\d+ ?%/u);
		expect(card.dossiers.every((dossier) => dossier.leaked === false)).toBe(true);
	});
});
