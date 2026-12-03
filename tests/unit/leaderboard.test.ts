import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import { RULES_VERSION, createGame, type GameState } from '../../src/lib/game/engine/index.ts';
import {
	LEADERBOARD_PROTOCOL,
	challengeConfig,
	checkPseudonym,
	decodeChallenge,
	encodeChallenge,
	minorVersion,
	pseudonymKey,
	pseudonymMatches,
	rankableAmbition,
	recordReplay,
	recordScore,
	type RecordScore,
	type RecordSubmission
} from '../../src/lib/game/leaderboard/index.ts';
import { createApp } from '../../server/src/app.ts';
import { readConfig } from '../../server/src/config.ts';
import { SubmissionQueue } from '../../server/src/queue.ts';
import { RateLimiter } from '../../server/src/rate-limit.ts';
import { scoreReplay } from '../../server/src/replay-score.ts';
import { RecordStore } from '../../server/src/store.ts';
import { playCareer } from '../support/play.ts';

const content = loadContentFromFiles();
const VERSION = '0.2.1';

/** Partie réelle qui atteint l'objectif « député » en une trentaine de trimestres (stratégie ambitieuse). */
let deputy: GameState;
beforeAll(() => {
	deputy = playCareer(
		{
			seed: 'a18',
			ambition: 'ambition.deputy',
			origin: 'origin.political_dynasty',
			identity: { firstName: 'Zoé', lastName: 'Martin', gender: 'female' }
		},
		content,
		{ maxTurns: 60, untilAmbition: true }
	);
});

describe('codes de défi (B-27)', () => {
	const challenge = {
		version: '0.2',
		seed: 'graine-de-défi',
		origin: 'origin.upper_class',
		engagement: 'engagement.press',
		region: content.regionIds[3]!,
		ambition: 'ambition.minister',
		startingJob: 'half' as const
	};

	it('un code se relit à l’identique, graine à tirets comprise', () => {
		const code = encodeChallenge(challenge, content);
		expect(code).toMatch(/^graine-de-défi-[0-9A-Z]{7}$/u);
		expect(decodeChallenge(code, content, VERSION)).toEqual({ ok: true, challenge });
		expect(
			decodeChallenge(code.toLowerCase().replace('graine', 'graine'), content, VERSION).ok
		).toBe(true);
		const free = { ...challenge, ambition: null, startingJob: null };
		expect(decodeChallenge(encodeChallenge(free, content), content, VERSION)).toEqual({
			ok: true,
			challenge: free
		});
		expect(challengeConfig(challenge)).toEqual({
			seed: 'graine-de-défi',
			origin: 'origin.upper_class',
			engagement: 'engagement.press',
			region: challenge.region,
			ambition: 'ambition.minister',
			startingJob: 'half'
		});
	});

	it('refuse un code illisible ou d’une autre version mineure', () => {
		for (const code of ['', 'sans-profil', '-0200000', 'graine-02ZZZZZ', 'graine-02000']) {
			expect(decodeChallenge(code, content, VERSION).ok).toBe(false);
		}
		const other = decodeChallenge(encodeChallenge(challenge, content), content, '0.3.0');
		expect(other.ok).toBe(false);
		expect(!other.ok && other.message).toContain('version 0.2');
		expect(minorVersion('0.2.7')).toBe('0.2');
	});
});

describe('pseudonymes (B-27)', () => {
	it('normalise les espaces et refuse les formes douteuses', () => {
		expect(checkPseudonym('  Marianne   du 93 ')).toEqual({ ok: true, value: 'Marianne du 93' });
		expect(checkPseudonym('Zoé-L’Ardéchoise').ok).toBe(true);
		for (const bad of ['ab', 'x'.repeat(25), '<script>', '-tiret', 'a@b.fr']) {
			expect(checkPseudonym(bad).ok).toBe(false);
		}
		expect(pseudonymKey('Zoé  Martin')).toBe(pseudonymKey('zoe-martin'));
		expect(pseudonymMatches('Zoé Martin', 'zoe.martin')).toBe(true);
		expect(pseudonymMatches('', '')).toBe(false);
	});
});

describe('score d’un record (B-27)', () => {
	it('se calcule sur l’objectif atteint, comme au bilan', () => {
		const score = recordScore(deputy, content, VERSION);
		expect(score).not.toBeNull();
		expect(score?.ambition).toBe('ambition.deputy');
		expect(score?.quarters).toBe(deputy.player.ambition!.achievedTurn!);
		expect(score?.challenge).toBe(
			encodeChallenge(
				{
					version: '0.2',
					seed: 'a18',
					origin: 'origin.political_dynasty',
					engagement: deputy.player.engagement,
					region: content.defaultProfile.region,
					ambition: 'ambition.deputy',
					startingJob: null
				},
				content
			)
		);
	});

	it('pas de record sans objectif atteint, ni pour un objectif jugé en fin de carrière', () => {
		expect(recordScore(createGame({ seed: 'rien' }, content), content, VERSION)).toBeNull();
		expect(rankableAmbition('ambition.clean_hands', content)).toBe(false);
		expect(rankableAmbition('ambition.matignon', content)).toBe(true);
		expect(rankableAmbition(null, content)).toBe(false);
	});

	it('l’envoi ne contient ni prénom ni nom, et le service retrouve le même score', () => {
		const replay = recordReplay(deputy, content);
		expect(replay?.config.identity).toEqual({ gender: 'female' });
		expect(JSON.stringify(replay)).not.toContain('Martin');
		const outcome = scoreReplay(replay!, VERSION, content);
		expect(outcome).toEqual({
			ok: true,
			score: recordScore(deputy, content, VERSION),
			applied: replay!.commands.length
		});
	});

	it('le service refuse un rejeu falsifié', () => {
		const replay = recordReplay(deputy, content)!;
		const truncated = scoreReplay(
			{ ...replay, commands: replay.commands.slice(0, -4) },
			VERSION,
			content
		);
		expect(truncated).toEqual({
			ok: false,
			message: 'Le rejeu n’atteint pas l’objectif de carrière déclaré.'
		});
		const swapped = scoreReplay(
			{ ...replay, config: { ...replay.config, ambition: 'ambition.clean_hands' } },
			VERSION,
			content
		);
		expect(swapped.ok).toBe(false);
	});
});

function score(overrides: Partial<RecordScore>): RecordScore {
	return {
		ambition: 'ambition.deputy',
		origin: 'origin.working_class',
		engagement: 'engagement.union',
		region: 'region.x',
		startingJob: null,
		seed: 'graine',
		quarters: 20,
		achievedTurn: 20,
		challenge: 'graine-0200000',
		...overrides
	};
}

describe('base du classement (B-27)', () => {
	it('classe le meilleur record de chaque pseudonyme, sans doublon', () => {
		const store = new RecordStore(':memory:');
		const add = (pseudonym: string, quarters: number, hash: string, at: string) =>
			store.insert({
				version: '0.2',
				gameVersion: VERSION,
				rulesVersion: RULES_VERSION,
				contentVersion: content.version,
				pseudonym,
				score: score({ quarters }),
				commands: 10,
				replayHash: hash,
				replay: new Uint8Array([1]),
				submittedAt: at
			});
		expect(add('Alice', 30, 'h1', '2026-12-01T10:00:00Z')).toEqual({
			rank: 1,
			total: 1,
			duplicate: false
		});
		expect(add('Bob', 20, 'h2', '2026-12-01T11:00:00Z')).toEqual({
			rank: 1,
			total: 2,
			duplicate: false
		});
		expect(add('alice', 25, 'h3', '2026-12-01T12:00:00Z')).toEqual({
			rank: 2,
			total: 2,
			duplicate: false
		});
		expect(add('Bob', 20, 'h2', '2026-12-01T13:00:00Z')).toEqual({
			rank: 1,
			total: 2,
			duplicate: true
		});
		const board = store.leaderboard({ version: '0.2', ambition: 'ambition.deputy' }, 50);
		expect(board.entries.map((entry) => [entry.rank, entry.pseudonym, entry.quarters])).toEqual([
			[1, 'Bob', 20],
			[2, 'alice', 25]
		]);
		expect(store.leaderboard({ version: '0.3' }, 50).total).toBe(0);
		expect(store.leaderboard({ version: '0.2', origin: 'origin.upper_class' }, 50).total).toBe(0);
		expect(store.setHidden(2, true)).toBe(true);
		expect(store.leaderboard({ version: '0.2' }, 50).entries[0]?.pseudonym).toBe('alice');
		store.close();
	});
});

describe('file et limite de débit (B-27)', () => {
	it('borne la file et rend le statut de chaque envoi', async () => {
		const queue = new SubmissionQueue(1);
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => (release = resolve));
		expect(
			queue.push({ id: 'a', run: async () => (await gate, { status: 'rejected', message: 'a' }) })
		).toBe(true);
		expect(
			queue.push({ id: 'b', run: () => Promise.resolve({ status: 'rejected', message: 'b' }) })
		).toBe(true);
		expect(
			queue.push({ id: 'c', run: () => Promise.resolve({ status: 'rejected', message: 'c' }) })
		).toBe(false);
		expect(queue.status('a')).toEqual({ status: 'running' });
		expect(queue.status('b')).toEqual({ status: 'queued', position: 1 });
		release();
		await queue.drained();
		await queue.drained();
		expect(queue.status('b')).toEqual({ status: 'rejected', message: 'b' });
		expect(queue.status('z')).toBeNull();
	});

	it('limite les appels par adresse sur une fenêtre glissante', () => {
		const limiter = new RateLimiter(2, 1000);
		expect([limiter.take('ip', 0), limiter.take('ip', 10), limiter.take('ip', 20)]).toEqual([
			true,
			true,
			false
		]);
		expect(limiter.take('autre', 20)).toBe(true);
		expect(limiter.take('ip', 1011)).toBe(true);
	});
});

describe('API du classement (B-27)', () => {
	let server: Server;
	let base: string;
	let store: RecordStore;
	const origin = 'https://bencorb.github.io';

	beforeAll(async () => {
		store = new RecordStore(':memory:');
		const config = { ...readConfig({}), submitBurst: 3, readsPerMinute: 100 };
		server = createServer(
			createApp({
				config,
				store,
				queue: new SubmissionQueue(4),
				runner: (job) => Promise.resolve(scoreReplay(job.replay, job.gameVersion, content)),
				versions: {
					gameVersion: VERSION,
					rulesVersion: RULES_VERSION,
					contentVersion: content.version
				}
			})
		);
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	afterAll(() => {
		server.close();
		store.close();
	});

	const submission = (overrides: Partial<RecordSubmission> = {}): RecordSubmission => ({
		protocol: LEADERBOARD_PROTOCOL,
		pseudonym: 'Marianne',
		gameVersion: VERSION,
		rulesVersion: RULES_VERSION,
		contentVersion: content.version,
		replay: recordReplay(deputy, content)!,
		...overrides
	});
	const post = (body: unknown, ip = '1.1.1.1') =>
		fetch(`${base}/api/records`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': ip },
			body: typeof body === 'string' ? body : JSON.stringify(body)
		});

	async function settle(id: string): Promise<Record<string, unknown>> {
		for (let attempt = 0; attempt < 200; attempt += 1) {
			const status = (await (await fetch(`${base}/api/records/${id}`)).json()) as Record<
				string,
				unknown
			>;
			if (status.status !== 'queued' && status.status !== 'running') return status;
			await new Promise((resolve) => setTimeout(resolve, 10));
		}
		throw new Error('Envoi jamais traité');
	}

	it('publie les versions attendues', async () => {
		const response = await fetch(`${base}/api/health`);
		expect(await response.json()).toMatchObject({
			ok: true,
			version: '0.2',
			rulesVersion: RULES_VERSION,
			contentVersion: content.version
		});
	});

	it('rejoue l’envoi, classe le record et répond aux origines autorisées', async () => {
		const response = await post(submission());
		expect(response.status).toBe(202);
		expect(response.headers.get('access-control-allow-origin')).toBe(origin);
		const { id } = (await response.json()) as { id: string };
		const status = await settle(id);
		expect(status).toMatchObject({
			status: 'accepted',
			quarters: recordScore(deputy, content, VERSION)!.quarters,
			rank: 1,
			total: 1,
			duplicate: false
		});
		const board = (await (
			await fetch(`${base}/api/leaderboard?ambition=ambition.deputy`, {
				headers: { Origin: origin }
			})
		).json()) as { entries: { pseudonym: string }[] };
		expect(board.entries.map((entry) => entry.pseudonym)).toEqual(['Marianne']);
		const challenge = encodeURIComponent(String(status.challenge));
		const mini = (await (await fetch(`${base}/api/leaderboard?challenge=${challenge}`)).json()) as {
			total: number;
		};
		expect(mini.total).toBe(1);
		const foreign = await fetch(`${base}/api/health`, {
			headers: { Origin: 'https://exemple.org' }
		});
		expect(foreign.headers.get('access-control-allow-origin')).toBeNull();
	});

	it('refuse une autre version, un envoi mal formé ou un pseudonyme invalide', async () => {
		const stale = await post(submission({ rulesVersion: '0.1.0' }), '2.2.2.2');
		expect(stale.status).toBe(409);
		expect(((await stale.json()) as { error: string }).error).toContain('version 0.2.1');
		expect((await post('{pas du json', '2.2.2.2')).status).toBe(400);
		expect((await post({ ...submission(), score: 1 }, '3.3.3.3')).status).toBe(400);
		expect((await post(submission({ pseudonym: '<b>' }), '3.3.3.3')).status).toBe(400);
		const forged = await post(
			submission({ replay: { ...submission().replay, commands: [] }, pseudonym: 'Tricheur' }),
			'3.3.3.3'
		);
		const { id } = (await forged.json()) as { id: string };
		expect(await settle(id)).toMatchObject({ status: 'rejected' });
	});

	it('limite les envois par adresse', async () => {
		const statuses = [];
		for (let index = 0; index < 4; index += 1) statuses.push((await post('{}', '9.9.9.9')).status);
		expect(statuses).toEqual([400, 400, 400, 429]);
		expect((await fetch(`${base}/api/records/inconnu`)).status).toBe(404);
	});
});
