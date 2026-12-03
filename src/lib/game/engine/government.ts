/**
 * Gouvernement (P3-35, décisions du créateur du 27 novembre 2026).
 *
 * - Le président (personnage du monde) nomme le Premier ministre dans la
 *   majorité issue des législatives : son dirigeant. Cohabitation quand le
 *   président est d'un autre parti.
 * - Formation (législatives tenues ou alternance) et remaniements (stabilité
 *   basse, chance par trimestre) : un membre de la majorité dont la stature
 *   suffit reçoit une proposition — secrétariat d'État, puis ministère et son
 *   portefeuille tiré parmi les huit jouables. Un membre du gouvernement trop
 *   impopulaire est remercié au remaniement ; un secrétaire d'État d'assez
 *   grande stature peut être promu ministre.
 * - La proposition attend la réponse du joueur (événement bloquant) ; elle est
 *   tranchée une seule fois. Les fonctions prennent fin avec le gouvernement.
 */
import type { Content } from '../content/types.ts';
import type { Turn } from './calendar.ts';
import {
	activeMandates,
	townSize,
	endMandates,
	isIneligible,
	mainMandate,
	type CareerParts
} from './career.ts';
import { nextInt, type RngState } from './random.ts';
import type { PlayerState, PoliticalChange, WorldState } from './state.ts';

export const SECRETARY_MANDATE = 'mandate.secretary_of_state';
export const MINISTER_MANDATE = 'mandate.minister';
export const PRIME_MINISTER_MANDATE = 'mandate.prime_minister';

/** Stature gouvernementale : influence, popularité, rang du mandat principal, rang dans le parti. */
export function governmentStature(
	player: PlayerState,
	influence: number,
	career: Pick<CareerParts, 'mandates'>,
	content: Content
): number {
	const main = mainMandate(career.mandates, content);
	const rank = main ? (content.mandates[main.mandateId]?.rank ?? 0) : 0;
	const party = player.partyCareer?.rank;
	// Tremplin national (B-35) : le maire d'une grande ville, et plus encore de Paris.
	const town = Math.max(
		0,
		...activeMandates(career.mandates)
			.filter((mandate) => mandate.mandateId === 'mandate.mayor')
			.map((mandate) => townSize(mandate, content)?.mayorStature ?? 0)
	);
	// P3-09 : l'influence pèse moins (au plus 25) ; le parcours électif compte davantage.
	return Math.round(
		Math.min(25, influence / 4) +
			player.popularity / 2 +
			rank / 2 +
			town +
			(party === 'leader' ? 15 : party === 'cadre' ? 5 : 0)
	);
}

/** Fonction gouvernementale exercée par le joueur, sinon `null`. */
export function governmentPost(career: Pick<CareerParts, 'mandates'>): string | null {
	return (
		activeMandates(career.mandates).find(
			(mandate) =>
				mandate.mandateId === SECRETARY_MANDATE ||
				mandate.mandateId === MINISTER_MANDATE ||
				mandate.mandateId === PRIME_MINISTER_MANDATE
		)?.mandateId ?? null
	);
}

/**
 * Le chef du parti majoritaire peut être appelé à Matignon à la formation du
 * gouvernement, s'il a aussi la stature d'un Premier ministre (B-17, provisoire).
 */
function leaderCalled(
	player: PlayerState,
	world: WorldState,
	stature: number,
	trigger: GovernmentTrigger,
	rules: Content['balance']['government']
): boolean {
	return (
		trigger.legislative &&
		player.partyCareer?.rank === 'leader' &&
		player.partyId === world.governingPartyId &&
		stature >= rules.leaderPrimeMinisterStature
	);
}

export interface GovernmentTrigger {
	/** Législatives tenues à cette frontière, ou gouvernement renversé (nouveau gouvernement). */
	readonly legislative: boolean;
	/** Premier ministre renversé à cette frontière : il n'est pas rappelé (B-37). */
	readonly excludePlayer?: boolean | undefined;
	/** Dissolution demandée par le Premier ministre et gagnée : reconduit d'office (B-37). */
	readonly keepPrimeMinister?: boolean | undefined;
}

/**
 * Formation ou remaniement à la frontière du trimestre `turn` : départ du
 * joueur impopulaire, promotion ou proposition d'entrée au gouvernement.
 */
export function resolveGovernment(
	career: CareerParts,
	player: PlayerState,
	world: WorldState,
	influence: number,
	trigger: GovernmentTrigger,
	turn: Turn,
	rng: RngState,
	content: Content
): { career: CareerParts; rng: RngState; changes: PoliticalChange[] } {
	const rules = content.balance.government;
	let current = rng;
	let reshuffle = false;
	if (
		!trigger.legislative &&
		rules.reshuffleChancePercent > 0 &&
		world.indicators.stability <= rules.reshuffleStability
	) {
		const roll = nextInt(current, 1, 100);
		current = roll.rng;
		reshuffle = roll.value <= rules.reshuffleChancePercent;
	}
	if (!trigger.legislative && !reshuffle) return { career, rng: current, changes: [] };
	if (career.appointment !== null) return { career, rng: current, changes: [] };
	if (trigger.excludePlayer) return { career, rng: current, changes: [] };

	const changes: PoliticalChange[] = [];
	const post = governmentPost(career);
	let promoteToMatignon = false;
	const stature = governmentStature(player, influence, career, content);
	let parts = career;

	if (post !== null) {
		// Remaniement : l'impopulaire est remercié, le secrétaire d'État reconnu promu.
		if (player.popularity < rules.keepPopularity) {
			const ended = endMandates(
				parts.mandates,
				(mandate) => mandate.mandateId === post,
				'removed',
				turn
			);
			parts = { ...parts, mandates: ended.mandates };
			changes.push(...ended.changes);
			return { career: parts, rng: current, changes };
		}
		if (post === PRIME_MINISTER_MANDATE) {
			if (trigger.keepPrimeMinister) return { career: parts, rng: current, changes };
			// B-17 (provisoire) : à chaque formation ou remaniement, le président ne
			// reconduit le Premier ministre qu'une fois sur `primeMinisterKeepPercent`.
			const roll = nextInt(current, 1, 100);
			current = roll.rng;
			if (roll.value <= rules.primeMinisterKeepPercent) {
				return { career: parts, rng: current, changes };
			}
			const ended = endMandates(
				parts.mandates,
				(mandate) => mandate.mandateId === PRIME_MINISTER_MANDATE,
				'removed',
				turn
			);
			parts = { ...parts, mandates: ended.mandates };
			changes.push(...ended.changes);
			return { career: parts, rng: current, changes };
		}
		// Matignon (P3-36) : le chef du parti majoritaire, ou un ministre de très grande
		// stature, que le président choisit dans une partie des remaniements seulement.
		let matignon = false;
		if (leaderCalled(player, world, stature, trigger, rules)) {
			const roll = nextInt(current, 1, 100);
			current = roll.rng;
			matignon = roll.value <= rules.leaderPrimeMinisterPercent;
		}
		if (!matignon && post === MINISTER_MANDATE && stature >= rules.primeMinisterStature) {
			const roll = nextInt(current, 1, 100);
			current = roll.rng;
			matignon = roll.value <= rules.primeMinisterChancePercent;
		}
		promoteToMatignon = matignon;
		if (!matignon && (post !== SECRETARY_MANDATE || stature < rules.ministerStature)) {
			return { career: parts, rng: current, changes };
		}
	} else if (
		player.partyId === null ||
		player.partyId !== world.governingPartyId ||
		isIneligible(player, turn) ||
		stature < rules.secretaryStature ||
		// P3-09 : on n'entre pas au gouvernement sans avoir jamais été élu.
		!career.mandates.some((mandate) => mandate.access === 'election')
	) {
		return { career: parts, rng: current, changes };
	}

	// Matignon (P3-36) : le chef du parti majoritaire, ou une stature exceptionnelle.
	// P3-09 : un ministère, comme Matignon, suppose un passage au Parlement ou au gouvernement.
	const seasoned = career.mandates.some((mandate) =>
		['mandate.deputy', 'mandate.senator', SECRETARY_MANDATE, MINISTER_MANDATE].includes(
			mandate.mandateId
		)
	);
	// Le chef du parti majoritaire peut être appelé à Matignon à la formation du
	// gouvernement ; le président choisit parfois une autre personnalité (P3-09).
	let primeMinister = promoteToMatignon;
	if (!primeMinister && seasoned && leaderCalled(player, world, stature, trigger, rules)) {
		const roll = nextInt(current, 1, 100);
		current = roll.rng;
		primeMinister = roll.value <= rules.leaderPrimeMinisterPercent;
	}
	const minister = !primeMinister && seasoned && stature >= rules.ministerStature;
	let portfolio: string | null = null;
	if (minister && content.portfolioIds.length > 0) {
		const draw = nextInt(current, 0, content.portfolioIds.length - 1);
		current = draw.rng;
		portfolio = content.portfolioIds[draw.value]!;
	}
	const mandateId = primeMinister
		? PRIME_MINISTER_MANDATE
		: minister
			? MINISTER_MANDATE
			: SECRETARY_MANDATE;
	parts = {
		...parts,
		appointment: { mandateId, portfolio, offeredTurn: turn, reshuffle: post !== null }
	};
	changes.push({ kind: 'appointment', mandateId, portfolio, status: 'offered' });
	return { career: parts, rng: current, changes };
}
