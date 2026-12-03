/**
 * Leviers de progression (B-24, fiche docs/features/equilibrage.md).
 *
 * - Chaque statistique gagnée par une activité est multipliée par un levier qui
 *   grandit avec la carrière : palier militant, influence, rang (plus haut mandat
 *   ou place au parti), relations avec les médias. Le niveau (0 à 5) d'une source
 *   donne un multiplicateur sur une courbe exponentielle (`balance.levers.curvePercent`).
 * - Quelle source pour quel gain : le thème de la carte d'abord (Terrain : les
 *   militants ; Médias et Parti : l'influence, sauf l'influence elle-même, qui
 *   suit le rang, pour éviter la boucle influence → influence), sinon la règle
 *   par grandeur (`balance.levers.defaults`).
 * - Les pertes suivent le même levier que les gains (décision du créateur).
 * - Garde-fous : les jauges plafonnées (soutiens, exposition, préparation de
 *   campagne) ont un multiplicateur doux, borné par `gaugeMaxPercent` ; stress,
 *   santé, défense, indicateurs et forces des partis ne sont pas multipliés ;
 *   les coûts restent ceux du catalogue ; démarches, financements et emplois sont exclus.
 * - Campagne par le terrain : pendant une candidature, une activité Terrain
 *   ajoute de la préparation (un point par tranche de temps), elle aussi multipliée.
 *
 * Les niveaux sont lus sur l'état du début du trimestre : stables pendant la
 * planification, identiques à la prévision et à la résolution. Déterministe,
 * sans tirage.
 */
import type {
	ActionDefinition,
	Content,
	Effect,
	LeverQuantity,
	LeverSource
} from '../content/types.ts';
import { activistTier } from './activists.ts';
import { agendaThemeOf } from './agenda.ts';
import { activeMandates } from './career.ts';
import type { Campaign, GameState, MandateInstance, PlayerState, WorldState } from './state.ts';

/** Niveau (0 à 5) de chaque source de levier, au début du trimestre. */
export type LeverLevels = Readonly<Record<LeverSource, number>>;

export interface LeverContext {
	readonly levels: LeverLevels;
	/** Une candidature est en cours : les activités Terrain préparent la campagne. */
	readonly campaigning: boolean;
	/**
	 * Rendements décroissants (B-28) : part (en %) des gains de soutien encore
	 * comptée pour chaque groupe électoral, selon son niveau au début du trimestre.
	 * Absent ou 100 : gain entier.
	 */
	readonly climb?: Readonly<Record<string, number>>;
}

/** Part (en %) d'un gain de soutien comptée pour un groupe à ce niveau (B-28). */
export function supportClimbPercent(groupId: string, level: number, content: Content): number {
	const group = content.supportGroups[groupId];
	if (!group || group.kind !== 'electoral') return 100;
	const { thresholds, percent } = content.balance.supports.climb;
	return percent[levelOf(level, thresholds)] ?? 100;
}

/** Rendements décroissants de chaque groupe électoral pour ces soutiens (B-28). */
export function supportClimb(
	player: PlayerState,
	content: Content
): Readonly<Record<string, number>> {
	const climb: Record<string, number> = {};
	for (const groupId of content.supportGroupIds) {
		const value = supportClimbPercent(groupId, player.supports[groupId] ?? 0, content);
		if (value !== 100) climb[groupId] = value;
	}
	return climb;
}

function levelOf(value: number, thresholds: readonly number[]): number {
	let level = 0;
	thresholds.forEach((threshold, index) => {
		if (value >= threshold) level = index;
	});
	return level;
}

/** Rang de la carrière : plus haut mandat en cours, ou place au parti. */
export function careerRank(
	player: PlayerState,
	mandates: readonly MandateInstance[],
	content: Content
): number {
	const fromMandates = activeMandates(mandates).reduce(
		(best, mandate) => Math.max(best, content.mandates[mandate.mandateId]?.rank ?? 0),
		0
	);
	const partyRank = player.partyCareer?.rank;
	const ranks = content.balance.levers.partyRanks;
	const fromParty = partyRank === 'cadre' ? ranks.cadre : partyRank === 'leader' ? ranks.leader : 0;
	return Math.max(fromMandates, fromParty);
}

/** Meilleure relation avec un média. */
function bestMediaRelation(world: WorldState): number {
	return Object.values(world.media).reduce(
		(best, media) => Math.max(best, media.relation),
		Number.NEGATIVE_INFINITY
	);
}

/** Niveaux des sources de levier pour un état donné. */
export function leverLevels(
	inputs: {
		readonly player: PlayerState;
		readonly influence: number;
		readonly mandates: readonly MandateInstance[];
		readonly world: WorldState;
	},
	content: Content
): LeverLevels {
	const rules = content.balance.levers;
	const tiers = content.balance.activists.tiers;
	const tier = activistTier(inputs.player.activists, content);
	const media = bestMediaRelation(inputs.world);
	return {
		activists: Math.max(0, tiers.indexOf(tier)),
		influence: levelOf(inputs.influence, rules.influenceThresholds),
		rank: levelOf(careerRank(inputs.player, inputs.mandates, content), rules.rankThresholds),
		media: Number.isFinite(media) ? levelOf(media, rules.mediaThresholds) : 0
	};
}

function isCampaigning(campaigns: readonly Campaign[]): boolean {
	return campaigns.some((campaign) => campaign.status === 'running');
}

/** Contexte des leviers au début du trimestre (agenda, prévision, résolution). */
export function leverContext(
	state: GameState,
	content: Content,
	campaigns: readonly Campaign[] = state.campaigns
): LeverContext {
	return {
		levels: leverLevels(
			{
				player: state.player,
				influence: state.resources.influence,
				mandates: state.mandates,
				world: state.world
			},
			content
		),
		campaigning: isCampaigning(campaigns),
		climb: supportClimb(state.player, content)
	};
}

/** Grandeur multipliée d'un effet, ou `null` s'il ne l'est pas. */
export function leverQuantityOf(effect: Effect): LeverQuantity | null {
	switch (effect.op) {
		case 'addResource':
		case 'addResourceRandom':
			if (effect.resource === 'influence') return 'influence';
			return effect.resource === 'politicalBudgetCents' ? 'politicalBudget' : 'personalCash';
		case 'addSupport':
			return 'support';
		case 'addStat':
			return effect.stat === 'player.exposure' ? 'exposure' : null;
		case 'prepareCampaign':
			return 'preparation';
		default:
			return null;
	}
}

/** Jauges plafonnées : multiplicateur doux. */
const GAUGE_QUANTITIES: ReadonlySet<LeverQuantity> = new Set([
	'support',
	'exposure',
	'preparation'
]);

/** Une activité est multipliée : ni démarche, ni financement, ni emploi (comme le bonus d'origine). */
export function hasLever(definition: ActionDefinition): boolean {
	return (
		definition.procedure !== true &&
		definition.finance === undefined &&
		definition.employment === undefined &&
		definition.timeCost > 0
	);
}

/** Source du levier d'une grandeur pour une carte de ce thème. */
export function leverSourceOf(
	quantity: LeverQuantity,
	theme: string | null,
	content: Content
): LeverSource {
	const rules = content.balance.levers;
	const byTheme = theme === null ? undefined : rules.themes[theme];
	return byTheme?.[quantity] ?? byTheme?.default ?? rules.defaults[quantity];
}

/** Multiplicateur en % d'une grandeur, garde-fou des jauges compris. */
export function leverPercent(
	quantity: LeverQuantity,
	theme: string | null,
	context: LeverContext,
	content: Content
): number {
	const rules = content.balance.levers;
	const level = context.levels[leverSourceOf(quantity, theme, content)];
	const percent = rules.curvePercent[Math.min(level, rules.curvePercent.length - 1)]!;
	return GAUGE_QUANTITIES.has(quantity) ? Math.min(percent, rules.gaugeMaxPercent) : percent;
}

function scaled(value: number, percent: number, step: number): number {
	if (percent === 100) return value;
	return Math.round((value * percent) / 100 / step) * step;
}

function scaleEffect(effect: Effect, percent: number, content: Content): Effect {
	if (percent === 100) return effect;
	const moneyStep = content.balance.forecast.moneyStepCents;
	switch (effect.op) {
		case 'addResource': {
			const step = effect.resource === 'influence' ? 1 : moneyStep;
			return { ...effect, value: scaled(effect.value, percent, step) };
		}
		case 'addResourceRandom': {
			const step = effect.resource === 'influence' ? 1 : moneyStep;
			return {
				...effect,
				min: scaled(effect.min, percent, step),
				max: scaled(effect.max, percent, step)
			};
		}
		case 'addSupport':
		case 'prepareCampaign':
			return { ...effect, value: scaled(effect.value, percent, 1) };
		case 'addStat':
			return { ...effect, value: scaled(effect.value, percent, 1) };
		default:
			return effect;
	}
}

/** Préparation apportée par une activité Terrain pendant une candidature (avant levier). */
export function fieldCampaignPreparation(
	definition: ActionDefinition,
	context: LeverContext,
	content: Content
): number {
	if (!context.campaigning || !hasLever(definition)) return 0;
	if (agendaThemeOf(definition, content) !== content.balance.levers.fieldCampaign.theme) return 0;
	// Le porte-à-porte et le meeting de campagne préparent déjà par eux-mêmes.
	if (definition.effects.some((effect) => effect.op === 'prepareCampaign')) return 0;
	return Math.max(
		1,
		Math.floor(definition.timeCost / content.balance.levers.fieldCampaign.timePerPoint)
	);
}

const cache = new WeakMap<ActionDefinition, Map<string, ActionDefinition>>();

function contextKey(context: LeverContext): string {
	const { activists, influence, rank, media } = context.levels;
	const climb = Object.entries(context.climb ?? {})
		.map(([groupId, percent]) => `${groupId}=${percent}`)
		.join(',');
	return `${activists}:${influence}:${rank}:${media}:${context.campaigning ? 1 : 0}:${climb}`;
}

/**
 * Multiplicateur net d'un gain de soutien pour un groupe (B-31, N5a) : levier
 * des soutiens et rendements décroissants (B-28) composés en un seul chiffre,
 * celui que montre la carte. Les pertes ne suivent que le levier.
 */
export function supportGainPercent(
	groupId: string,
	theme: string | null,
	context: LeverContext,
	content: Content
): number {
	const percent = leverPercent('support', theme, context, content);
	const climb = context.climb?.[groupId] ?? 100;
	return climb === 100 ? percent : Math.round((percent * climb) / 100);
}

/** Multiplicateur d'un effet : levier, et rendements décroissants d'un gain de soutien (B-28). */
function effectPercent(
	effect: Effect,
	quantity: LeverQuantity,
	theme: string | null,
	context: LeverContext,
	content: Content
): number {
	if (effect.op === 'addSupport' && effect.value > 0) {
		return supportGainPercent(effect.group, theme, context, content);
	}
	return leverPercent(quantity, theme, context, content);
}

/**
 * Définition d'action telle que la vit le joueur à ce moment de sa carrière :
 * gains et pertes multipliés par leur levier, préparation de campagne ajoutée
 * aux activités Terrain pendant une candidature. Mise en cache : la prévision,
 * la résolution et la projection partagent la même définition.
 */
export function leveredAction(
	definition: ActionDefinition,
	context: LeverContext,
	content: Content
): ActionDefinition {
	if (!hasLever(definition)) return definition;
	const key = contextKey(context);
	let byContext = cache.get(definition);
	if (!byContext) {
		byContext = new Map();
		cache.set(definition, byContext);
	}
	const cached = byContext.get(key);
	if (cached) return cached;
	const theme = agendaThemeOf(definition, content);
	const preparation = fieldCampaignPreparation(definition, context, content);
	const effects: Effect[] = [
		...definition.effects,
		...(preparation > 0 ? [{ op: 'prepareCampaign', value: preparation } as const] : [])
	].map((effect) => {
		const quantity = leverQuantityOf(effect);
		return quantity === null
			? effect
			: scaleEffect(effect, effectPercent(effect, quantity, theme, context, content), content);
	});
	const changed = effects.some((effect, index) => effect !== definition.effects[index]);
	const result = changed ? { ...definition, effects } : definition;
	byContext.set(key, result);
	return result;
}

/** Leviers qui s'appliquent à une activité : source, niveau et multiplicateur par grandeur. */
export interface ActionLever {
	readonly quantity: LeverQuantity;
	readonly source: LeverSource;
	readonly level: number;
	readonly percent: number;
}

export function actionLevers(
	definition: ActionDefinition,
	context: LeverContext,
	content: Content
): ActionLever[] {
	if (!hasLever(definition)) return [];
	const theme = agendaThemeOf(definition, content);
	const preparation = fieldCampaignPreparation(definition, context, content);
	const quantities = new Set<LeverQuantity>();
	for (const effect of definition.effects) {
		const quantity = leverQuantityOf(effect);
		if (quantity !== null) quantities.add(quantity);
	}
	if (preparation > 0) quantities.add('preparation');
	return [...quantities].map((quantity) => {
		const source = leverSourceOf(quantity, theme, content);
		return {
			quantity,
			source,
			level: context.levels[source],
			percent: leverPercent(quantity, theme, context, content)
		};
	});
}
