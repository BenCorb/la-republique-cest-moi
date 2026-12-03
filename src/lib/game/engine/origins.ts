/**
 * Effets durables de l'origine (B-13, D-10, fiche docs/features/creation-et-profil.md).
 *
 * - Revenu de famille : versé chaque trimestre sur l'argent personnel, à la
 *   frontière, tant qu'au moins un parent est en vie au début du trimestre ;
 *   l'héritage prend ensuite le relais.
 * - Biens de départ : actifs possédés à la création, qui produisent dès le
 *   premier trimestre.
 * - Train de vie naturel : celui du départ ; vivre en dessous (choix ou
 *   impayé) coûte du stress chaque trimestre, par niveau d'écart.
 * - Bonus d'une famille d'actions : les gains des activités d'un thème de
 *   l'agenda (ressources, soutiens, préparation de campagne) sont majorés ;
 *   démarches, financement et emploi restent exacts.
 * - Lecture d'une grandeur sans collaborateur (prévision, B-12).
 * - Plafonds de soutien de certains groupes.
 * Fonctions pures et déterministes, sans tirage.
 */
import { GAUGE_MAX, type ActionDefinition, type Content, type Effect } from '../content/types.ts';
import { agendaThemeOf } from './agenda.ts';
import type { Turn } from './calendar.ts';
import type { Character, OwnedUpgrade, PlayerState } from './state.ts';

/** Effets durables de l'origine du joueur, ou `null` pour une origine inconnue. */
function lastingOf(originId: string, content: Content) {
	return content.origins[originId]?.lasting ?? null;
}

/**
 * Revenu de famille versé à la frontière `turn` (premier trimestre suivant celui
 * qui se résout) : dû si un parent était en vie pendant le trimestre résolu ; un
 * parent décédé à cette frontière (`leftTurn === turn`) compte encore, son
 * héritage arrivant en même temps.
 */
export function familyIncomeCents(
	player: PlayerState,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	content: Content
): number {
	const amount = lastingOf(player.origin, content)?.familyIncomeCents ?? 0;
	if (amount <= 0) return 0;
	const parentAlive = player.family.parentIds.some((id) => {
		const parent = characters[id];
		return parent !== undefined && (parent.status !== 'dead' || parent.leftTurn === turn);
	});
	return parentAlive ? amount : 0;
}

/** Niveau du train de vie naturel de l'origine. */
function naturalLevel(originId: string, content: Content): number {
	const natural = lastingOf(originId, content)?.naturalLifestyle;
	return natural ? (content.lifestyles[natural]?.level ?? 0) : 0;
}

/** L'origine ressent le déclassement (origines aisées, B-31). */
export function feelsDowngrade(originId: string, content: Content): boolean {
	return lastingOf(originId, content)?.downgrade === true;
}

/**
 * Stress de déclassement d'un trimestre vécu au train de vie `lifestyleId` :
 * réservé aux origines aisées (B-31, N5b).
 */
export function downgradeStress(lifestyleId: string, originId: string, content: Content): number {
	if (!feelsDowngrade(originId, content)) return 0;
	const level = content.lifestyles[lifestyleId]?.level ?? 0;
	const gap = naturalLevel(originId, content) - level;
	return gap > 0 ? gap * content.wealth.downgradeStressPerLevel : 0;
}

/**
 * Niveaux de train de vie au-dessus de son milieu (B-31, N5b), pour une origine
 * qui ne ressent pas le déclassement ; 0 pour une origine aisée.
 */
export function levelsAboveOrigin(lifestyleId: string, originId: string, content: Content): number {
	if (lastingOf(originId, content) === null || feelsDowngrade(originId, content)) return 0;
	const level = content.lifestyles[lifestyleId]?.level ?? 0;
	return Math.max(0, level - naturalLevel(originId, content));
}

/**
 * Soutien de référence retiré à un groupe par un train de vie au-dessus de son
 * milieu (B-31, N5b) : les électeurs populaires le remarquent.
 */
export function aboveOriginSupportPenalty(
	groupId: string,
	lifestyleId: string,
	originId: string,
	content: Content
): number {
	const rule = content.wealth.aboveOrigin;
	if (groupId !== rule.group) return 0;
	return levelsAboveOrigin(lifestyleId, originId, content) * rule.supportPerLevel;
}

/** Soutien maximal d'un groupe pour cette origine (`GAUGE_MAX` sans plafond). */
export function supportCap(groupId: string, originId: string, content: Content): number {
	const cap = lastingOf(originId, content)?.supportCaps.find((entry) => entry.group === groupId);
	return cap ? cap.max : GAUGE_MAX;
}

/** Biens de départ de l'origine, numérotés à partir de `firstNumber`, acquis avant le premier trimestre. */
export function startingAssets(
	originId: string,
	firstNumber: number,
	startTurn: Turn,
	content: Content
): OwnedUpgrade[] {
	return (lastingOf(originId, content)?.startingAssets ?? []).map((upgradeId, index) => {
		const price = content.upgrades[upgradeId]?.price.find(
			(cost) => cost.resource === 'personalCashCents'
		);
		return {
			instanceId: `upgrade.${firstNumber + index}`,
			upgradeId,
			acquiredTurn: startTurn - 1,
			valueCents: price?.amount ?? 0
		};
	});
}

/** Gain majoré d'un pourcentage, arrondi au pas de la grandeur. */
function boosted(value: number, percent: number, step: number): number {
	if (value <= 0) return value;
	return Math.round((value * (100 + percent)) / 100 / step) * step;
}

function boostEffect(effect: Effect, percent: number, content: Content): Effect {
	const moneyStep = content.balance.forecast.moneyStepCents;
	switch (effect.op) {
		case 'addResource': {
			const step = effect.resource === 'influence' ? 1 : moneyStep;
			return { ...effect, value: boosted(effect.value, percent, step) };
		}
		case 'addResourceRandom': {
			const step = effect.resource === 'influence' ? 1 : moneyStep;
			return {
				...effect,
				min: boosted(effect.min, percent, step),
				max: boosted(effect.max, percent, step)
			};
		}
		case 'addSupport':
		case 'prepareCampaign':
			return { ...effect, value: boosted(effect.value, percent, 1) };
		default:
			return effect;
	}
}

/** Une activité du thème bénéficie du bonus : ni démarche, ni financement, ni emploi. */
export function hasOriginBonus(
	definition: ActionDefinition,
	originId: string,
	content: Content
): boolean {
	const bonus = lastingOf(originId, content)?.actionBonus;
	if (!bonus || definition.procedure === true) return false;
	if (definition.finance !== undefined || definition.employment !== undefined) return false;
	return agendaThemeOf(definition, content) === bonus.theme;
}

const bonusCache = new WeakMap<ActionDefinition, Map<string, ActionDefinition>>();

/**
 * Définition d'action telle que la vit le joueur de cette origine : gains
 * majorés pour le thème de son bonus, sinon la définition inchangée. Le
 * résultat est mis en cache : la prévision, la résolution et la projection
 * partagent la même définition.
 */
export function originAction(
	definition: ActionDefinition,
	originId: string,
	content: Content
): ActionDefinition {
	if (!hasOriginBonus(definition, originId, content)) return definition;
	let byOrigin = bonusCache.get(definition);
	if (!byOrigin) {
		byOrigin = new Map();
		bonusCache.set(definition, byOrigin);
	}
	const cached = byOrigin.get(originId);
	if (cached) return cached;
	const percent = lastingOf(originId, content)!.actionBonus!.percent;
	const result: ActionDefinition = {
		...definition,
		effects: definition.effects.map((effect) => boostEffect(effect, percent, content))
	};
	byOrigin.set(originId, result);
	return result;
}
