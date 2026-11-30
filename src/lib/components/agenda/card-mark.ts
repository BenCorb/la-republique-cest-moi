/**
 * Marque d'une carte d'agenda (B-21) : même icône et même libellé sur la carte
 * et dans sa fiche. Les cartes tirées disent « Ce trimestre » ; les habituelles
 * (« Toujours là ») n'en portent pas.
 */
import { Clock, RefreshCw, TriangleExclamationPoint } from '@lucide/svelte';
import type { AgendaCardView } from '#lib/game/app/view-model.ts';

const KIND_MARK = {
	rotation: RefreshCw,
	context: TriangleExclamationPoint,
	opportunity: Clock
} as const;

export interface CardMark {
	icon: (typeof KIND_MARK)[keyof typeof KIND_MARK];
	label: string;
}

export function cardMark(entry: AgendaCardView): CardMark | null {
	if (entry.kind === 'always') return null;
	const drawn = entry.kind === 'rotation' || entry.kind === 'opportunity';
	return { icon: KIND_MARK[entry.kind], label: drawn ? 'Ce trimestre' : entry.kindLabel };
}
