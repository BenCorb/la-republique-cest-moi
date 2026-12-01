/** Configuration du service de classement, lue dans l'environnement (B-27). */
import { resolve } from 'node:path';

export interface ServerConfig {
	readonly port: number;
	readonly host: string;
	/** Fichier SQLite (volume monté). */
	readonly databasePath: string;
	/** Origines autorisées à appeler l'API depuis un navigateur (CORS). */
	readonly allowedOrigins: readonly string[];
	/** Envois en attente au plus ; au-delà, 503 « réessayez plus tard ». */
	readonly maxQueue: number;
	/** Durée maximale d'un rejeu, en millisecondes. */
	readonly replayTimeoutMs: number;
	/** Mémoire du fil de rejeu (tas V8), en Mo. */
	readonly replayMemoryMb: number;
	/** Envois par adresse : au plus `submitBurst` par `submitWindowMs`. */
	readonly submitBurst: number;
	readonly submitWindowMs: number;
	/** Lectures par adresse et par minute. */
	readonly readsPerMinute: number;
	/** Faire confiance à l'en-tête `CF-Connecting-IP` (derrière le tunnel Cloudflare). */
	readonly trustCloudflare: boolean;
}

function integer(value: string | undefined, fallback: number, name: string): number {
	if (value === undefined || value === '') return fallback;
	const parsed = Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < 0) {
		throw new Error(`${name} attend un entier positif (reçu : ${value}).`);
	}
	return parsed;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
	return {
		port: integer(env.PORT, 8787, 'PORT'),
		host: env.HOST ?? '0.0.0.0',
		databasePath: resolve(env.DATABASE_PATH ?? 'data/classement.sqlite'),
		allowedOrigins: (env.ALLOWED_ORIGINS ?? 'https://bencorb.github.io')
			.split(',')
			.map((origin) => origin.trim())
			.filter((origin) => origin.length > 0),
		maxQueue: integer(env.MAX_QUEUE, 12, 'MAX_QUEUE'),
		replayTimeoutMs: integer(env.REPLAY_TIMEOUT_MS, 120_000, 'REPLAY_TIMEOUT_MS'),
		replayMemoryMb: integer(env.REPLAY_MEMORY_MB, 256, 'REPLAY_MEMORY_MB'),
		submitBurst: integer(env.SUBMIT_BURST, 5, 'SUBMIT_BURST'),
		submitWindowMs: integer(env.SUBMIT_WINDOW_MS, 15 * 60_000, 'SUBMIT_WINDOW_MS'),
		readsPerMinute: integer(env.READS_PER_MINUTE, 60, 'READS_PER_MINUTE'),
		trustCloudflare: env.TRUST_CLOUDFLARE !== '0'
	};
}
