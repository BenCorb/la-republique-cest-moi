/**
 * Rejeu d'une partie (B-27) : `createGame(config)` puis les commandes du journal,
 * par les mêmes transitions qu'une partie jouée. Sert au classement en ligne, qui
 * recalcule lui-même le score d'un record, et aux tests de reproductibilité.
 */
import type { Content } from '../content/types.ts';
import type { CommandError } from './commands.ts';
import { createGame, type GameState, type ReplayLog } from './state.ts';
import { transition } from './turn.ts';

export interface ReplayOptions {
	/** Arrêt dès que cette condition est vraie (objectif atteint, par exemple). */
	readonly stopWhen?: (state: GameState) => boolean;
}

export type ReplayResult =
	| {
			readonly ok: true;
			readonly state: GameState;
			/** Commandes effectivement rejouées (moins que le journal en cas d'arrêt). */
			readonly applied: number;
	  }
	| {
			readonly ok: false;
			/** Rang de la commande refusée, ou -1 si la configuration elle-même est refusée. */
			readonly index: number;
			readonly message: string;
			readonly error: CommandError | null;
	  };

export function replayGame(
	log: ReplayLog,
	content: Content,
	options: ReplayOptions = {}
): ReplayResult {
	let state: GameState;
	try {
		state = createGame(log.config, content);
	} catch (error) {
		return {
			ok: false,
			index: -1,
			message: error instanceof Error ? error.message : 'Configuration refusée.',
			error: null
		};
	}
	if (options.stopWhen?.(state)) return { ok: true, state, applied: 0 };
	for (const [index, command] of log.commands.entries()) {
		const result = transition(state, command, content);
		if (!result.ok) {
			return { ok: false, index, message: result.error.message, error: result.error };
		}
		state = result.state;
		if (options.stopWhen?.(state)) return { ok: true, state, applied: index + 1 };
	}
	return { ok: true, state, applied: log.commands.length };
}
