/**
 * Position d'une bulle d'infobulle (B-21) : centrée sur l'élément d'après sa largeur
 * réelle (et non la largeur maximale), au-dessous, ou au-dessus s'il manque la place,
 * toujours dans la fenêtre. La bulle passe dans la couche supérieure (`popover`) pour
 * rester visible au-dessus d'une fiche ouverte (dialogue modal).
 */
const MARGIN = 8;
const GAP = 6;

export function openLayer(bubble: HTMLElement): void {
	if (!bubble.hasAttribute('popover')) bubble.setAttribute('popover', 'manual');
	if (typeof bubble.showPopover === 'function' && !bubble.matches(':popover-open')) {
		bubble.showPopover();
	}
}

export function closeLayer(bubble: HTMLElement): void {
	if (typeof bubble.hidePopover === 'function' && bubble.matches(':popover-open')) {
		bubble.hidePopover();
	}
}

/** Place la bulle (déjà visible et remplie) sous ou au-dessus de son élément. */
export function placeBubble(bubble: HTMLElement, anchor: HTMLElement): void {
	const rect = anchor.getBoundingClientRect();
	const width = bubble.offsetWidth;
	const height = bubble.offsetHeight;
	const left = Math.max(
		MARGIN,
		Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - MARGIN)
	);
	const below = rect.bottom + GAP + height <= window.innerHeight - MARGIN;
	const top = below ? rect.bottom + GAP : Math.max(MARGIN, rect.top - GAP - height);
	bubble.style.left = `${left}px`;
	bubble.style.top = `${top}px`;
}
