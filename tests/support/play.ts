/**
 * Partie jouée par une stratégie du simulateur, avec un objectif de carrière,
 * jusqu'à l'objectif atteint ou au plafond (tests du rejeu et du classement, B-27).
 */
import type { Content } from '../../src/lib/game/content/types.ts';
import {
	createGame,
	describePendingEvent,
	previewPlan,
	transition,
	type GameState,
	type NewGameConfig
} from '../../src/lib/game/engine/index.ts';
import {
	chooseSimulationDecision,
	chooseSimulationPlan
} from '../../src/lib/game/simulation/index.ts';

export function playCareer(
	config: NewGameConfig,
	content: Content,
	options: { maxTurns: number; untilAmbition?: boolean }
): GameState {
	let state = createGame(config, content);
	const reached = (): boolean =>
		options.untilAmbition === true && state.player.ambition?.achievedTurn != null;
	while (state.end === null && state.turn < options.maxTurns && !reached()) {
		const plan = chooseSimulationPlan(state, 'ambitious', config.seed, content);
		if (!previewPlan(state, plan, content).valid)
			throw new Error(`Plan invalide au tour ${state.turn}`);
		const advanced = transition(state, { type: 'commitTurn', plan }, content);
		if (!advanced.ok) throw new Error(advanced.error.message);
		state = advanced.state;
		while (state.phase === 'decision') {
			const view = describePendingEvent(state, content);
			if (!view) throw new Error('Décision sans vue');
			const choice = chooseSimulationDecision(
				view,
				'ambitious',
				config.seed,
				state.turn,
				content.balance.government.appointmentEvent
			);
			if (!choice) throw new Error('Aucun choix');
			const chosen = transition(
				state,
				{
					type: 'chooseEvent',
					instanceId: view.instanceId,
					choiceId: choice.id,
					...(choice.targets[0] ? { target: choice.targets[0] } : {})
				},
				content
			);
			if (!chosen.ok) throw new Error(chosen.error.message);
			state = chosen.state;
		}
	}
	return state;
}
