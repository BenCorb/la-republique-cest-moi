/**
 * Effets incertains et prévision par l'entourage (B-12, D-03, fiche docs/features/agenda.md).
 *
 * - Les effets chiffrés d'une activité deviennent des fourchettes : un effet fixe
 *   s'élargit de `forecast.spreadPercent` (au moins `minSpread` pas, sans changer de
 *   signe) ; une fourchette déjà déclarée (`addResourceRandom`) reste telle quelle.
 *   Restent exacts : coûts et pertes d'argent, démarches, indicateurs, effets
 *   qualitatifs, bonus de terrain, effets de mission et d'événement.
 * - Chaque grandeur est lue par un poste. Le titulaire, s'il y en a un, resserre
 *   la fourchette vers le côté favorable selon sa compétence ; le tirage se fait
 *   dans cette fourchette, celle qui est affichée (affichage honnête). Sans
 *   titulaire, la fourchette est entière et l'interface n'en montre que la
 *   direction et l'intensité.
 * - Le tirage est dérivé de la graine, du trimestre et de la place de l'étape
 *   (hachage, comme la rotation de l'agenda) : il n'avance pas `GameState.rng`.
 */
import type { ActionDefinition, Content, Effect, ForecastQuantity } from '../content/types.ts';
import type { EffectRange } from './effects.ts';
import { hashSeed, nextInt, RNG_ALGORITHM, type RngState } from './random.ts';
import type { Turn } from './calendar.ts';
import type { Character, StaffMember } from './state.ts';

/** Côté favorable d'une grandeur : hausse, baisse (stress) ou centre (exposition, ni bonne ni mauvaise). */
export type ForecastFavor = 'up' | 'down' | 'center';

/** Compétence du titulaire de chaque poste, `null` si le poste est vacant. */
export type ForecastReaders = Readonly<Record<string, number | null>>;

/** Grandeur que l'origine du joueur lit sans collaborateur (B-13, D-10). */
export interface OriginReading {
	readonly quantity: ForecastQuantity;
	readonly competence: number;
}

/** Lecture propre à l'origine du joueur, ou `null`. */
export function originReading(originId: string, content: Content): OriginReading | null {
	return content.origins[originId]?.lasting.reading ?? null;
}

export interface EffectForecast {
	readonly quantity: ForecastQuantity;
	/** Poste qui lit la grandeur. */
	readonly postId: string;
	/** Compétence du titulaire ; `null` sans titulaire (direction et intensité seulement). */
	readonly competence: number | null;
	/** Grandeur lue par l'origine du joueur, sans collaborateur plus compétent (B-13). */
	readonly byOrigin: boolean;
	readonly favor: ForecastFavor;
	/** Fourchette du tirage, resserrée par la compétence du titulaire. */
	readonly min: number;
	readonly max: number;
}

/** Effet d'une action dont la valeur peut être fourchettée. */
type RangedEffect = Extract<
	Effect,
	{ op: 'addResource' | 'addResourceRandom' | 'addStat' | 'addSupport' }
>;

/** Lecteurs du trimestre : titulaire en poste de chaque poste du catalogue. */
export function forecastReaders(
	staff: readonly StaffMember[],
	characters: Readonly<Record<string, Character>>,
	content: Content
): ForecastReaders {
	const readers: Record<string, number | null> = {};
	for (const postId of Object.keys(content.posts)) readers[postId] = null;
	for (const member of staff) {
		if (member.status !== 'active') continue;
		const competence = characters[member.characterId]?.competence ?? 0;
		readers[member.postId] = Math.max(readers[member.postId] ?? 0, competence);
	}
	return readers;
}

function quantityOf(effect: Effect): ForecastQuantity | null {
	switch (effect.op) {
		case 'addResource':
			if (effect.resource === 'influence') return effect.value !== 0 ? 'influence' : null;
			// Les pertes d'argent sont des coûts : elles restent exactes (D-03).
			return effect.value > 0 ? 'money' : null;
		case 'addResourceRandom':
			return effect.resource === 'influence' ? 'influence' : 'money';
		case 'addStat':
			return effect.value !== 0 ? effect.stat : null;
		case 'addSupport':
			return effect.value !== 0 ? 'support' : null;
		default:
			return null;
	}
}

function favorOf(quantity: ForecastQuantity): ForecastFavor {
	if (quantity === 'player.stress') return 'down';
	if (quantity === 'player.exposure') return 'center';
	return 'up';
}

function stepOf(quantity: ForecastQuantity, content: Content): number {
	return quantity === 'money' ? content.balance.forecast.moneyStepCents : 1;
}

function roundTo(value: number, step: number): number {
	return Math.round(value / step) * step;
}

/** Fourchette de base d'un effet, sans lecteur : déclarée, ou élargie autour de la valeur fixe. */
function baseRange(
	effect: RangedEffect,
	quantity: ForecastQuantity,
	content: Content
): { min: number; max: number } {
	if (effect.op === 'addResourceRandom') return { min: effect.min, max: effect.max };
	const rules = content.balance.forecast;
	const step = stepOf(quantity, content);
	const value = effect.value;
	const spread = Math.max(
		rules.minSpread * step,
		roundTo((Math.abs(value) * rules.spreadPercent) / 100, step)
	);
	// Une fourchette ne change jamais de signe : un gain peut être nul, jamais une perte.
	return value > 0
		? { min: Math.max(0, value - spread), max: value + spread }
		: { min: value - spread, max: Math.min(0, value + spread) };
}

/**
 * Resserrement par la compétence (D-03) : la borne défavorable se rapproche de
 * la favorable, jusqu'à `maxTighteningPercent` de l'écart à compétence 100 ;
 * pour l'exposition, les deux bornes se rapprochent du centre.
 */
function tighten(
	range: { min: number; max: number },
	favor: ForecastFavor,
	competence: number,
	step: number,
	content: Content
): { min: number; max: number } {
	const percent = content.balance.forecast.maxTighteningPercent;
	const width = range.max - range.min;
	const shift = roundTo((width * percent * competence) / 10_000, step);
	if (favor === 'up') return { min: range.min + shift, max: range.max };
	if (favor === 'down') return { min: range.min, max: range.max - shift };
	const half = Math.floor(shift / (2 * step)) * step;
	return { min: range.min + half, max: range.max - half };
}

/** Prévision d'un effet, ou `null` s'il reste exact. */
export function forecastEffect(
	effect: Effect,
	readers: ForecastReaders,
	content: Content,
	origin: OriginReading | null = null
): EffectForecast | null {
	const quantity = quantityOf(effect);
	if (quantity === null) return null;
	const ranged = effect as RangedEffect;
	const reader = content.balance.forecast.quantities[quantity];
	const staffCompetence = readers[reader.post] ?? null;
	// L'origine lit sa grandeur tant qu'aucun titulaire n'est plus compétent (B-13).
	const byOrigin =
		origin !== null &&
		origin.quantity === quantity &&
		(staffCompetence === null || staffCompetence < origin.competence);
	const competence = byOrigin ? origin.competence : staffCompetence;
	const favor = favorOf(quantity);
	const base = baseRange(ranged, quantity, content);
	// Une fourchette réduite à une valeur n'a rien d'incertain : l'effet reste exact.
	if (base.min === base.max) return null;
	const range =
		competence === null
			? base
			: tighten(base, favor, competence, stepOf(quantity, content), content);
	return { quantity, postId: reader.post, competence, byOrigin, favor, ...range };
}

/**
 * Prévisions des effets d'une action, dans l'ordre de `definition.effects` ;
 * `null` pour un effet exact. Une démarche (B-05) reste entièrement exacte.
 */
export function forecastAction(
	definition: ActionDefinition,
	readers: ForecastReaders,
	content: Content,
	origin: OriginReading | null = null
): (EffectForecast | null)[] {
	if (definition.procedure === true) return definition.effects.map(() => null);
	return definition.effects.map((effect) => forecastEffect(effect, readers, content, origin));
}

/** Effet concret de valeur `value` (tirée ou pire cas). */
export function withValue(effect: Effect, value: number): Effect {
	switch (effect.op) {
		case 'addResource':
		case 'addResourceRandom':
			return { op: 'addResource', resource: effect.resource, value };
		case 'addStat':
			return { op: 'addStat', stat: effect.stat, value };
		case 'addSupport':
			return { op: 'addSupport', group: effect.group, value };
		default:
			return effect;
	}
}

/**
 * Borne la moins favorable, comptée par la prévision (le stress au plus haut, le
 * reste au plus bas), raté compris (B-24) : un gain peut ne rien rapporter.
 */
export function worstValue(forecast: EffectForecast, content: Content): number {
	if (forecast.favor === 'down') return forecast.max;
	return outcomeValue(forecast.min, forecast, 'flop', content);
}

/**
 * Issues contrastées (B-24) : une activité dont un gain est incertain peut faire
 * un coup de chance ou un raté. L'issue multiplie les gains d'influence, d'argent,
 * de soutien, d'exposition et de préparation de campagne ; jamais les pertes, le
 * stress ni la santé.
 */
export type ActivityOutcome = 'lucky' | 'flop';

const OUTCOME_QUANTITIES: ReadonlySet<ForecastQuantity> = new Set([
	'influence',
	'money',
	'support',
	'player.exposure'
]);

/** L'issue s'applique à cet effet prévu (grandeur concernée, gain possible). */
export function outcomeApplies(forecast: EffectForecast): boolean {
	return OUTCOME_QUANTITIES.has(forecast.quantity) && forecast.max > 0;
}

/** Une activité a des issues contrastées si l'un de ses gains est incertain. */
export function hasOutcomes(forecasts: readonly (EffectForecast | null)[]): boolean {
	return forecasts.some((forecast) => forecast !== null && outcomeApplies(forecast));
}

/** Valeur tirée corrigée par l'issue : un gain multiplié, une perte inchangée. */
export function outcomeValue(
	value: number,
	forecast: EffectForecast,
	outcome: ActivityOutcome | null,
	content: Content
): number {
	if (outcome === null || value <= 0 || !outcomeApplies(forecast)) return value;
	const rules = content.balance.outcomes;
	const percent = outcome === 'lucky' ? rules.luckyPercent : rules.flopPercent;
	return roundTo((value * percent) / 100, stepOf(forecast.quantity, content));
}

/**
 * Préparation de campagne corrigée par l'issue (décision du créateur, 1ᵉʳ décembre
 * 2026) : exacte à la prévision, elle double au coup de chance et s'annule au raté,
 * comme les gains incertains. Tout autre effet est rendu tel quel.
 */
export function outcomePreparation(
	effect: Effect,
	outcome: ActivityOutcome | null,
	content: Content
): Effect {
	if (outcome === null || effect.op !== 'prepareCampaign' || effect.value <= 0) return effect;
	const rules = content.balance.outcomes;
	const percent = outcome === 'lucky' ? rules.luckyPercent : rules.flopPercent;
	return { ...effect, value: roundTo((effect.value * percent) / 100, 1) };
}

/**
 * Issue d'une activité : coup de chance, raté ou `null` (issue normale), dérivée
 * de la graine, du trimestre et de la place de l'étape (sans avancer `GameState.rng`).
 */
export function drawOutcome(
	seed: string,
	turn: Turn,
	position: number,
	content: Content
): ActivityOutcome | null {
	const rules = content.balance.outcomes;
	const roll = hashSeed(`${seed}:outcome:${turn}:${position}`) % 100;
	if (roll < rules.flopChancePercent) return 'flop';
	if (roll >= 100 - rules.luckyChancePercent) return 'lucky';
	return null;
}

/** Fourchette affichable d'un effet prévu, au format des autres effets. */
export function forecastRange(effect: Effect, forecast: EffectForecast): EffectRange {
	switch (effect.op) {
		case 'addResource':
		case 'addResourceRandom':
			return { kind: 'resource', resource: effect.resource, min: forecast.min, max: forecast.max };
		case 'addStat':
			return { kind: 'gauge', gauge: effect.stat, min: forecast.min, max: forecast.max };
		case 'addSupport':
			return { kind: 'support', group: effect.group, min: forecast.min, max: forecast.max };
		default:
			throw new Error(`Effet sans fourchette : ${effect.op}`);
	}
}

/**
 * Tirage d'un effet prévu, dans sa fourchette, au pas de la grandeur ; dérivé de
 * la graine, du trimestre, de la place de l'étape au plan et de celle de l'effet.
 */
export function drawForecast(
	forecast: EffectForecast,
	seed: string,
	turn: Turn,
	position: number,
	index: number,
	content: Content
): number {
	const step = stepOf(forecast.quantity, content);
	const rng: RngState = {
		seed,
		algorithm: RNG_ALGORITHM,
		state: hashSeed(`${seed}:effect:${turn}:${position}:${index}`)
	};
	const steps = Math.floor((forecast.max - forecast.min) / step);
	return forecast.min + nextInt(rng, 0, steps).value * step;
}

/** Direction et intensité d'une fourchette : ↑, ↑↑, ↓, ↓↓, ou ↕ si elle change de signe. */
export function directionArrow(min: number, max: number, strong: number): string {
	if (min < 0 && max > 0) return '↕';
	const middle = (min + max) / 2;
	const intense = Math.abs(middle) >= strong;
	if (middle >= 0) return intense ? '↑↑' : '↑';
	return intense ? '↓↓' : '↓';
}

/** Intensité lue sans titulaire (D-03), au seuil de la grandeur. */
export function forecastArrow(forecast: EffectForecast, content: Content): string {
	return directionArrow(
		forecast.min,
		forecast.max,
		content.balance.forecast.quantities[forecast.quantity].strong
	);
}
