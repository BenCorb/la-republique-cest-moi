/**
 * Frontière navigateur : seul module de l'application qui touche au navigateur
 * (stockage local, horloge d'affichage, seed tirée de `crypto.getRandomValues`,
 * événement `storage` d'un autre onglet, téléchargement de fichier).
 */
import { loadContent } from '../content/load.ts';
import { SAVE_KEY, browserStorage, type ExportedSave } from '../persistence/index.ts';
import { GameController } from './controller.ts';
import { LeaderboardClient } from './leaderboard-client.ts';
import { GameSession } from './session.svelte.ts';

/**
 * Seed d'une nouvelle carrière. Paramètre d'essai : `?seed=…` dans l'adresse
 * impose la seed (tests, reproduction d'une partie) ; sinon tirage aléatoire.
 */
function browserSeed(): string {
	const forced = new URLSearchParams(window.location.search).get('seed');
	if (forced && forced.trim() === forced && forced.length > 0 && forced.length <= 64) return forced;
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createBrowserSession(): { session: GameSession; dispose: () => void } {
	const controller = new GameController({
		content: loadContent(),
		storage: browserStorage(),
		now: () => new Date().toISOString(),
		newSeed: browserSeed,
		gameVersion: __APP_VERSION__
	});
	const session = new GameSession(controller);
	const onStorage = (event: StorageEvent): void => {
		if (event.key === SAVE_KEY) controller.markExternalChange();
	};
	window.addEventListener('storage', onStorage);
	return {
		session,
		dispose: () => {
			window.removeEventListener('storage', onStorage);
			session.dispose();
		}
	};
}

/** Propose le fichier exporté au téléchargement. */
export function downloadExport(exported: ExportedSave): void {
	const url = URL.createObjectURL(new Blob([exported.text], { type: exported.mimeType }));
	const link = document.createElement('a');
	link.href = url;
	link.download = exported.fileName;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Retour de partie (P3-42) : la sauvegarde et une note libre dans un seul
 * fichier JSON, à envoyer à qui l'on veut. Aucun serveur.
 */
export function downloadFeedback(exported: ExportedSave, note: string, seed: string): void {
	const text = JSON.stringify(
		{
			format: 'la-republique-cest-moi/retour',
			version: 1,
			note,
			save: JSON.parse(exported.text) as unknown
		},
		null,
		2
	);
	const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
	const link = document.createElement('a');
	link.href = url;
	link.download = `retour-${seed.replace(/[^A-Za-z0-9_-]+/gu, '-').slice(0, 40)}.json`;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}

const FIRST_STEPS_KEY = 'la-republique-cest-moi:premiers-pas-masques';

/** Premiers pas masqués (P3-40) : préférence de ce navigateur, jamais de l'état de jeu. */
export function readFirstStepsHidden(): boolean {
	try {
		return globalThis.localStorage?.getItem(FIRST_STEPS_KEY) === '1';
	} catch {
		return false;
	}
}

export function writeFirstStepsHidden(hidden: boolean): void {
	try {
		if (hidden) globalThis.localStorage?.setItem(FIRST_STEPS_KEY, '1');
		else globalThis.localStorage?.removeItem(FIRST_STEPS_KEY);
	} catch {
		// Stockage indisponible : la préférence ne vaut que pour la session.
	}
}

/** Client du classement en ligne (B-27), sur le `fetch` du navigateur. */
export function browserLeaderboard(): LeaderboardClient {
	return new LeaderboardClient(__LEADERBOARD_URL__, (input, init) => fetch(input, init));
}

/** Code de défi présent dans l'adresse (`?defi=…`, B-27), sinon `null`. */
export function challengeCodeFromUrl(): string | null {
	const code = new URLSearchParams(window.location.search).get('defi');
	return code && code.length <= 80 ? code : null;
}

/** Lien de défi vers cette page (B-27) : la même adresse, avec le seul code. */
export function challengeLink(code: string): string {
	const url = new URL(window.location.href);
	url.search = '';
	url.hash = '';
	url.searchParams.set('defi', code);
	return url.toString();
}

/** Copie un texte dans le presse-papiers ; `false` si le navigateur le refuse. */
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

const PSEUDONYM_KEY = 'la-republique-cest-moi:pseudonyme';

/** Dernier pseudonyme publié (B-27) : commodité de ce navigateur, jamais envoyée ailleurs. */
export function readPseudonym(): string {
	try {
		return globalThis.localStorage?.getItem(PSEUDONYM_KEY) ?? '';
	} catch {
		return '';
	}
}

export function writePseudonym(pseudonym: string): void {
	try {
		globalThis.localStorage?.setItem(PSEUDONYM_KEY, pseudonym);
	} catch {
		// Stockage indisponible : le pseudonyme sera redemandé.
	}
}
