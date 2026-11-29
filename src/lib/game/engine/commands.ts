/**
 * Commandes du moteur et résultats de transition (ARCHITECTURE.md §5).
 *
 * Les commandes sont des unions discriminées : valider un trimestre, choisir la
 * réponse à l'événement bloquant en tête de file.
 */
import type { PlanIssue } from './plan.ts';
import type { GameState, JournalEntry } from './state.ts';

/**
 * Étape d'un plan trimestriel : une action ou l'achat d'une amélioration. Une
 * action est ponctuelle par défaut ; épinglée (`pinned`, P3-11), elle est
 * reconduite au trimestre suivant. Un achat est toujours ponctuel.
 */
export type PlanStep =
	| {
			readonly kind: 'action';
			readonly id: string;
			/** Cible d'une action ciblée (identifiant de parti), absente sinon. */
			readonly target?: string;
			/** Étape épinglée : reconduite au trimestre suivant (absente : ponctuelle). */
			readonly pinned?: true;
			/**
			 * Payer de sa poche (B-09, D-04) : le budget politique qui manque est
			 * payé sur l'argent personnel et inscrit un fait de financement occulte.
			 */
			readonly fromPocket?: true;
	  }
	| { readonly kind: 'purchase'; readonly id: string; readonly fromPocket?: true };

/** Plan d'un trimestre : étapes exécutées dans l'ordre annoncé. */
export interface TurnPlan {
	readonly steps: readonly PlanStep[];
}

export interface CommitTurnCommand {
	readonly type: 'commitTurn';
	readonly plan: TurnPlan;
}

export interface ChooseEventCommand {
	readonly type: 'chooseEvent';
	readonly instanceId: string;
	readonly choiceId: string;
	/**
	 * Cible du choix, quand il en demande une : liste sollicitée par une fusion
	 * d'entre-deux-tours (candidature du procès-verbal, B-15). Absente sinon.
	 */
	readonly target?: string;
}

/**
 * Changement de mission d'un collaborateur (P2-05) : hors tour, sans coût en
 * temps ni tirage, en phase de planification ; la mission persiste ensuite.
 */
export interface AssignMissionCommand {
	readonly type: 'assignMission';
	readonly characterId: string;
	readonly missionId: string;
}

export type GameCommand = CommitTurnCommand | ChooseEventCommand | AssignMissionCommand;

export type CommandErrorCode =
	| 'game_ended'
	| 'decision_pending'
	| 'invalid_phase'
	| 'unknown_command'
	| 'invalid_plan'
	| 'no_pending_decision'
	| 'unknown_event_instance'
	| 'not_next_event'
	| 'unknown_choice'
	| 'choice_unavailable'
	| 'invalid_mission';

export interface CommandError {
	readonly code: CommandErrorCode;
	/** Message lisible en français, destiné à l'interface. */
	readonly message: string;
	/** Problèmes détaillés d'un plan refusé (`invalid_plan`), vide sinon. */
	readonly issues: readonly PlanIssue[];
}

export interface TransitionSuccess {
	readonly ok: true;
	readonly state: GameState;
	/** Entrées ajoutées au journal par cette transition. */
	readonly log: readonly JournalEntry[];
}

export interface TransitionFailure {
	readonly ok: false;
	/** État d'entrée, inchangé (même référence). */
	readonly state: GameState;
	readonly error: CommandError;
}

export type TransitionResult = TransitionSuccess | TransitionFailure;

export function commitTurn(plan: TurnPlan = { steps: [] }): CommitTurnCommand {
	return { type: 'commitTurn', plan };
}

export function chooseEventCommand(
	instanceId: string,
	choiceId: string,
	target?: string
): ChooseEventCommand {
	return target === undefined
		? { type: 'chooseEvent', instanceId, choiceId }
		: { type: 'chooseEvent', instanceId, choiceId, target };
}

export function assignMissionCommand(characterId: string, missionId: string): AssignMissionCommand {
	return { type: 'assignMission', characterId, missionId };
}
