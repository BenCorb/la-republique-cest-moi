/**
 * Fil de rejeu (B-27) : charge le catalogue une fois, puis rejoue chaque partie
 * reçue avec le moteur du jeu et renvoie le score qu'il calcule lui-même. Isolé
 * dans un `Worker` à mémoire bornée : un rejeu trop long ou trop gourmand est
 * interrompu sans faire tomber le service.
 */
import { parentPort } from 'node:worker_threads';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import type { ReplayJob, ReplayOutcome } from './replay-protocol.ts';
import { scoreReplay } from './replay-score.ts';

const content = loadContentFromFiles();

parentPort?.on('message', (job: ReplayJob) => {
	let outcome: ReplayOutcome;
	try {
		outcome = scoreReplay(job.replay, job.gameVersion, content);
	} catch (error) {
		outcome = {
			ok: false,
			message: `Rejeu impossible : ${error instanceof Error ? error.message : String(error)}`
		};
	}
	parentPort?.postMessage({ id: job.id, outcome });
});
parentPort?.postMessage({ ready: true, contentVersion: content.version });
