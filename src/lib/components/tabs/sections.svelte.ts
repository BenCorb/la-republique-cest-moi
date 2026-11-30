/**
 * Demandes d'ouverture posées par la coque pendant la session (le fil de presse de
 * l'en-tête ouvre les actualités de La France) : un état d'interface, hors
 * sauvegarde. Plus aucune section ne se replie (audit B-21).
 */
import type { SectionId } from '#lib/game/app/view-model.ts';

const opened = $state<Partial<Record<SectionId, boolean>>>({});

export function isOpen(id: SectionId, initial: boolean): boolean {
	return opened[id] ?? initial;
}

export function setOpen(id: SectionId, value: boolean): void {
	opened[id] = value;
}
