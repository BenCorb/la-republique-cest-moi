/** Messages échangés avec le fil de rejeu (B-27). */
import type { ReplayLog } from '../../src/lib/game/engine/index.ts';
import type { RecordScore } from '../../src/lib/game/leaderboard/index.ts';

export interface ReplayJob {
	readonly id: string;
	readonly gameVersion: string;
	readonly replay: ReplayLog;
}

export type ReplayOutcome =
	| { readonly ok: true; readonly score: RecordScore; readonly applied: number }
	| { readonly ok: false; readonly message: string };

/** Exécute un rejeu ; la file n'en lance qu'un à la fois. */
export type ReplayRunner = (job: ReplayJob) => Promise<ReplayOutcome>;
