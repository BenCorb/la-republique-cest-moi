/**
 * Défis et classement en ligne (B-27), partie commune au jeu et au service.
 *
 * TypeScript pur, sans navigateur ni réseau : le jeu s'en sert pour préparer un
 * envoi et lire un code de défi, le service de classement pour valider l'envoi,
 * rejouer la partie et calculer lui-même le score. Le score d'un record est le
 * nombre de trimestres joués pour atteindre l'objectif de carrière déclaré à la
 * création (B-22) ; il se classe par version mineure du jeu, par objectif, par
 * origine et par terrain d'engagement.
 */
import { z } from 'zod';
import type { Content } from '../content/types.ts';
import {
	START_TURN,
	replayGame,
	validateSeed,
	type GameState,
	type NewGameConfig,
	type ReplayLog
} from '../engine/index.ts';
import { replayLogSchema } from '../persistence/replay-schema.ts';

/** Version du protocole d'envoi : à incrémenter si le format change. */
export const LEADERBOARD_PROTOCOL = 1;
export const PSEUDONYM_MIN = 3;
export const PSEUDONYM_MAX = 24;
/** Lettres (accents compris), chiffres, espace, tiret, point, apostrophe, soulignement. */
const PSEUDONYM_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'’_-]*$/u;

/** Version mineure (« 0.2 ») d'une version du jeu (« 0.2.1 ») : les classements en dépendent. */
export function minorVersion(version: string): string {
	const [major = '0', minor = '0'] = version.split('.');
	return `${major}.${minor}`;
}

/** Pseudonyme normalisé (espaces réduits), ou message d'erreur en français. */
export function checkPseudonym(
	raw: string
):
	{ readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string } {
	const value = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
	if (value.length < PSEUDONYM_MIN || value.length > PSEUDONYM_MAX) {
		return {
			ok: false,
			message: `Le pseudonyme compte de ${PSEUDONYM_MIN} à ${PSEUDONYM_MAX} caractères.`
		};
	}
	if (!PSEUDONYM_PATTERN.test(value)) {
		return {
			ok: false,
			message: 'Le pseudonyme admet lettres, chiffres, espaces, tirets, points et apostrophes.'
		};
	}
	return { ok: true, value };
}

/** Clé d'un pseudonyme : un joueur, une ligne par classement (casse, accents et signes ignorés). */
export function pseudonymKey(pseudonym: string): string {
	return pseudonym
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, '');
}

export function pseudonymMatches(left: string, right: string): boolean {
	return left !== '' && right !== '' && pseudonymKey(left) === pseudonymKey(right);
}

// -- Score -------------------------------------------------------------------

/** Ce qui classe un record : profil de départ, objectif et trimestres pour l'atteindre. */
export interface RecordScore {
	readonly ambition: string;
	readonly origin: string;
	readonly engagement: string;
	readonly region: string;
	readonly startingJob: 'half' | 'full' | null;
	readonly seed: string;
	/** Trimestres joués pour atteindre l'objectif (même compte que le bilan). */
	readonly quarters: number;
	readonly achievedTurn: number;
	/** Code du défi (graine et profil) : mini-classement des amis sur la même partie. */
	readonly challenge: string;
}

/** Objectif jugé seulement en fin de carrière (« mains propres ») : pas de course. */
export function rankableAmbition(ambitionId: string | null | undefined, content: Content): boolean {
	if (!ambitionId) return false;
	const definition = content.ambitions[ambitionId];
	return definition !== undefined && !definition.judgeAtEnd;
}

/** Score d'une partie dont l'objectif est atteint, sinon `null`. */
export function recordScore(
	state: GameState,
	content: Content,
	version: string
): RecordScore | null {
	const ambition = state.player.ambition;
	if (!ambition || ambition.achievedTurn === null) return null;
	if (!rankableAmbition(ambition.ambitionId, content)) return null;
	const config = state.replay.config;
	const challenge: Challenge = {
		version: minorVersion(version),
		seed: config.seed,
		origin: state.player.origin,
		engagement: state.player.engagement,
		region: config.region ?? content.defaultProfile.region,
		ambition: ambition.ambitionId,
		startingJob: config.startingJob ?? null
	};
	return {
		ambition: ambition.ambitionId,
		origin: challenge.origin,
		engagement: challenge.engagement,
		region: challenge.region,
		startingJob: challenge.startingJob,
		seed: config.seed,
		quarters: ambition.achievedTurn - START_TURN,
		achievedTurn: ambition.achievedTurn,
		challenge: encodeChallenge(challenge, content)
	};
}

/**
 * Journal à envoyer : configuration sans prénom ni nom (le nom du personnage n'a
 * aucun effet de jeu et pourrait être celui du joueur), commandes jusqu'à
 * l'objectif atteint. `null` si la partie n'a pas de record à publier.
 */
export function recordReplay(state: GameState, content: Content): ReplayLog | null {
	const ambition = state.player.ambition;
	if (!ambition || ambition.achievedTurn === null) return null;
	if (!rankableAmbition(ambition.ambitionId, content)) return null;
	const replayed = replayGame(state.replay, content, {
		stopWhen: (current) => current.player.ambition?.achievedTurn != null
	});
	if (!replayed.ok) return null;
	const { identity, ...config } = state.replay.config;
	const gender = identity?.gender;
	return {
		config: { ...config, ...(gender ? { identity: { gender } } : {}) },
		commands: state.replay.commands.slice(0, replayed.applied)
	};
}

// -- Envoi d'un record --------------------------------------------------------

export interface RecordSubmission {
	readonly protocol: typeof LEADERBOARD_PROTOCOL;
	readonly pseudonym: string;
	/** Version du jeu (package.json), des règles et du catalogue : le service exige les siennes. */
	readonly gameVersion: string;
	readonly rulesVersion: string;
	readonly contentVersion: string;
	readonly replay: ReplayLog;
}

export const recordSubmissionSchema: z.ZodType<RecordSubmission> = z.strictObject({
	protocol: z.literal(LEADERBOARD_PROTOCOL),
	pseudonym: z.string().max(80),
	gameVersion: z.string().max(40),
	rulesVersion: z.string().max(40),
	contentVersion: z.string().max(40),
	replay: replayLogSchema
});

/** Ligne publique d'un classement (aucune donnée personnelle : pseudonyme seul). */
export interface LeaderboardEntry {
	readonly rank: number;
	readonly pseudonym: string;
	readonly quarters: number;
	readonly ambition: string;
	readonly origin: string;
	readonly engagement: string;
	readonly challenge: string;
	/** Date d'envoi, AAAA-MM-JJ. */
	readonly submittedOn: string;
}

export interface LeaderboardQuery {
	readonly version: string;
	readonly ambition?: string;
	readonly origin?: string;
	readonly engagement?: string;
	readonly challenge?: string;
}

/** Statut d'un envoi, tel que le service le publie. */
export type SubmissionStatus =
	| { readonly status: 'queued'; readonly position: number }
	| { readonly status: 'running' }
	| {
			readonly status: 'accepted';
			readonly quarters: number;
			readonly rank: number;
			readonly total: number;
			readonly ambition: string;
			readonly origin: string;
			readonly engagement: string;
			readonly challenge: string;
			/** Le même record (même partie, même pseudonyme) était déjà publié. */
			readonly duplicate: boolean;
	  }
	| { readonly status: 'rejected'; readonly message: string };

// -- Codes de défi ------------------------------------------------------------

/** Partie à relever : graine, profil de départ, objectif et version mineure du jeu. */
export interface Challenge {
	readonly version: string;
	readonly seed: string;
	readonly origin: string;
	readonly engagement: string;
	readonly region: string;
	readonly ambition: string | null;
	readonly startingJob: 'half' | 'full' | null;
}

const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const JOBS = [null, 'half', 'full'] as const;

function digit(index: number): string {
	const char = BASE36[index];
	if (index < 0 || char === undefined) throw new Error(`Index hors du code de défi : ${index}`);
	return char;
}

/**
 * Code de défi : la graine, puis un tiret et sept caractères (version majeure et
 * mineure, origine, terrain, région, objectif, situation de départ), chacun un
 * rang dans le catalogue de cette version, en base 36. « 3f9a…-02132A1 ».
 */
export function encodeChallenge(challenge: Challenge, content: Content): string {
	const [major = '0', minor = '0'] = challenge.version.split('.');
	const profile = [
		digit(Number(major)),
		digit(Number(minor)),
		digit(content.originIds.indexOf(challenge.origin)),
		digit(content.engagementIds.indexOf(challenge.engagement)),
		digit(content.regionIds.indexOf(challenge.region)),
		digit(challenge.ambition === null ? 0 : content.ambitionIds.indexOf(challenge.ambition) + 1),
		digit(JOBS.indexOf(challenge.startingJob))
	].join('');
	return `${challenge.seed}-${profile}`;
}

export type ChallengeReading =
	| { readonly ok: true; readonly challenge: Challenge }
	| { readonly ok: false; readonly message: string };

/** Lecture d'un code de défi, contrôlée contre le catalogue et la version du jeu. */
export function decodeChallenge(code: string, content: Content, version: string): ChallengeReading {
	const cut = code.lastIndexOf('-');
	const seed = code.slice(0, cut);
	const profile = code.slice(cut + 1).toUpperCase();
	const invalid = { ok: false, message: 'Ce code de défi est illisible.' } as const;
	if (cut <= 0 || profile.length !== 7 || validateSeed(seed) !== null) return invalid;
	const values = [...profile].map((char) => BASE36.indexOf(char));
	if (values.some((value) => value < 0)) return invalid;
	const [major, minor, origin, engagement, region, ambition, job] = values as [
		number,
		number,
		number,
		number,
		number,
		number,
		number
	];
	const challengeVersion = `${major}.${minor}`;
	if (challengeVersion !== minorVersion(version)) {
		return {
			ok: false,
			message: `Ce défi vient de la version ${challengeVersion} du jeu ; vous jouez la ${minorVersion(version)}. La même graine n’y donne pas la même partie.`
		};
	}
	const originId = content.originIds[origin];
	const engagementId = content.engagementIds[engagement];
	const regionId = content.regionIds[region];
	const ambitionId = ambition === 0 ? null : content.ambitionIds[ambition - 1];
	const startingJob = JOBS[job];
	if (
		!originId ||
		!engagementId ||
		!regionId ||
		ambitionId === undefined ||
		startingJob === undefined
	) {
		return invalid;
	}
	return {
		ok: true,
		challenge: {
			version: challengeVersion,
			seed,
			origin: originId,
			engagement: engagementId,
			region: regionId,
			ambition: ambitionId,
			startingJob
		}
	};
}

/** Configuration de départ d'un défi (sans identité : chacun garde son personnage). */
export function challengeConfig(challenge: Challenge): NewGameConfig {
	return {
		seed: challenge.seed,
		origin: challenge.origin,
		engagement: challenge.engagement,
		region: challenge.region,
		...(challenge.ambition ? { ambition: challenge.ambition } : {}),
		...(challenge.startingJob ? { startingJob: challenge.startingJob } : {})
	};
}
