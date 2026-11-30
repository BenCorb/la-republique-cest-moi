/**
 * Projection des effets incertains (B-12, D-03, fiche docs/features/agenda.md) :
 * fourchette chiffrée quand un titulaire lit la grandeur, direction et intensité
 * seulement (↑, ↑↑, ↓, ↓↓, ↕) quand le poste est vacant, et rappel de « la
 * dernière fois » tiré du journal. Fonctions pures, sans PRNG ni information cachée :
 * une fourchette non lue n'est jamais chiffrée, ni sur la carte ni dans les totaux.
 */
import type { Content, ResourceId } from '../../content/types.ts';
import type { EffectForecast, EffectRange, GameState } from '../../engine/index.ts';
import { directionArrow, forecastArrow, formatTurn } from '../../engine/index.ts';
import { GAUGE_NAMES, RESOURCE_NAMES } from '../format.ts';
import { effectChip, effectChips, joinFrench, type ChipView } from './shared.ts';

const ARROW_WORDS: Readonly<Record<string, string>> = {
	'↑': 'en hausse',
	'↑↑': 'en nette hausse',
	'↓': 'en baisse',
	'↓↓': 'en nette baisse',
	'↕': 'incertain, dans un sens ou dans l’autre'
};

function quantityName(range: EffectRange, content: Content): string {
	switch (range.kind) {
		case 'resource':
			return RESOURCE_NAMES[range.resource];
		case 'gauge':
			return GAUGE_NAMES[range.gauge];
		case 'support':
			return `Soutien : ${content.supportGroups[range.group]?.label ?? range.group}`;
		default:
			return '';
	}
}

function postLabel(postId: string, content: Content): string {
	return content.posts[postId]?.label ?? postId;
}

/** Lecteur d'une fourchette chiffrée : le poste, ou l'instinct que donne l'origine (B-13). */
function readerLabel(forecast: EffectForecast, content: Content): string {
	return forecast.byOrigin ? 'votre instinct (origine)' : postLabel(forecast.postId, content);
}

/**
 * Pastille d'un effet prévu : chiffrée si un titulaire la lit (ou si l'effet est
 * exact), sinon la flèche de direction et d'intensité, avec le poste à pourvoir.
 */
export function forecastChip(
	range: EffectRange,
	forecast: EffectForecast | null,
	content: Content
): ChipView {
	const chip = effectChip(range, content);
	if (forecast === null) return chip;
	if (forecast.competence !== null)
		return {
			...chip,
			text: `${chip.text} (lu par : ${readerLabel(forecast, content)})`
		};
	const arrow = forecastArrow(forecast, content);
	return {
		...chip,
		value: arrow,
		variable: true,
		text: `${quantityName(range, content)} ${ARROW_WORDS[arrow] ?? ''} (non chiffré : poste « ${postLabel(forecast.postId, content)} » à pourvoir)`
	};
}

/**
 * Note de lecture d'une carte (B-12) : postes qui chiffrent ses fourchettes, et
 * postes vacants qui n'en donnent que la direction ; `null` si l'action est exacte.
 */
export function forecastNote(
	forecasts: readonly (EffectForecast | null)[],
	content: Content
): string | null {
	const read = new Set<string>();
	const vacant = new Set<string>();
	for (const forecast of forecasts) {
		if (!forecast) continue;
		if (forecast.competence === null) vacant.add(postLabel(forecast.postId, content));
		else read.add(readerLabel(forecast, content));
	}
	if (read.size === 0 && vacant.size === 0) return null;
	const parts: string[] = [];
	if (read.size > 0) parts.push(`Fourchettes chiffrées par : ${joinFrench([...read])}.`);
	if (vacant.size > 0)
		parts.push(
			`Sans titulaire, direction seulement : ${joinFrench([...vacant])}. Un titulaire compétent resserre la fourchette vers le bon côté.`
		);
	return parts.join(' ');
}

/** Totaux du plan (B-12) : ressources dont une part prévue n'est pas lue par un titulaire. */
export function unreadResources(
	steps: readonly {
		readonly effects: readonly EffectRange[];
		readonly forecasts: readonly (EffectForecast | null)[];
		readonly issues: readonly unknown[];
	}[]
): Set<ResourceId> {
	const unread = new Set<ResourceId>();
	for (const step of steps) {
		if (step.issues.length > 0) continue;
		step.forecasts.forEach((forecast, index) => {
			const range = step.effects[index];
			if (forecast?.competence === null && range?.kind === 'resource') unread.add(range.resource);
		});
	}
	return unread;
}

/** Pastille d'un total non chiffré : direction et intensité de l'ensemble. */
export function unreadTotalChip(
	resource: ResourceId,
	min: number,
	max: number,
	content: Content
): ChipView {
	const chip = effectChip({ kind: 'resource', resource, min, max }, content);
	const quantity = resource === 'influence' ? 'influence' : 'money';
	const arrow = directionArrow(min, max, content.balance.forecast.quantities[quantity].strong);
	return {
		...chip,
		value: arrow,
		variable: true,
		text: `${RESOURCE_NAMES[resource]} ${ARROW_WORDS[arrow] ?? ''} (non chiffré : poste à pourvoir)`
	};
}

/** Mot court d'une direction, pour une cellule d'en-tête (la flèche y est déjà une icône). */
const SHORT_ARROW_WORDS: Readonly<Record<string, string>> = {
	'↑': 'en hausse',
	'↑↑': 'en nette hausse',
	'↓': 'en baisse',
	'↓↓': 'en nette baisse',
	'↕': 'incertain'
};

/**
 * Texte d'un total non chiffré, sans flèche : les tuiles affichent déjà le sens
 * par une icône. `short` donne le seul mot de direction (en-tête), la forme longue
 * le détail (infobulle, lecteur d'écran).
 */
export function unreadTotalText(
	resource: ResourceId,
	min: number,
	max: number,
	content: Content,
	short = false
): string {
	const quantity = resource === 'influence' ? 'influence' : 'money';
	const arrow = directionArrow(min, max, content.balance.forecast.quantities[quantity].strong);
	if (short) return SHORT_ARROW_WORDS[arrow] ?? 'non chiffré';
	return `${ARROW_WORDS[arrow] ?? 'variation'}, non chiffré (poste à pourvoir)`;
}

/** « La dernière fois » (D-03) : résultat réel de la dernière exécution d'une action. */
export interface LastTimeView {
	readonly turn: string;
	/** Libellé de l'action jouée (format d'une famille à l'échelle). */
	readonly label: string;
	readonly chips: readonly ChipView[];
}

/**
 * Dernière exécution de l'une des actions `ids` (une action, ou les formats d'une
 * famille), tirée du journal : variations réellement appliquées, coûts compris.
 */
export function lastTime(
	ids: readonly string[],
	state: GameState,
	content: Content
): LastTimeView | null {
	for (let index = state.history.length - 1; index >= 0; index -= 1) {
		const entry = state.history[index]!;
		if (entry.type !== 'turn.resolved') continue;
		for (let step = entry.steps.length - 1; step >= 0; step -= 1) {
			const record = entry.steps[step]!;
			if (record.kind !== 'action' || !ids.includes(record.id)) continue;
			const { chips } = effectChips({ ...record, people: [] }, state, content);
			return {
				turn: formatTurn(entry.turn),
				label: content.actions[record.id]?.label ?? record.id,
				chips
			};
		}
	}
	return null;
}
