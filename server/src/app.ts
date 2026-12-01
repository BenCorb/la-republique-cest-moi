/**
 * API HTTP du classement (B-27), sans cadriciel : `node:http` suffit.
 *
 *   GET  /api/health                 versions attendues, longueur de la file
 *   GET  /api/leaderboard?…          classement d'une version mineure (filtres)
 *   POST /api/records                envoi d'un record : 202 et identifiant
 *   GET  /api/records/:id            statut de l'envoi (file, rejeu, résultat)
 *
 * Le score n'est jamais lu dans l'envoi : le service rejoue la partie.
 */
import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { gzipSync } from 'node:zlib';
import {
	checkPseudonym,
	minorVersion,
	recordSubmissionSchema,
	type LeaderboardQuery,
	type SubmissionStatus
} from '../../src/lib/game/leaderboard/index.ts';
import type { ServerConfig } from './config.ts';
import type { SubmissionQueue } from './queue.ts';
import { RateLimiter } from './rate-limit.ts';
import type { ReplayRunner } from './replay-protocol.ts';
import type { RecordStore } from './store.ts';

/** Taille maximale d'un envoi : une longue carrière tient en quelques centaines de Ko. */
export const MAX_BODY_BYTES = 2_000_000;
const MAX_ENTRIES = 50;
const ID_PATTERN = /^[0-9a-f-]{36}$/u;
const FILTER_PATTERN = /^[\w.:#~-]{1,120}$/u;

export interface AppDependencies {
	readonly config: ServerConfig;
	readonly store: RecordStore;
	readonly queue: SubmissionQueue;
	readonly runner: ReplayRunner;
	readonly versions: {
		readonly gameVersion: string;
		readonly rulesVersion: string;
		readonly contentVersion: string;
	};
	readonly now?: () => Date;
}

class HttpError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

export function createApp(
	deps: AppDependencies
): (req: IncomingMessage, res: ServerResponse) => void {
	const now = deps.now ?? ((): Date => new Date());
	const version = minorVersion(deps.versions.gameVersion);
	const submits = new RateLimiter(deps.config.submitBurst, deps.config.submitWindowMs);
	const reads = new RateLimiter(deps.config.readsPerMinute, 60_000);

	const clientKey = (req: IncomingMessage): string => {
		const forwarded = deps.config.trustCloudflare ? req.headers['cf-connecting-ip'] : undefined;
		return (typeof forwarded === 'string' && forwarded) || req.socket.remoteAddress || 'inconnu';
	};

	const cors = (req: IncomingMessage, res: ServerResponse): void => {
		const origin = req.headers.origin;
		if (origin && deps.config.allowedOrigins.includes(origin)) {
			res.setHeader('Access-Control-Allow-Origin', origin);
			res.setHeader('Vary', 'Origin');
			res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
			res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
			res.setHeader('Access-Control-Max-Age', '600');
		}
	};

	const send = (res: ServerResponse, status: number, body: unknown): void => {
		res.statusCode = status;
		res.setHeader('Content-Type', 'application/json; charset=utf-8');
		res.setHeader('Cache-Control', 'no-store');
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.end(JSON.stringify(body));
	};

	const readBody = async (req: IncomingMessage): Promise<string> => {
		const declared = Number(req.headers['content-length'] ?? 0);
		if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'Envoi trop volumineux.');
		const chunks: Buffer[] = [];
		let size = 0;
		for await (const chunk of req) {
			size += (chunk as Buffer).length;
			if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Envoi trop volumineux.');
			chunks.push(chunk as Buffer);
		}
		return Buffer.concat(chunks).toString('utf8');
	};

	const submit = async (
		req: IncomingMessage
	): Promise<{ id: string; status: SubmissionStatus }> => {
		if (!submits.take(clientKey(req), now().getTime())) {
			throw new HttpError(429, 'Trop d’envois depuis cette adresse : réessayez dans un moment.');
		}
		let json: unknown;
		const text = await readBody(req);
		try {
			json = JSON.parse(text);
		} catch {
			throw new HttpError(400, 'Envoi illisible.');
		}
		const parsed = recordSubmissionSchema.safeParse(json);
		if (!parsed.success) throw new HttpError(400, 'Envoi mal formé.');
		const submission = parsed.data;
		if (
			submission.rulesVersion !== deps.versions.rulesVersion ||
			submission.contentVersion !== deps.versions.contentVersion
		) {
			throw new HttpError(
				409,
				`Le classement attend la version ${deps.versions.gameVersion} du jeu (règles ${deps.versions.rulesVersion}). Rechargez la page pour jouer la version en ligne.`
			);
		}
		const pseudonym = checkPseudonym(submission.pseudonym);
		if (!pseudonym.ok) throw new HttpError(400, pseudonym.message);
		const replayText = JSON.stringify(submission.replay);
		const replayHash = createHash('sha256').update(replayText).digest('hex');
		const id = randomUUID();
		const accepted = deps.queue.push({
			id,
			run: async (): Promise<SubmissionStatus> => {
				const outcome = await deps.runner({
					id,
					gameVersion: deps.versions.gameVersion,
					replay: submission.replay
				});
				if (!outcome.ok) return { status: 'rejected', message: outcome.message };
				const placement = deps.store.insert({
					version,
					gameVersion: deps.versions.gameVersion,
					rulesVersion: deps.versions.rulesVersion,
					contentVersion: deps.versions.contentVersion,
					pseudonym: pseudonym.value,
					score: outcome.score,
					commands: outcome.applied,
					replayHash,
					replay: gzipSync(replayText),
					submittedAt: now().toISOString()
				});
				return {
					status: 'accepted',
					quarters: outcome.score.quarters,
					rank: placement.rank,
					total: placement.total,
					ambition: outcome.score.ambition,
					origin: outcome.score.origin,
					engagement: outcome.score.engagement,
					challenge: outcome.score.challenge,
					duplicate: placement.duplicate
				};
			}
		});
		if (!accepted) {
			throw new HttpError(503, 'Le classement est très demandé : réessayez dans quelques minutes.');
		}
		return { id, status: deps.queue.status(id) ?? { status: 'running' } };
	};

	const filter = (params: URLSearchParams, name: string): string | undefined => {
		const value = params.get(name);
		if (value === null || value === '') return undefined;
		if (!FILTER_PATTERN.test(value)) throw new HttpError(400, `Filtre invalide : ${name}.`);
		return value;
	};

	const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
		cors(req, res);
		const url = new URL(req.url ?? '/', 'http://classement.local');
		const path = url.pathname.replace(/\/+$/u, '') || '/';
		if (req.method === 'OPTIONS') {
			res.statusCode = 204;
			res.end();
			return;
		}
		if (req.method === 'POST' && path === '/api/records') {
			const { id, status } = await submit(req);
			send(res, 202, { id, ...status });
			return;
		}
		if (req.method !== 'GET') throw new HttpError(405, 'Méthode non prise en charge.');
		if (path === '/api/health') {
			send(res, 200, { ok: true, version, ...deps.versions, queue: deps.queue.size });
			return;
		}
		if (!reads.take(clientKey(req), now().getTime())) {
			throw new HttpError(429, 'Trop de requêtes : réessayez dans une minute.');
		}
		if (path === '/api/leaderboard') {
			const params = url.searchParams;
			const query: LeaderboardQuery = {
				version: filter(params, 'version') ?? version,
				...optional('ambition', filter(params, 'ambition')),
				...optional('origin', filter(params, 'origin')),
				...optional('engagement', filter(params, 'engagement')),
				...optional('challenge', params.get('challenge') || undefined)
			};
			if (query.challenge && query.challenge.length > 80)
				throw new HttpError(400, 'Défi invalide.');
			const board = deps.store.leaderboard(query, MAX_ENTRIES);
			send(res, 200, { version: query.version, ...board });
			return;
		}
		const match = /^\/api\/records\/(.+)$/u.exec(path);
		if (match && ID_PATTERN.test(match[1]!)) {
			const status = deps.queue.status(match[1]!);
			if (!status) throw new HttpError(404, 'Envoi inconnu ou trop ancien.');
			send(res, 200, { id: match[1], ...status });
			return;
		}
		throw new HttpError(404, 'Adresse inconnue.');
	};

	return (req, res) => {
		handle(req, res).catch((error: unknown) => {
			if (res.headersSent) {
				res.end();
				return;
			}
			if (error instanceof HttpError) send(res, error.status, { error: error.message });
			else {
				console.error(error);
				send(res, 500, { error: 'Erreur du service.' });
			}
		});
	};
}

function optional<K extends string>(key: K, value: string | undefined): { [P in K]?: string } {
	return value === undefined ? {} : ({ [key]: value } as { [P in K]?: string });
}
