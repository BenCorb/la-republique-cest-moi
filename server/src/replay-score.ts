/** Score d'un rejeu (B-27) : la partie est rejouée, jamais crue sur parole. */
import type { Content } from '../../src/lib/game/content/types.ts';
import { replayGame, type ReplayLog } from '../../src/lib/game/engine/index.ts';
import { rankableAmbition, recordScore } from '../../src/lib/game/leaderboard/index.ts';
import type { ReplayOutcome } from './replay-protocol.ts';

export function scoreReplay(
	replay: ReplayLog,
	gameVersion: string,
	content: Content
): ReplayOutcome {
	if (!rankableAmbition(replay.config.ambition, content)) {
		return {
			ok: false,
			message: 'Cette partie n’a pas d’objectif de carrière qui se classe en nombre de trimestres.'
		};
	}
	const result = replayGame(replay, content, {
		stopWhen: (state) => state.player.ambition?.achievedTurn != null
	});
	if (!result.ok) {
		return {
			ok: false,
			message:
				result.index < 0
					? `Le profil de départ est refusé : ${result.message}`
					: `Le rejeu s’arrête à la commande ${result.index + 1} : ${result.message}`
		};
	}
	const recorded = recordScore(result.state, content, gameVersion);
	if (!recorded) {
		return { ok: false, message: 'Le rejeu n’atteint pas l’objectif de carrière déclaré.' };
	}
	return { ok: true, score: recorded, applied: result.applied };
}
