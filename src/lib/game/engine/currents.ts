/**
 * Courants d'un parti (B-36) : trois courants, un par posture de congrès, dont
 * les poids (somme 100) se rejouent au vote des motions. Fonctions pures, sans
 * tirage de la partie.
 */
import { PARTY_POSTURES, type Content, type PartyPosture } from '../content/types.ts';
import { hashSeed } from './random.ts';

/** Poids des courants ramenés à une somme de 100, chacun au moins `min` (plus forts restes). */
export function normalizeCurrents(
	weights: Readonly<Record<PartyPosture, number>>,
	min: number
): Record<PartyPosture, number> {
	const floored = PARTY_POSTURES.map((id) => Math.max(min, weights[id]));
	const total = floored.reduce((sum, value) => sum + value, 0);
	const raw = floored.map((value) => (value * 100) / total);
	const result = raw.map((value) => Math.floor(value));
	let rest = 100 - result.reduce((sum, value) => sum + value, 0);
	const order = raw
		.map((value, index) => ({ index, fraction: value - Math.floor(value) }))
		.sort((a, b) => b.fraction - a.fraction || a.index - b.index);
	for (const { index } of order) {
		if (rest <= 0) break;
		result[index] = (result[index] ?? 0) + 1;
		rest -= 1;
	}
	return Object.fromEntries(PARTY_POSTURES.map((id, index) => [id, result[index] ?? 0])) as Record<
		PartyPosture,
		number
	>;
}

/**
 * Courants d'un parti à l'adhésion (B-36) : poids de départ du catalogue, avec un
 * aléa propre au parti (dérivé de son identifiant, sans tirage de la partie).
 */
export function startingCurrents(partyId: string, content: Content): Record<PartyPosture, number> {
	const congress = content.balance.partyCareer.congress;
	const span = congress.startingNoise * 2 + 1;
	const weights = Object.fromEntries(
		PARTY_POSTURES.map((id) => [
			id,
			congress.startingWeights[id] +
				(hashSeed(`currents:${partyId}:${id}`) % span) -
				congress.startingNoise
		])
	) as Record<PartyPosture, number>;
	return normalizeCurrents(weights, congress.minWeight);
}

/** Courant qui tient la direction : le plus lourd (à égalité, l'ordre des postures). */
export function majorityCurrent(weights: Readonly<Record<PartyPosture, number>>): PartyPosture {
	return PARTY_POSTURES.reduce((best, id) => (weights[id] > weights[best] ? id : best));
}
