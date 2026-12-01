/**
 * Exécuteur de rejeu dans un `Worker` (B-27) : un seul fil, réutilisé ; en cas de
 * dépassement du temps ou de la mémoire, il est arrêté puis recréé au rejeu
 * suivant. Le Raspberry Pi n'a qu'environ 1 Go de mémoire : un rejeu à la fois.
 */
import { Worker } from 'node:worker_threads';
import type { ReplayOutcome, ReplayRunner } from './replay-protocol.ts';

interface Pending {
	readonly resolve: (outcome: ReplayOutcome) => void;
	readonly timer: NodeJS.Timeout;
}

export function workerRunner(options: { timeoutMs: number; memoryMb: number }): ReplayRunner & {
	/** Démarre le fil et rend la version du catalogue qu'il a chargée. */
	warmUp: () => Promise<string>;
	close: () => Promise<void>;
} {
	let worker: Worker | null = null;
	let ready: Promise<string> | null = null;
	const pending = new Map<string, Pending>();

	const fail = (message: string): void => {
		for (const [id, entry] of pending) {
			clearTimeout(entry.timer);
			entry.resolve({ ok: false, message });
			pending.delete(id);
		}
	};

	const start = (): Promise<string> => {
		const created = new Worker(new URL('./replay-worker.ts', import.meta.url), {
			resourceLimits: { maxOldGenerationSizeMb: options.memoryMb }
		});
		worker = created;
		ready = new Promise((resolve, reject) => {
			created.once('error', reject);
			created.on(
				'message',
				(message: {
					ready?: true;
					contentVersion?: string;
					id?: string;
					outcome?: ReplayOutcome;
				}) => {
					if (message.ready) {
						resolve(message.contentVersion ?? '');
						return;
					}
					const entry = message.id ? pending.get(message.id) : undefined;
					if (!entry || !message.id || !message.outcome) return;
					clearTimeout(entry.timer);
					pending.delete(message.id);
					entry.resolve(message.outcome);
				}
			);
		});
		created.on('error', (error: Error) => {
			fail(`Rejeu interrompu : ${error.message}`);
		});
		created.on('exit', () => {
			if (worker === created) {
				worker = null;
				ready = null;
			}
			fail('Rejeu interrompu.');
		});
		return ready;
	};

	const run: ReplayRunner = async (job) => {
		if (!worker || !ready) await start();
		else await ready;
		const current = worker;
		if (!current) return { ok: false, message: 'Rejeu indisponible.' };
		return new Promise<ReplayOutcome>((resolve) => {
			const timer = setTimeout(() => {
				pending.delete(job.id);
				resolve({ ok: false, message: 'Le rejeu a pris trop de temps.' });
				void current.terminate();
			}, options.timeoutMs);
			pending.set(job.id, { resolve, timer });
			current.postMessage(job);
		});
	};

	return Object.assign(run, {
		warmUp: (): Promise<string> => ready ?? start(),
		close: async (): Promise<void> => {
			fail('Service arrêté.');
			await worker?.terminate();
		}
	});
}
