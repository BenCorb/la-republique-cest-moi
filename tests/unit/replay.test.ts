import { describe, expect, it } from 'vitest';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import {
	createGame,
	nextUint32,
	replayGame,
	resolveWorld,
	transition
} from '../../src/lib/game/engine/index.ts';
import { createEnvelope, readEnvelope } from '../../src/lib/game/persistence/envelope.ts';
import { fixtureContent } from '../fixtures/content.ts';
import { playCareer } from '../support/play.ts';

const content = loadContentFromFiles();

describe('journal de rejeu (B-27)', () => {
	it('une nouvelle partie porte sa configuration et aucune commande', () => {
		const state = createGame(
			{ seed: 'rejeu', ambition: 'ambition.deputy', startingJob: 'half' },
			fixtureContent
		);
		expect(state.replay).toEqual({
			config: { seed: 'rejeu', ambition: 'ambition.deputy', startingJob: 'half' },
			commands: []
		});
	});

	it('inscrit chaque commande réussie, jamais une commande refusée', () => {
		const state = createGame({ seed: 'rejeu' }, fixtureContent);
		const refused = transition(
			state,
			{ type: 'chooseEvent', instanceId: 'x', choiceId: 'y' },
			fixtureContent
		);
		expect(refused.ok).toBe(false);
		const done = transition(state, { type: 'commitTurn', plan: { steps: [] } }, fixtureContent);
		expect(done.ok && done.state.replay.commands).toEqual([
			{ type: 'commitTurn', plan: { steps: [] } }
		]);
	});

	it('rejouer le journal redonne exactement la même partie', () => {
		const played = playCareer(
			{ seed: 'rejeu-complet', ambition: 'ambition.mayor_for_life' },
			content,
			{ maxTurns: 24 }
		);
		expect(played.replay.commands.length).toBeGreaterThan(24);
		const replayed = replayGame(played.replay, content);
		expect(replayed.ok && replayed.state).toEqual(played);
	});

	it('s’arrête dès la condition demandée et signale une commande refusée', () => {
		const played = playCareer({ seed: 'rejeu-arret' }, content, { maxTurns: 6 });
		const stopped = replayGame(played.replay, content, { stopWhen: (state) => state.turn >= 3 });
		expect(stopped.ok && stopped.state.turn).toBe(3);
		const broken = replayGame(
			{
				...played.replay,
				commands: [
					...played.replay.commands.slice(0, 2),
					{ type: 'chooseEvent', instanceId: 'inconnu', choiceId: 'x' }
				]
			},
			content
		);
		expect(broken.ok).toBe(false);
		expect(!broken.ok && broken.index).toBe(2);
		const refused = replayGame(
			{ config: { seed: 'x', origin: 'origin.inconnue' }, commands: [] },
			content
		);
		expect(!refused.ok && refused.index).toBe(-1);
	});

	it('le journal est sauvegardé et relu tel quel', () => {
		const played = playCareer({ seed: 'rejeu-sauvegarde' }, content, { maxTurns: 4 });
		const text = JSON.stringify(createEnvelope(played, content, '2026-12-01T00:00:00.000Z'));
		const read = readEnvelope(JSON.parse(text), content);
		expect(read.ok && read.envelope.state.replay).toEqual(played.replay);
	});
});

describe('suite du monde (B-27)', () => {
	it('le monde tire sur sa propre suite : la suite du joueur ne le change pas, et il ne l’avance pas', () => {
		const state = createGame({ seed: 'monde' }, content);
		const shifted = nextUint32(nextUint32(state.rng).rng).rng;
		const first = resolveWorld(state.world, state.characters, 1, state.rng, content);
		const second = resolveWorld(state.world, state.characters, 1, shifted, content);
		expect(second.world).toEqual(first.world);
		expect(second.characters).toEqual(first.characters);
		expect(first.rng).toBe(state.rng);
		expect(second.rng).toBe(shifted);
	});
});
