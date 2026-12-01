/**
 * Schéma strict du journal de rejeu (B-27) : configuration de départ et commandes.
 * Typé contre le moteur ; partagé par la sauvegarde (`state-schema.ts`) et par le
 * service de classement, qui lit un rejeu venu d'Internet avant de le rejouer.
 */
import { z } from 'zod';
import { GENDERS } from '../content/types.ts';
import type { GameCommand, NewGameConfig, PlanStep, ReplayLog } from '../engine/index.ts';

/** Nombre maximal de commandes d'un rejeu (une carrière dépasse rarement 1 000). */
export const MAX_REPLAY_COMMANDS = 20_000;
/** Étapes au plus dans un plan (le temps d'un trimestre en admet bien moins). */
const MAX_PLAN_STEPS = 60;

const id = z.string().min(1).max(120);
const yes = z.literal(true);

const planStepSchema: z.ZodType<PlanStep> = z.discriminatedUnion('kind', [
	z.strictObject({
		kind: z.literal('action'),
		id,
		target: id.exactOptional(),
		pinned: yes.exactOptional(),
		fromPocket: yes.exactOptional()
	}),
	z.strictObject({ kind: z.literal('purchase'), id, fromPocket: yes.exactOptional() })
]);

export const gameCommandSchema: z.ZodType<GameCommand> = z.discriminatedUnion('type', [
	z.strictObject({
		type: z.literal('commitTurn'),
		plan: z.strictObject({ steps: z.array(planStepSchema).max(MAX_PLAN_STEPS) })
	}),
	z.strictObject({
		type: z.literal('chooseEvent'),
		instanceId: id,
		choiceId: id,
		target: id.exactOptional()
	}),
	z.strictObject({ type: z.literal('assignMission'), characterId: id, missionId: id })
]);

const name = z.string().max(60);

export const newGameConfigSchema: z.ZodType<NewGameConfig> = z.strictObject({
	seed: z.string().min(1).max(64),
	origin: id.exactOptional(),
	engagement: id.exactOptional(),
	region: id.exactOptional(),
	ambition: id.exactOptional(),
	identity: z
		.strictObject({
			firstName: name.exactOptional(),
			lastName: name.exactOptional(),
			gender: z.enum(GENDERS).exactOptional()
		})
		.exactOptional(),
	startingJob: z.enum(['half', 'full']).exactOptional()
});

export const replayLogSchema: z.ZodType<ReplayLog> = z.strictObject({
	config: newGameConfigSchema,
	commands: z.array(gameCommandSchema).max(MAX_REPLAY_COMMANDS)
});
