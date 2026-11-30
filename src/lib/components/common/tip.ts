import { closeLayer, openLayer, placeBubble } from './tip-place.ts';

/**
 * Infobulle du design en action Svelte (`use:tip={texte}`, B-21) : même bulle que
 * `Tip.svelte`, posée sur un élément existant (segment, icône, bouton-icône) à la
 * place de l'attribut `title` natif. Survol seulement ; le texte doit déjà être lu
 * par ailleurs (nom accessible, texte masqué) : la bulle est `aria-hidden`.
 * Curseur « ? », sauf sur un bouton, un lien, une étiquette cliquable ou dans une carte
 * (ils gardent leur curseur).
 */
const BUBBLE_MAX = 288;
let bubble: HTMLDivElement | null = null;
let owner: HTMLElement | null = null;

function ensureBubble(): HTMLDivElement {
	if (bubble && bubble.isConnected) return bubble;
	bubble = document.createElement('div');
	bubble.className = 'rc-tip__bubble';
	bubble.setAttribute('aria-hidden', 'true');
	bubble.style.maxWidth = `${BUBBLE_MAX}px`;
	bubble.hidden = true;
	document.body.appendChild(bubble);
	window.addEventListener('scroll', hideBubble, { capture: true, passive: true });
	return bubble;
}

function hideBubble(): void {
	if (bubble) {
		closeLayer(bubble);
		bubble.hidden = true;
	}
	owner = null;
}

function showBubble(node: HTMLElement, text: string): void {
	const element = ensureBubble();
	element.textContent = text;
	element.hidden = false;
	openLayer(element);
	placeBubble(element, node);
	owner = node;
}

export function tip(
	node: HTMLElement,
	initial: string | null | undefined
): { update: (text: string | null | undefined) => void; destroy: () => void } {
	let text = initial ?? null;
	const button =
		node.closest('button, .rc-card, .rc-mini, .rc-row') !== null ||
		node.tagName === 'A' ||
		node.tagName === 'LABEL';
	const enter = (): void => {
		if (text) showBubble(node, text);
	};
	const leave = (): void => {
		if (owner === node) hideBubble();
	};
	const apply = (): void => {
		node.style.cursor = text && !button ? 'help' : '';
	};
	apply();
	node.addEventListener('mouseenter', enter);
	node.addEventListener('mouseleave', leave);
	return {
		update(next) {
			text = next ?? null;
			apply();
			if (owner === node) {
				if (text) showBubble(node, text);
				else hideBubble();
			}
		},
		destroy() {
			node.removeEventListener('mouseenter', enter);
			node.removeEventListener('mouseleave', leave);
			if (owner === node) hideBubble();
		}
	};
}
