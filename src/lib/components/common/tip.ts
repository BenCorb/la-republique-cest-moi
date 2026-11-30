/**
 * Infobulle du design en action Svelte (`use:tip={texte}`, B-21) : même bulle que
 * `Tip.svelte`, posée sur un élément existant (segment, icône, bouton-icône) à la
 * place de l'attribut `title` natif. Survol seulement ; le texte doit déjà être lu
 * par ailleurs (nom accessible, texte masqué) : la bulle est `aria-hidden`.
 * Curseur « ? », sauf sur un bouton (il garde la main).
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
	if (bubble) bubble.hidden = true;
	owner = null;
}

function showBubble(node: HTMLElement, text: string): void {
	const element = ensureBubble();
	element.textContent = text;
	element.hidden = false;
	const rect = node.getBoundingClientRect();
	const below = rect.bottom + 120 < window.innerHeight;
	const left = Math.max(
		8,
		Math.min(rect.left + rect.width / 2 - BUBBLE_MAX / 2, window.innerWidth - BUBBLE_MAX - 8)
	);
	element.style.left = `${left}px`;
	element.style.top = `${below ? rect.bottom + 6 : rect.top - 6}px`;
	element.style.translate = below ? '' : '0 -100%';
	owner = node;
}

export function tip(
	node: HTMLElement,
	initial: string | null | undefined
): { update: (text: string | null | undefined) => void; destroy: () => void } {
	let text = initial ?? null;
	const button = node.closest('button') !== null || node.tagName === 'A';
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
