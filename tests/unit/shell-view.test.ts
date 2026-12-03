/**
 * Coque à six onglets (B-04, D-02, D-08) : « Fixe ce trimestre », résumés de
 * section et retraite annoncée depuis la barre du bas.
 */
import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/lib/game/app/controller.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	commitTurn,
	createGame,
	transition,
	type GameState
} from '../../src/lib/game/engine/index.ts';

const content = loadContent();

function controller() {
	return new GameController({
		content,
		storage: null,
		now: () => '2026-11-28T10:00:00.000Z',
		newSeed: () => 'coque'
	});
}

describe('fixe ce trimestre', () => {
	it('liste les revenus et charges certains, sans les actions du plan', () => {
		const state = createGame({ seed: 'fixe' }, content);
		const view = projectView(state, [], content);
		for (const line of view.fixed) {
			expect(line.label.length).toBeGreaterThan(0);
			expect(line.chips.length).toBeGreaterThan(0);
		}
		const keys = view.fixed.map((line) => line.key);
		expect(new Set(keys).size).toBe(keys.length);
		// Ajouter une action ne change pas le fixe.
		const action = view.actions.find((item) => item.addable);
		expect(action).toBeDefined();
		const planned = projectView(state, [{ kind: 'action', id: action!.id }], content);
		expect(planned.fixed).toEqual(view.fixed);
	});

	it('montre le train de vie et l’indemnité d’un mandat en cours', () => {
		const base = createGame({ seed: 'fixe-mandat', origin: 'origin.upper_class' }, content);
		const lifestyle = Object.keys(content.lifestyles).find(
			(id) => (content.lifestyles[id]?.costCents ?? 0) > 0
		)!;
		const mandateId = Object.keys(content.mandates).find(
			(id) => (content.mandates[id]?.income.length ?? 0) > 0
		)!;
		const state: GameState = {
			...base,
			player: { ...base.player, lifestyle },
			mandates: [
				{
					instanceId: 'term.1',
					mandateId,
					startTurn: 0,
					access: 'election',
					status: 'active',
					endTurn: null,
					endReason: null,
					side: null,
					portfolio: null
				}
			]
		};
		const view = projectView(state, [], content);
		const labels = view.fixed.map((line) => line.label);
		expect(labels.some((label) => label.startsWith('Train de vie'))).toBe(true);
		expect(labels.some((label) => label.startsWith('Indemnité'))).toBe(true);
		const income = view.fixed.find((line) => line.key === 'mandate.term.1')!;
		expect(income.chips.every((chip) => chip.sense === 'gain')).toBe(true);
	});

	it('est vide une fois la carrière terminée', () => {
		const state = createGame({ seed: 'fixe-fin' }, content);
		const ended = transition(
			state,
			commitTurn({ steps: [{ kind: 'action', id: 'personal.retire' }] }),
			content
		);
		if (!ended.ok) throw new Error(ended.error.message);
		expect(ended.state.phase).toBe('ended');
		expect(projectView(ended.state, [], content).fixed).toEqual([]);
	});
});

describe('résumés de section', () => {
	it('donne une ligne non vide à chaque section', () => {
		const view = projectView(createGame({ seed: 'résumés' }, content), [], content);
		for (const [id, summary] of Object.entries(view.sections)) {
			expect(summary, id).toMatch(/\S/u);
			expect(summary, id).not.toContain('\n');
		}
		expect(view.sections.mandates).toBe('Aucun mandat en cours.');
		expect(view.sections.situation).toContain('Influence');
	});
});

describe('retraite depuis la barre du bas (D-08)', () => {
	it('quitte l’agenda mais reste annonçable', () => {
		const view = projectView(createGame({ seed: 'retraite' }, content), [], content);
		expect(view.actions.some((action) => action.id === 'personal.retire')).toBe(false);
		expect(view.plan.retirement).toEqual({
			actionId: 'personal.retire',
			planIndex: null,
			addable: true,
			reason: null
		});
	});

	it('s’annonce, s’annule avant le tour et clôt la carrière à la fin du trimestre', () => {
		const game = controller();
		game.newCareer();
		const actionId = game.snapshot().view!.plan.retirement!.actionId;
		expect(game.addStep({ kind: 'action', id: actionId })).toBe(true);
		expect(game.snapshot().view?.plan.retirement?.planIndex).toBe(0);
		expect(game.snapshot().view?.plan.retiring).toBe(true);

		game.removeStep(0);
		expect(game.snapshot().view?.plan.retirement?.planIndex).toBeNull();
		expect(game.commitTurn()).toBe(true);
		expect(game.snapshot().view?.phase).toBe('planning');

		game.addStep({ kind: 'action', id: actionId });
		expect(game.commitTurn()).toBe(true);
		expect(game.snapshot().view?.phase).toBe('ended');
	});
});

describe('pastilles des onglets (B-19)', () => {
	it('restent éteintes en début de carrière', () => {
		const view = projectView(createGame({ seed: 'pastilles' }, content), [], content);
		expect(view.tabBadges).toEqual({
			private: null,
			network: null,
			france: null
		});
	});

	it('signalent une santé au plus bas dans Vie privée', () => {
		const state = createGame({ seed: 'pastilles-santé' }, content);
		const weak: GameState = { ...state, player: { ...state.player, health: 5 } };
		expect(projectView(weak, [], content).tabBadges.private).toEqual({
			label: 'Santé',
			level: 'danger'
		});
	});

	it('signalent la campagne en cours sur l’onglet de son arène', () => {
		const state = createGame({ seed: 'e2e-carriere' }, content);
		const view = projectView(state, [], content);
		const ballot = view.career.calendar.find((entry) => entry.candidacyAddable);
		expect(ballot).toBeDefined();
		const declared = transition(
			state,
			commitTurn({
				steps: [{ kind: 'action', id: view.career.declareActionId!, target: ballot!.ballotId }]
			}),
			content
		);
		if (!declared.ok) throw new Error(declared.error.message);
		const arenas = projectView(declared.state, [], content).arenas;
		expect(arenas.find((arena) => arena.id === ballot!.arena)?.badge).toEqual({
			label: 'Campagne',
			level: 'danger'
		});
	});
});

describe('onglets par arène (B-30)', () => {
	it('ouvrent la commune seule en début de carrière, avec ses municipales', () => {
		const state = createGame({ seed: 'e2e-carriere' }, content);
		const view = projectView(state, [], content);
		expect(view.arenas.map((arena) => arena.id)).toEqual(['commune']);
		const commune = view.arenas[0]!;
		expect(commune.reason).toContain(view.territory.town);
		expect(commune.ballots.map((ballot) => ballot.label)).toEqual(['Élections municipales']);
		expect(commune.summaries.mandates).toContain('conseil municipal');
		// Chaque scrutin du calendrier a son arène.
		expect(
			Object.fromEntries(view.career.calendar.map((ballot) => [ballot.label, ballot.arena]))
		).toEqual({
			'Élections municipales': 'commune',
			'Élections sénatoriales': 'parliament',
			'Élections législatives': 'parliament',
			'Élections régionales': 'region'
		});
	});

	it('ouvrent le Parlement dès qu’une candidature y est signée', () => {
		const state = createGame({ seed: 'e2e-carriere' }, content);
		const view = projectView(state, [], content);
		const legislative = view.career.calendar.find((ballot) =>
			ballot.label.includes('législatives')
		)!;
		const planned = projectView(
			state,
			[{ kind: 'action', id: view.career.declareActionId!, target: legislative.ballotId }],
			content
		);
		const parliament = planned.arenas.find((arena) => arena.id === 'parliament');
		expect(parliament?.reason).toBe('Candidature signée : Élections législatives.');
		expect(parliament?.badge).toBeNull();
		expect(planned.arenas.map((arena) => arena.id)).toEqual(['commune', 'parliament']);
	});

	it('rangent chaque mandat dans son arène et ouvrent le parti à l’adhésion', () => {
		const base = createGame({ seed: 'arenes' }, content);
		const partyId = projectView(base, [], content).world.parties[0]!.id;
		const joined = transition(
			base,
			commitTurn({ steps: [{ kind: 'action', id: 'party.join', target: partyId }] }),
			content
		);
		if (!joined.ok) throw new Error(joined.error.message);
		const mandate = (instanceId: string, mandateId: string) => ({
			instanceId,
			mandateId,
			startTurn: 0,
			access: 'election' as const,
			status: 'active' as const,
			endTurn: null,
			endReason: null,
			side: null,
			portfolio: null
		});
		const state: GameState = {
			...joined.state,
			mandates: [
				mandate('term.1', 'mandate.municipal_councillor'),
				mandate('term.2', 'mandate.deputy')
			]
		};
		const view = projectView(state, [], content);
		expect(view.arenas.map((arena) => arena.id)).toEqual(['commune', 'party', 'parliament']);
		expect(view.arenas.find((arena) => arena.id === 'commune')?.mandates).toHaveLength(1);
		expect(view.arenas.find((arena) => arena.id === 'parliament')?.reason).toMatch(
			/^Mandat en cours : /u
		);
	});
});
