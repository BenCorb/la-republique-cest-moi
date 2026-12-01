/**
 * Base du classement (B-27) : SQLite intégré à Node (`node:sqlite`), un seul
 * fichier sur le volume `data/`. Seuls le pseudonyme, le score, le profil de
 * départ et le rejeu (compressé, pour un contrôle ultérieur) sont conservés :
 * aucune adresse, aucun compte, aucune donnée personnelle.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import {
	pseudonymKey,
	type LeaderboardEntry,
	type LeaderboardQuery,
	type RecordScore
} from '../../src/lib/game/leaderboard/index.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
	id INTEGER PRIMARY KEY,
	version TEXT NOT NULL,
	game_version TEXT NOT NULL,
	rules_version TEXT NOT NULL,
	content_version TEXT NOT NULL,
	pseudonym TEXT NOT NULL,
	pseudonym_key TEXT NOT NULL,
	ambition TEXT NOT NULL,
	origin TEXT NOT NULL,
	engagement TEXT NOT NULL,
	region TEXT NOT NULL,
	starting_job TEXT,
	seed TEXT NOT NULL,
	challenge TEXT NOT NULL,
	quarters INTEGER NOT NULL,
	achieved_turn INTEGER NOT NULL,
	commands INTEGER NOT NULL,
	replay_hash TEXT NOT NULL,
	replay BLOB NOT NULL,
	submitted_at TEXT NOT NULL,
	hidden INTEGER NOT NULL DEFAULT 0,
	UNIQUE (replay_hash, pseudonym_key)
);
CREATE INDEX IF NOT EXISTS records_category ON records (version, ambition, quarters, submitted_at);
CREATE INDEX IF NOT EXISTS records_challenge ON records (challenge, quarters, submitted_at);
`;

export interface NewRecord {
	readonly version: string;
	readonly gameVersion: string;
	readonly rulesVersion: string;
	readonly contentVersion: string;
	readonly pseudonym: string;
	readonly score: RecordScore;
	readonly commands: number;
	readonly replayHash: string;
	/** Rejeu compressé (gzip du JSON envoyé). */
	readonly replay: Uint8Array;
	readonly submittedAt: string;
}

export interface Placement {
	readonly rank: number;
	readonly total: number;
	readonly duplicate: boolean;
}

/** Meilleur record de chaque pseudonyme, puis classement (trimestres, puis antériorité). */
const BEST = `
WITH filtered AS (
	SELECT * FROM records WHERE hidden = 0 AND version = :version
		AND (:ambition IS NULL OR ambition = :ambition)
		AND (:origin IS NULL OR origin = :origin)
		AND (:engagement IS NULL OR engagement = :engagement)
		AND (:challenge IS NULL OR challenge = :challenge)
), best AS (
	SELECT *, ROW_NUMBER() OVER (
		PARTITION BY pseudonym_key ORDER BY quarters, submitted_at, id
	) AS nth FROM filtered
)
SELECT id, pseudonym, quarters, ambition, origin, engagement, challenge, submitted_at,
	RANK() OVER (ORDER BY quarters) AS rank
FROM best WHERE nth = 1 ORDER BY quarters, submitted_at, id`;

interface BestRow {
	readonly id: number;
	readonly pseudonym: string;
	readonly quarters: number;
	readonly ambition: string;
	readonly origin: string;
	readonly engagement: string;
	readonly challenge: string;
	readonly submitted_at: string;
	readonly rank: number;
}

export class RecordStore {
	readonly db: DatabaseSync;

	constructor(path: string) {
		if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
		this.db = new DatabaseSync(path);
		this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
		this.db.exec(SCHEMA);
	}

	close(): void {
		this.db.close();
	}

	/** Enregistre un record (ou retrouve le même envoi) et le place dans son objectif. */
	insert(record: NewRecord): Placement {
		const key = pseudonymKey(record.pseudonym);
		const existing = this.db
			.prepare('SELECT id FROM records WHERE replay_hash = ? AND pseudonym_key = ?')
			.get(record.replayHash, key);
		if (!existing) {
			this.db
				.prepare(
					`INSERT INTO records (version, game_version, rules_version, content_version, pseudonym,
						pseudonym_key, ambition, origin, engagement, region, starting_job, seed, challenge,
						quarters, achieved_turn, commands, replay_hash, replay, submitted_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.run(
					record.version,
					record.gameVersion,
					record.rulesVersion,
					record.contentVersion,
					record.pseudonym,
					key,
					record.score.ambition,
					record.score.origin,
					record.score.engagement,
					record.score.region,
					record.score.startingJob,
					record.score.seed,
					record.score.challenge,
					record.score.quarters,
					record.score.achievedTurn,
					record.commands,
					record.replayHash,
					record.replay,
					record.submittedAt
				);
		}
		const rows = this.best({ version: record.version, ambition: record.score.ambition });
		// Rang du meilleur record de ce pseudonyme : celui-ci, ou un meilleur plus ancien.
		const mine = rows.find((row) => pseudonymKey(row.pseudonym) === key);
		return {
			rank: mine?.rank ?? rows.length,
			total: rows.length,
			duplicate: existing !== undefined
		};
	}

	leaderboard(
		query: LeaderboardQuery,
		limit: number
	): { entries: LeaderboardEntry[]; total: number } {
		const rows = this.best(query);
		return {
			total: rows.length,
			entries: rows.slice(0, limit).map((row) => ({
				rank: row.rank,
				pseudonym: row.pseudonym,
				quarters: row.quarters,
				ambition: row.ambition,
				origin: row.origin,
				engagement: row.engagement,
				challenge: row.challenge,
				submittedOn: row.submitted_at.slice(0, 10)
			}))
		};
	}

	/** Masque (ou rétablit) un record : modération, sans rien effacer. */
	setHidden(id: number, hidden: boolean): boolean {
		return (
			this.db.prepare('UPDATE records SET hidden = ? WHERE id = ?').run(hidden ? 1 : 0, id)
				.changes > 0
		);
	}

	/** Copie cohérente de la base, même en service (API de sauvegarde de SQLite). */
	async backupTo(path: string): Promise<void> {
		mkdirSync(dirname(path), { recursive: true });
		await backup(this.db, path);
	}

	private best(query: LeaderboardQuery): BestRow[] {
		return this.db.prepare(BEST).all({
			version: query.version,
			ambition: query.ambition ?? null,
			origin: query.origin ?? null,
			engagement: query.engagement ?? null,
			challenge: query.challenge ?? null
		}) as unknown as BestRow[];
	}
}
