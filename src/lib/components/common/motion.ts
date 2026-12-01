/**
 * Juice (B-26, DESIGN.md §12) : réglages communs des animations de réponse.
 *
 * Règles : 150 à 400 ms par geste, amplitude proportionnée à l'enjeu, toujours
 * passables (un clic ou une touche pendant la séquence la termine), et aucune
 * animation quand le système demande moins de mouvement. Les animations CSS
 * partent d'un état caché vers le style naturel de l'élément : retirer
 * l'animation (passer, mouvement réduit) laisse toujours l'état final lisible.
 */
import { backOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';

/** Le système demande moins d'animations (ou rendu hors navigateur). */
export function reducedMotion(): boolean {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Durées du dépouillement de fin de trimestre, en millisecondes. */
export const DEAL = {
	/** Retournement d'une carte. */
	flip: 320,
	/** Écart entre deux cartes, réduit quand le plan est long. */
	stagger: 140,
	/** Durée totale visée pour la distribution, quel que soit le nombre de cartes. */
	budget: 840,
	/** Dé qui roule après le retournement d'une carte à issue contrastée. */
	roll: 380,
	/** Écart entre deux compteurs de variation. */
	counter: 45
} as const;

/** Délai de la carte `index` sur `count` : la distribution tient dans le budget. */
export function dealDelay(index: number, count: number): number {
	const step = count > 1 ? Math.min(DEAL.stagger, DEAL.budget / (count - 1)) : 0;
	return Math.round(index * step);
}

/** Fin de la distribution : instant où la dernière carte est retournée. */
export function dealEnd(count: number): number {
	return count === 0 ? 0 : dealDelay(count - 1, count) + DEAL.flip;
}

/**
 * Notes déjà mises en scène dans cette page : une note rouverte depuis l'en-tête
 * s'affiche d'emblée, sans rejouer la séquence (état d'interface, hors sauvegarde).
 */
const staged = new Set<string>();

/** Vrai la première fois qu'une note (par sa clé) est montrée dans la page. */
export function firstShowing(key: string): boolean {
	if (staged.has(key)) return false;
	staged.add(key);
	return true;
}

/**
 * Entrée d'une mini-carte dans le carnet (B-26) : elle glisse depuis l'agenda,
 * à gauche, et se pose avec un léger rebond. Rien sous mouvement réduit.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- signature imposée par `in:`
export function slideIntoPlan(_node: Element): TransitionConfig {
	if (reducedMotion()) return { duration: 0 };
	return {
		duration: 300,
		easing: backOut,
		css: (t, u) => `opacity: ${Math.min(1, t * 2)}; translate: ${-28 * u}px ${-6 * u}px;`
	};
}
