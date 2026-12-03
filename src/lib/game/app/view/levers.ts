/**
 * Leviers de progression et issues contrastées (B-24) : textes de l'agenda, du
 * journal et de la note de cabinet. Lecture seule de l'état et du catalogue.
 */
import type { ActionDefinition, Content, LeverQuantity, LeverSource } from '../../content/types.ts';
import {
	actionLevers,
	activistTier,
	supportGainPercent,
	agendaThemeOf,
	hashSeed,
	type ActivityOutcome,
	type GameState,
	type LeverContext
} from '../../engine/index.ts';

const QUANTITY_NAMES: Readonly<Record<LeverQuantity, string>> = {
	influence: 'influence',
	politicalBudget: 'budget politique',
	personalCash: 'argent personnel',
	support: 'soutiens',
	exposure: 'exposition',
	preparation: 'préparation de campagne'
};

/** Multiplicateur lisible : « ×1,5 ». */
export function formatTimes(percent: number): string {
	const value = percent / 100;
	return `×${String(Number.isInteger(value) ? value : Number(value.toFixed(1))).replace('.', ',')}`;
}

/** Ce qui fait grandir un levier, dit au joueur. */
function sourceText(source: LeverSource, state: GameState, content: Content): string {
	switch (source) {
		case 'activists':
			return `votre base militante (${activistTier(state.player.activists, content).label.toLowerCase()})`;
		case 'influence':
			return 'votre influence';
		case 'rank': {
			const mandate = state.mandates
				.filter((entry) => entry.status === 'active')
				.map((entry) => content.mandates[entry.mandateId])
				.filter((entry) => entry !== undefined)
				.sort((left, right) => right.rank - left.rank)[0];
			return mandate ? `votre rang (${mandate.label.toLowerCase()})` : 'votre rang';
		}
		case 'media':
			return 'vos relations avec la presse';
		default: {
			const unknown: never = source;
			return String(unknown);
		}
	}
}

/**
 * Levier d'une activité, en clair, un seul chiffre net par grandeur (B-31, N5a) :
 * « Levier ×2,5 grâce à votre base militante (comité local) : soutiens,
 * préparation de campagne ». Un groupe électoral déjà acquis a son propre
 * chiffre, levier et rendements décroissants composés : « classes populaires :
 * ×0,9 (soutien déjà acquis) ». `null` sans levier.
 */
export function leverNote(
	definition: ActionDefinition,
	context: LeverContext,
	state: GameState,
	content: Content
): string | null {
	const levers = actionLevers(definition, context, content);
	if (levers.length === 0) return null;
	const theme = agendaThemeOf(definition, content);
	const slowed = slowedGroups(definition, context, content);
	const groups = new Map<string, { percent: number; source: LeverSource; names: string[] }>();
	for (const lever of levers) {
		// Tous les gains de soutien freinés : le chiffre du levier ne s'applique à aucun.
		if (
			lever.quantity === 'support' &&
			slowed.length > 0 &&
			!hasFullSupportGain(definition, slowed)
		) {
			continue;
		}
		const key = `${lever.source}:${lever.percent}`;
		const group = groups.get(key) ?? { percent: lever.percent, source: lever.source, names: [] };
		group.names.push(
			lever.quantity === 'support' && slowed.length > 0
				? 'autres soutiens'
				: QUANTITY_NAMES[lever.quantity]
		);
		groups.set(key, group);
	}
	const parts = [...groups.values()].map(({ percent, source, names }) =>
		percent > 100
			? `${formatTimes(percent)} grâce à ${sourceText(source, state, content)} : ${names.join(', ')}`
			: `${names.join(', ')} : ${formatTimes(percent)}, grandit avec ${sourceText(source, state, content)}`
	);
	const net = slowed.map(
		(groupId) =>
			`${(content.supportGroups[groupId]?.label ?? groupId).toLocaleLowerCase('fr')} : ${formatTimes(supportGainPercent(groupId, theme, context, content))} (soutien déjà acquis, plus long à faire grandir)`
	);
	return `Levier ${[...parts, ...net].join(' ; ')}. Gains et pertes déjà multipliés.`;
}

/**
 * Rendements décroissants (B-28) : groupes électoraux dont un gain de cette
 * activité est freiné parce qu'ils vous soutiennent déjà beaucoup.
 */
function slowedGroups(
	definition: ActionDefinition,
	context: LeverContext,
	content: Content
): string[] {
	const slowed: string[] = [];
	for (const effect of definition.effects) {
		if (effect.op !== 'addSupport' || effect.value <= 0) continue;
		if (content.supportGroups[effect.group]?.kind !== 'electoral') continue;
		if ((context.climb?.[effect.group] ?? 100) < 100 && !slowed.includes(effect.group)) {
			slowed.push(effect.group);
		}
	}
	return slowed;
}

/** Un effet de soutien n'est pas freiné : gain d'un autre groupe, ou perte. */
function hasFullSupportGain(definition: ActionDefinition, slowed: readonly string[]): boolean {
	return definition.effects.some(
		(effect) => effect.op === 'addSupport' && !slowed.includes(effect.group)
	);
}

/**
 * Campagne d'un colistier (B-31, N7) : ce que vaut sa préparation pour la liste
 * qui l'accueille, sur les cartes qui préparent la campagne. `null` hors liste.
 */
export function colistierNote(
	lived: ActionDefinition,
	state: GameState,
	content: Content
): string | null {
	if (!lived.effects.some((effect) => effect.op === 'prepareCampaign' && effect.value > 0)) {
		return null;
	}
	const campaign = state.campaigns.find(
		(entry) => entry.status === 'running' && entry.role === 'colistier'
	);
	if (!campaign) return null;
	const list =
		campaign.partyId === null
			? 'la liste divers sans étiquette'
			: `la liste du ${content.parties[campaign.partyId]?.name ?? campaign.partyId}`;
	const percent = content.balance.elections.contests.colistierPreparationPercent;
	const cap = content.balance.campaigns.preparationCap;
	const strength =
		percent === 100
			? 'autant que celle d’une tête de liste renforce la sienne'
			: `à ${percent} % de ce qu’elle apporterait à une tête de liste`;
	return `Colistier : effet ${percent === 100 ? 'plein' : formatTimes(percent)}. Votre préparation renforce ${list} ${strength} (jusqu’à ${cap} points de préparation).`;
}

/**
 * Issues contrastées d'une activité, en clair, sans probabilité (informations
 * cachées) : ce que font l'heureux hasard et le raté aux gains.
 */
export function outcomeNote(content: Content): string {
	const rules = content.balance.outcomes;
	const flop =
		rules.flopPercent === 0
			? 'un raté n’en rapporte aucun'
			: `un raté les multiplie par ${formatTimes(rules.flopPercent).slice(1)}`;
	return `Issue incertaine : un heureux hasard multiplie les gains par ${formatTimes(rules.luckyPercent).slice(1)}, ${flop}.`;
}

/** Issues contrastées de la renégociation d'une place sur une liste. */
export function listOutcomeNote(content: Content): string {
	const times = formatTimes(content.balance.outcomes.luckyPercent).slice(1);
	return `Issue incertaine : un heureux hasard multiplie les places gagnées par ${times}, un raté n’en fait gagner aucune.`;
}

/** Titre d'une issue. */
export const OUTCOME_TITLES: Readonly<Record<ActivityOutcome, string>> = {
	lucky: 'Heureux hasard',
	flop: 'Raté'
};

/**
 * Phrase satirique d'une issue, propre à l'action ou tirée du thème de la carte,
 * stable pour ce trimestre.
 */
export function outcomeSentence(
	actionId: string,
	outcome: ActivityOutcome,
	turn: number,
	content: Content
): string {
	const action = content.actions[actionId];
	const theme = agendaThemeOf(action, content);
	const texts =
		action?.outcomes?.[outcome] ??
		content.agendaThemes.find((entry) => entry.id === theme)?.outcomes?.[outcome];
	if (!texts || texts.length === 0) {
		return outcome === 'lucky'
			? 'Tout s’enchaîne mieux que prévu, et personne ne sait vraiment pourquoi.'
			: 'Rien ne se passe comme prévu, et tout le monde l’a remarqué.';
	}
	return texts[hashSeed(`${actionId}:${outcome}:${turn}`) % texts.length]!;
}
