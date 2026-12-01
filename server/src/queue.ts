/**
 * File d'attente des envois (B-27) : un rejeu à la fois, longueur bornée. Le
 * statut d'un envoi reste lisible quelques heures, le temps que le jeu l'affiche.
 */
import type { SubmissionStatus } from '../../src/lib/game/leaderboard/index.ts';

export interface QueuedTask {
	readonly id: string;
	readonly run: () => Promise<SubmissionStatus>;
}

/** Durée de conservation du statut d'un envoi terminé. */
const STATUS_TTL_MS = 6 * 60 * 60_000;

export class SubmissionQueue {
	private readonly waiting: QueuedTask[] = [];
	private readonly statuses = new Map<string, { status: SubmissionStatus; at: number }>();
	private running: string | null = null;
	private idle: Promise<void> = Promise.resolve();

	private readonly maxWaiting: number;
	private readonly now: () => number;

	constructor(maxWaiting: number, now: () => number = Date.now) {
		this.maxWaiting = maxWaiting;
		this.now = now;
	}

	get size(): number {
		return this.waiting.length + (this.running ? 1 : 0);
	}

	/** Ajoute un envoi ; `false` si la file est pleine. */
	push(task: QueuedTask): boolean {
		if (this.waiting.length >= this.maxWaiting) return false;
		this.waiting.push(task);
		this.pump();
		return true;
	}

	status(id: string): SubmissionStatus | null {
		const position = this.waiting.findIndex((task) => task.id === id);
		if (position >= 0) return { status: 'queued', position: position + 1 };
		if (this.running === id) return { status: 'running' };
		return this.statuses.get(id)?.status ?? null;
	}

	/** Attend la fin des rejeux en cours (tests, arrêt propre). */
	drained(): Promise<void> {
		return this.idle;
	}

	private pump(): void {
		if (this.running || this.waiting.length === 0) return;
		const task = this.waiting.shift()!;
		this.running = task.id;
		this.idle = task
			.run()
			.catch((error: unknown): SubmissionStatus => ({
				status: 'rejected',
				message: `Erreur du service : ${error instanceof Error ? error.message : String(error)}`
			}))
			.then((status) => {
				this.forget();
				this.statuses.set(task.id, { status, at: this.now() });
				this.running = null;
				this.pump();
			});
	}

	private forget(): void {
		const limit = this.now() - STATUS_TTL_MS;
		for (const [id, entry] of this.statuses) if (entry.at < limit) this.statuses.delete(id);
	}
}
