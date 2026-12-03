/**
 * Grandes crises (B-25, idée 8 du créateur).
 *
 * - Jamais avant `crises.firstYear` (2007) ; ensuite, le risque s'ouvre quand le
 *   joueur tient une position de pouvoir, et en tout cas à partir de
 *   `crises.openYear` (2015).
 * - Risque trimestriel cumulatif : il croît avec le temps écoulé depuis son
 *   ouverture, retombe à zéro au krach, puis reste nul pendant un répit tiré
 *   (six à huit ans). Zéro, une ou plusieurs crises par partie, chaque type une
 *   fois au plus ; le type le plus proche de son année de référence est préféré.
 * - Arc en trois actes : krach (choc unique), récession (durée tirée, infléchie
 *   par `steerCrisis`), reprise.
 * - Indice de colère : écart sous la référence de l'économie et du climat social
 *   (plus la colère attisée) ; au-delà d'un seuil, le parti au pouvoir cède de la
 *   tendance aux extrêmes, l'extrême droite plus encore (`driftTrends`).
 * - Effet cliquet : à la fin d'une crise, les extrêmes ne rendent qu'une part de
 *   ce qu'ils ont gagné ; le reste s'ajoute à leur force de référence.
 *
 * Tirages sur un PRNG dérivé du trimestre : la crise ne décale aucun autre tirage.
 */
import {
	ANGER_REFERENCE,
	GAUGE_MAX,
	GAUGE_MIN,
	INDICATOR_IDS,
	type Content,
	type IndicatorId,
	type IndicatorShift
} from '../content/types.ts';
import { yearOf, type Turn } from './calendar.ts';
import { activeMandates, mainMandate } from './career.ts';
import { createRng, nextInt, type RngState } from './random.ts';
import type {
	ActiveCrisis,
	CrisesState,
	MandateInstance,
	PlayerState,
	WorldRecord,
	WorldState
} from './state.ts';

export const NO_CRISES: CrisesState = {
	current: null,
	history: [],
	riskSince: null,
	calmUntil: 0,
	ratchet: {}
};

type Indicators = { readonly [K in IndicatorId]: number };

/** Acte en chiffre, pour les conditions : 0 aucune crise, 1 krach, 2 récession, 3 reprise. */
export function crisisActNumber(crises: CrisesState): number {
	switch (crises.current?.act) {
		case 'crash':
			return 1;
		case 'recession':
			return 2;
		case 'recovery':
			return 3;
		default:
			return 0;
	}
}

/** Indice de colère : économie et climat social sous leur normale, plus la colère attisée. */
export function angerIndex(indicators: Indicators, crises: CrisesState): number {
	return (
		Math.max(0, ANGER_REFERENCE - indicators.economy) +
		Math.max(0, ANGER_REFERENCE - indicators.socialClimate) +
		(crises.current?.stoked ?? 0)
	);
}

/** Intentions de vote d'un parti, en % arrondis (mêmes arrondis que les relevés). */
export function partyShare(world: WorldState, partyId: string): number {
	const total = Object.values(world.parties).reduce((sum, party) => sum + party.strength, 0);
	return total > 0 ? Math.round(((world.parties[partyId]?.strength ?? 0) * 100) / total) : 0;
}

/**
 * Position de pouvoir du joueur : député, sénateur ou membre du gouvernement,
 * maire d'une grande commune, ou cadre national de son parti (rangs de l'équilibrage).
 */
export function inPowerPosition(
	player: PlayerState,
	mandates: readonly MandateInstance[],
	content: Content
): boolean {
	const balance = content.balance.crises;
	const main = mainMandate(mandates, content);
	if (main && (content.mandates[main.mandateId]?.rank ?? 0) >= balance.powerMandateRank) {
		return true;
	}
	if (
		activeMandates(mandates).some(
			(mandate) =>
				mandate.mandateId === 'mandate.mayor' &&
				balance.powerMayorTownSizes.includes(
					mandate.town?.sizeId ?? player.territory.homeTown.sizeId
				)
		)
	) {
		return true;
	}
	const rank = player.partyCareer?.rank;
	const partyRank = rank === 'leader' ? 3 : rank === 'cadre' ? 2 : rank === 'member' ? 1 : 0;
	return player.partyId !== null && partyRank >= balance.powerPartyRank;
}

/** Risque de krach au trimestre `turn`, en ‰ (0 si le risque ne court pas). */
export function crisisRisk(crises: CrisesState, turn: Turn, content: Content): number {
	if (crises.current || crises.riskSince === null || turn < crises.calmUntil) return 0;
	const balance = content.balance.crises;
	return Math.min(
		balance.maxRiskPerMille,
		balance.baseRiskPerMille + balance.riskGrowthPerMille * Math.max(0, turn - crises.riskSince)
	);
}

function shiftIndicators(indicators: Indicators, shift: IndicatorShift): Indicators {
	const next = { ...indicators };
	for (const indicator of INDICATOR_IDS) {
		const delta = shift[indicator] ?? 0;
		if (delta !== 0) {
			next[indicator] = Math.min(GAUGE_MAX, Math.max(GAUGE_MIN, next[indicator] + delta));
		}
	}
	return next;
}

/** Type de crise tiré parmi ceux qui n'ont pas eu lieu, plus probable près de son année de référence. */
function pickCrisis(
	crises: CrisesState,
	year: number,
	rng: RngState,
	content: Content
): { crisisId: string | null; rng: RngState } {
	const used = new Set(crises.history.map((entry) => entry.crisisId));
	const candidates = content.world.crises.filter(
		(crisis) => !used.has(crisis.id) && crisis.fromYear <= year
	);
	if (candidates.length === 0) return { crisisId: null, rng };
	const weights = candidates.map((crisis) => Math.max(1, 12 - Math.abs(year - crisis.year)));
	const total = weights.reduce((sum, weight) => sum + weight, 0);
	const draw = nextInt(rng, 1, total);
	let cursor = draw.value;
	const index = weights.findIndex((weight) => (cursor -= weight) <= 0);
	return { crisisId: candidates[Math.max(0, index)]!.id, rng: draw.rng };
}

/**
 * Restitution de fin de crise (effet cliquet) : chaque parti qui a capté la
 * colère rend `ratchetGiveBackPercent` % de ses gains aux partis qui l'ont
 * subie, au prorata de leurs pertes ; le reste devient une marche.
 */
export function crisisGiveBack(
	swing: Readonly<Record<string, number>>,
	content: Content
): { trends: Record<string, number>; ratchet: Record<string, number> } {
	const percent = content.balance.crises.ratchetGiveBackPercent;
	const trends: Record<string, number> = {};
	const ratchet: Record<string, number> = {};
	let back = 0;
	for (const partyId of content.partyIds) {
		const gained = swing[partyId] ?? 0;
		if (gained <= 0) continue;
		const returned = Math.round((gained * percent) / 100);
		if (returned > 0) trends[partyId] = -returned;
		if (gained - returned > 0) ratchet[partyId] = gained - returned;
		back += returned;
	}
	const losers = content.partyIds.filter((partyId) => (swing[partyId] ?? 0) < 0);
	const lost = losers.reduce((sum, partyId) => sum + -(swing[partyId] ?? 0), 0);
	if (back > 0 && lost > 0) {
		let given = 0;
		losers.forEach((partyId) => {
			const share = Math.floor((back * -(swing[partyId] ?? 0)) / lost);
			trends[partyId] = (trends[partyId] ?? 0) + share;
			given += share;
		});
		// Reste au plus grand perdant (ordre du catalogue en cas d'égalité).
		const biggest = losers.reduce((best, partyId) =>
			(swing[partyId] ?? 0) < (swing[best] ?? 0) ? partyId : best
		);
		if (back > given) trends[biggest] = (trends[biggest] ?? 0) + back - given;
	}
	return { trends, ratchet };
}

export interface CrisisStep {
	readonly indicators: Indicators;
	readonly crises: CrisesState;
	readonly record: WorldRecord['crisis'];
	/** Variations de tendance de fin de crise (restitution), à appliquer avant la dérive. */
	readonly trendAdjustments: Readonly<Record<string, number>>;
}

/**
 * Avancée des grandes crises à la frontière, `turn` étant le nouveau trimestre
 * (T+1) : acte suivant de la crise en cours, sinon tirage du krach.
 */
export function resolveCrisis(
	world: WorldState,
	indicators: Indicators,
	turn: Turn,
	seed: string,
	content: Content,
	/** Le joueur tient une position de pouvoir (`inPowerPosition`). */
	playerInPower: boolean
): CrisisStep {
	const balance = content.balance.crises;
	const crises = world.crises;
	const current = crises.current;
	const unchanged: CrisisStep = { indicators, crises, record: null, trendAdjustments: {} };

	if (current) {
		const definition = content.world.crises.find((crisis) => crisis.id === current.crisisId);
		if (!definition) throw new Error(`Crise inconnue : ${current.crisisId}`);
		const next = (changes: Partial<ActiveCrisis>): CrisesState => ({
			...crises,
			current: { ...current, ...changes }
		});
		if (current.act === 'crash' || (current.act === 'recession' && current.turnsLeft > 0)) {
			return {
				indicators: shiftIndicators(indicators, definition.recession),
				crises: next({ act: 'recession', turnsLeft: Math.max(0, current.turnsLeft - 1) }),
				record:
					current.act === 'crash' ? { crisisId: current.crisisId, change: 'recession' } : null,
				trendAdjustments: {}
			};
		}
		if (current.act === 'recession') {
			return {
				indicators: shiftIndicators(indicators, definition.recovery),
				crises: next({ act: 'recovery', turnsLeft: balance.recoveryTurns - 1 }),
				record: { crisisId: current.crisisId, change: 'recovery' },
				trendAdjustments: {}
			};
		}
		if (current.turnsLeft > 0) {
			return {
				indicators: shiftIndicators(indicators, definition.recovery),
				crises: next({ turnsLeft: current.turnsLeft - 1 }),
				record: null,
				trendAdjustments: {}
			};
		}
		// Fin de la crise : effet cliquet.
		const giveBack = crisisGiveBack(current.swing, content);
		const ratchet: Record<string, number> = { ...crises.ratchet };
		for (const [partyId, step] of Object.entries(giveBack.ratchet)) {
			ratchet[partyId] = (ratchet[partyId] ?? 0) + step;
		}
		return {
			indicators,
			crises: {
				...crises,
				current: null,
				history: crises.history.map((entry) =>
					entry.endTurn === null ? { ...entry, endTurn: turn } : entry
				),
				ratchet
			},
			record: { crisisId: current.crisisId, change: 'end' },
			trendAdjustments: giveBack.trends
		};
	}

	const year = yearOf(turn);
	if (year < balance.firstYear || turn < crises.calmUntil) return unchanged;
	const riskSince = crises.riskSince ?? (year >= balance.openYear || playerInPower ? turn : null);
	if (riskSince === null) return unchanged;
	const opened: CrisesState = { ...crises, riskSince };
	let rng = createRng(`${seed}#crisis-${turn}`);
	const roll = nextInt(rng, 1, 1000);
	rng = roll.rng;
	if (roll.value > crisisRisk(opened, turn, content)) {
		return { ...unchanged, crises: opened };
	}
	const pick = pickCrisis(crises, year, rng, content);
	rng = pick.rng;
	const definition = content.world.crises.find((crisis) => crisis.id === pick.crisisId);
	// Catalogue épuisé : plus aucune crise possible.
	if (!definition) return { ...unchanged, crises: opened };
	const length = nextInt(rng, definition.recessionTurns.min, definition.recessionTurns.max);
	rng = length.rng;
	const respite = nextInt(rng, balance.respiteTurns.min, balance.respiteTurns.max);
	return {
		indicators: shiftIndicators(indicators, definition.crash),
		crises: {
			...crises,
			current: {
				crisisId: definition.id,
				startTurn: turn,
				act: 'crash',
				turnsLeft: length.value,
				stoked: 0,
				swing: {}
			},
			history: [...crises.history, { crisisId: definition.id, startTurn: turn, endTurn: null }],
			riskSince: null,
			calmUntil: turn + respite.value
		},
		record: { crisisId: definition.id, change: 'crash' },
		trendAdjustments: {}
	};
}

/**
 * Report de la colère (B-25) : points de tendance pris au parti au pouvoir et
 * répartis un à un entre les partis qui captent la colère, à la plus forte
 * moyenne (poids ÷ (gains de la crise + 1)) : sur la durée d'une crise, la
 * répartition suit les poids, l'extrême droite d'abord. Aucun report sous le seuil.
 */
export function angerTransfer(
	anger: number,
	governingPartyId: string,
	trends: Readonly<Record<string, number>>,
	content: Content,
	/** Gains déjà reportés pendant la crise en cours. */
	prior: Readonly<Record<string, number>> = {}
): Record<string, number> {
	const balance = content.balance.crises;
	if (anger < balance.angerThreshold || balance.angerMaxPerTurn <= 0) return {};
	const available = Math.max(
		0,
		(trends[governingPartyId] ?? 0) - content.balance.world.minPartyStrength
	);
	const points = Math.min(
		balance.angerMaxPerTurn,
		Math.floor(anger / balance.angerDivisor),
		available
	);
	const takers = content.world.crisisParties.anger.filter(
		(entry) => entry.partyId !== governingPartyId
	);
	if (points <= 0 || takers.length === 0) return {};
	const deltas: Record<string, number> = { [governingPartyId]: -points };
	for (let point = 0; point < points; point += 1) {
		let best = takers[0]!;
		let bestQuotient = -1;
		for (const entry of takers) {
			const gained = Math.max(0, prior[entry.partyId] ?? 0) + (deltas[entry.partyId] ?? 0);
			const quotient = entry.weight / (gained + 1);
			if (quotient > bestQuotient) {
				best = entry;
				bestQuotient = quotient;
			}
		}
		deltas[best.partyId] = (deltas[best.partyId] ?? 0) + 1;
	}
	return deltas;
}

/** Poids d'une carte sur la crise en cours (`steerCrisis`) ; sans crise, rien ne change. */
export function steerCrisis(
	crises: CrisesState,
	turns: number,
	anger: number
): { crises: CrisesState; turns: number; anger: number } {
	const current = crises.current;
	if (!current) return { crises, turns: 0, anger: 0 };
	const turnsLeft =
		current.act === 'recovery' ? current.turnsLeft : Math.max(0, current.turnsLeft + turns);
	const stoked = Math.max(0, current.stoked + anger);
	return {
		crises: { ...crises, current: { ...current, turnsLeft, stoked } },
		turns: turnsLeft - current.turnsLeft,
		anger: stoked - current.stoked
	};
}
