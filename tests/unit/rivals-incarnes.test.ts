/**
 * Rivaux incarnés (B-33) sur le catalogue réel : le maire sortant rival dès le
 * départ, cartes ciblées, manœuvres en décision, sorties, projection sans fuite
 * d'information cachée, sauvegarde et validation du catalogue.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	DEFAULT_CONTENT_DATA_DIR,
	loadContentFromFiles
} from '../../src/lib/game/content/load-node.ts';
import { EMPTY_RIVAL_CATALOG } from '../../src/lib/game/content/schemas.ts';
import {
	activeRival,
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	previewPlan,
	rivalChances,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { designatedRival, rivalOpponentBonus } from '../../src/lib/game/engine/rivals.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';

const content = loadContent();

function start(seed = 'rivaux-1'): GameState {
	const state = createGame({ seed }, content);
	return {
		...state,
		resources: { ...state.resources, influence: 60, politicalBudgetCents: 5_000_000 }
	};
}

/** Valide un trimestre, puis répond à chaque décision par son premier choix. */
function commit(state: GameState, steps: PlanStep[] = []): { state: GameState; events: string[] } {
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(result.error.message);
	let next = result.state;
	const events: string[] = [];
	while (next.phase === 'decision') {
		const view = describePendingEvent(next, content)!;
		events.push(view.eventId);
		const choice = view.choices.find((entry) => entry.available) ?? view.choices[0]!;
		const chosen = transition(next, chooseEventCommand(view.instanceId, choice.id), content);
		if (!chosen.ok) throw new Error(chosen.error.message);
		next = chosen.state;
	}
	expect(checkInvariants(next, content)).toEqual([]);
	return { state: next, events };
}

describe('révélation au départ', () => {
	it('le maire sortant est le rival local, rencontré, ses dossiers cachés', () => {
		const state = start();
		const rival = activeRival(state.world, 'local');
		expect(rival).not.toBeNull();
		expect(rival!.characterId).toBe(state.world.commune?.mayorId);
		expect(rival!.holdsPost).toBe(true);
		expect(state.relationships[rival!.characterId]).toBeDefined();
		expect(rival!.dossiers.length).toBeGreaterThan(0);
		expect(rival!.dossiers.every((dossier) => !dossier.known)).toBe(true);
		expect(activeRival(state.world, 'national')).toBeNull();
		expect(activeRival(state.world, 'party')).toBeNull();
	});

	it('est déterministe et ne décale pas le PRNG de la partie', () => {
		const disabled = { ...content, rivals: EMPTY_RIVAL_CATALOG };
		const a = createGame({ seed: 'rivaux-2' }, content);
		const b = createGame({ seed: 'rivaux-2' }, content);
		expect(a.world.rivals).toEqual(b.world.rivals);
		expect(a.rng).toEqual(createGame({ seed: 'rivaux-2' }, disabled).rng);
		expect(createGame({ seed: 'rivaux-2' }, disabled).world.rivals).toBeUndefined();
	});

	it('la sauvegarde accepte les rivaux', () => {
		expect(gameStateSchema.safeParse(start()).success).toBe(true);
	});
});

describe('cartes ciblées', () => {
	it('enquêter révèle un trait caché, puis un dossier', () => {
		let state = start('rivaux-3');
		const mayorId = activeRival(state.world, 'local')!.characterId;
		const hidden = (current: GameState): number => {
			const character = current.characters[mayorId]!;
			const rival = activeRival(current.world, 'local')!;
			return (
				character.traits.length -
				character.knownTraits.length +
				rival.dossiers.filter((dossier) => !dossier.known).length
			);
		};
		const before = hidden(state);
		state = commit(state, [{ kind: 'action', id: 'rival.investigate', target: mayorId }]).state;
		expect(hidden(state)).toBe(before - 1);
	});

	it('refuse une carte qui ne vise pas un rival', () => {
		const state = start();
		const other = Object.keys(state.characters).find(
			(id) => id !== activeRival(state.world, 'local')!.characterId
		)!;
		const preview = previewPlan(
			state,
			{ steps: [{ kind: 'action', id: 'rival.negotiate', target: other }] },
			content
		);
		expect(preview.valid).toBe(false);
	});

	it('la prévision ne dévoile pas l’issue d’un pacte', () => {
		const state = start();
		const mayorId = activeRival(state.world, 'local')!.characterId;
		const preview = previewPlan(
			state,
			{ steps: [{ kind: 'action', id: 'rival.negotiate', target: mayorId }] },
			content
		);
		expect(preview.valid).toBe(true);
		expect(JSON.stringify(preview)).not.toContain('pactUntil');
	});

	it('les chances restent bornées', () => {
		const state = start();
		const rival = activeRival(state.world, 'local')!;
		const { min, max } = content.rivals.rules.chance;
		for (const attitude of [-100, 0, 100]) {
			const chances = rivalChances(rival, state.world.rivals ?? [], attitude, content);
			for (const value of Object.values(chances)) {
				expect(value).toBeGreaterThanOrEqual(min);
				expect(value).toBeLessThanOrEqual(max);
			}
		}
	});
});

describe('frontière', () => {
	it('le rival manœuvre en décision, à la place d’un événement ordinaire', () => {
		let state = start('rivaux-4');
		const rival = activeRival(state.world, 'local')!;
		const seen: string[] = [];
		// La manœuvre prête attend un tirage ordinaire réussi (30 % par trimestre).
		while (state.turn <= rival.nextMoveTurn + 16 && !seen.some((id) => id.startsWith('rival.'))) {
			const step = commit(state);
			state = step.state;
			seen.push(...step.events);
		}
		expect(seen.some((eventId) => eventId.startsWith('rival.'))).toBe(true);
		const played = state.history.flatMap((entry) =>
			entry.type === 'turn.resolved' ? (entry.rivals ?? []) : []
		);
		expect(played.some((change) => change.change === 'manoeuvre')).toBe(true);
		// Un trimestre de manœuvre ne tire aucun événement ordinaire.
		for (const entry of state.history) {
			if (entry.type !== 'turn.resolved') continue;
			const ids = entry.events.map((event) => event.eventId);
			if (ids.some((id) => id.startsWith('rival.'))) {
				expect(ids.filter((id) => content.events[id]?.trigger === 'random')).toEqual([]);
			}
		}
	});

	it('un rival décédé quitte la scène', () => {
		const state = start();
		const rival = activeRival(state.world, 'local')!;
		const character = state.characters[rival.characterId]!;
		const next = commit({
			...state,
			characters: {
				...state.characters,
				[character.id]: { ...character, status: 'dead', leftTurn: state.turn }
			}
		}).state;
		const ended = (next.world.rivals ?? []).find(
			(entry) => entry.characterId === rival.characterId
		);
		expect(ended?.status).toBe('ended');
		expect(ended?.endReason).toBe('dead');
	});

	it('le rival est l’adversaire désigné de son scrutin et pèse sur sa force', () => {
		const state = start();
		const rival = activeRival(state.world, 'local')!;
		expect(designatedRival(state.world, 'election.municipal', content)).toBe(rival.characterId);
		expect(designatedRival(state.world, 'election.legislative', content)).toBeNull();
		const strong = {
			...state.world,
			rivals: [{ ...rival, clout: 90 }]
		};
		expect(rivalOpponentBonus(strong, rival.characterId, content)).toBeGreaterThan(0);
		const ally = { ...state.world, rivals: [{ ...rival, stance: 'ally' as const }] };
		expect(rivalOpponentBonus(ally, rival.characterId, content)).toBe(0);
		expect(designatedRival(ally, 'election.municipal', content)).toBeNull();
	});
});

describe('projection', () => {
	it('montre la carte du rival sans chiffre ni dossier caché', () => {
		const state = start('rivaux-5');
		const view = projectView(state, [], content);
		const slot = view.rivals.slots.find((entry) => entry.arena === 'local')!;
		expect(slot.rival).not.toBeNull();
		expect(slot.rival!.unknownDossiers).toBeGreaterThan(0);
		expect(slot.rival!.dossiers).toEqual([]);
		expect(slot.rival!.actions.map((action) => action.actionId)).toEqual([
			'rival.investigate',
			'rival.negotiate',
			'rival.humiliate',
			'rival.rally',
			'rival.leak',
			'rival.fabricate'
		]);
		const rival = activeRival(state.world, 'local')!;
		const text = JSON.stringify(view.rivals);
		for (const dossier of rival.dossiers) {
			const label = content.rivals.dossiers.find((entry) => entry.id === dossier.dossierId)!.label;
			expect(text).not.toContain(label);
		}
		expect(text).not.toMatch(/\{[^}]*\|[^}]*\}/u);
		expect(view.rivals.slots.find((entry) => entry.arena === 'party')!.rival).toBeNull();
	});
});

describe('validation du catalogue', () => {
	function withRivals(edit: (raw: Record<string, unknown>) => void): () => unknown {
		const dir = mkdtempSync(join(tmpdir(), 'rivaux-'));
		cpSync(DEFAULT_CONTENT_DATA_DIR, dir, { recursive: true });
		const raw = JSON.parse(readFileSync(join(dir, 'rivals.json'), 'utf8')) as Record<
			string,
			unknown
		>;
		edit(raw);
		writeFileSync(join(dir, 'rivals.json'), JSON.stringify(raw));
		return () => loadContentFromFiles(dir);
	}

	it('refuse une manœuvre vers un événement inconnu', () => {
		const load = withRivals((raw) => {
			(raw.manoeuvres as { event: string }[])[0]!.event = 'rival.inconnu';
		});
		expect(load).toThrow(/rivals\.json/u);
	});

	it('refuse un archétype sans manœuvre jouable dans son arène', () => {
		const load = withRivals((raw) => {
			for (const archetype of raw.archetypes as { manoeuvres: Record<string, number> }[]) {
				archetype.manoeuvres = { 'rival.promotion': 1 };
			}
		});
		expect(load).toThrow(/rivals\.json/u);
	});
});
