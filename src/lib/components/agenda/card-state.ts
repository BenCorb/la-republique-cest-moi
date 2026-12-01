/**
 * Jouabilité d'une carte d'agenda : une carte qu'on ne peut plus ajouter au plan
 * est grisée, quelle que soit la raison (temps, budget, condition) et qu'elle
 * soit déjà au plan ou non. Reste vive si un format peut s'ajouter, directement
 * ou en payant de sa poche (B-09) ; une carte ciblée, si une cible le peut.
 */
import type { AgendaCardView } from '#lib/game/app/view-model.ts';

export function cardPlayable(entry: AgendaCardView): boolean {
	const formats = entry.item.formats ?? [];
	if (formats.length > 0) return formats.some((format) => format.addable || !!format.pocket);
	return entry.item.addable || !!entry.item.pocket;
}
